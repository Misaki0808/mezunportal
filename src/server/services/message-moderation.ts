import 'server-only';

import {
  listMessageReportsSchema,
  messageReportPageSchema,
  resolveMessageReportOutputSchema,
  resolveMessageReportSchema,
  type ListMessageReportsInput,
  type MessageReportPage,
  type ResolveMessageReportInput,
  type ResolveMessageReportOutput,
} from '@/contracts/messaging';
import type { Prisma } from '@/generated/prisma/client';
import { codedConflict, codedNotFound } from '@/lib/errors';
import messages from '../../../messages/tr.json';

import {
  covers,
  idCursorWhere,
  isSystem,
  loadAnyAdmin,
  nowOf,
  readAsAdmin,
  toPage,
  TX_OPTIONS,
  type AdminDeps,
} from './admin-access';
import { recordAdminAction } from './audit';
import { requireConsent } from './privacy';
import { markMessagesDeleted } from './message-deletion';

/**
 * Mesaj şikâyeti moderasyonu (kart 582). Yönetici sohbetleri OKUYAMAZ: bu dosya yalnız şikâyet edilen tek mesajın şikâyet anındaki
 * kopyasını (`snapshot`) ve göndericinin adını döndürür; konuşmadaki başka hiçbir mesaj, karşı tarafın kimliği ya da şikâyet edenin
 * kimliği çıktıya girmez. Kapsam: şikâyet edilen göndericinin (doğrulanmış) üyeliklerinden biri yöneticinin bölüm kapsamındadır;
 * sistem yöneticisi hepsini görür. Yetki işlemin içinde yeniden yüklenir; karar ve işlem kaydı aynı işlemdedir.
 */

const PAGE_LIMIT = 20;

/** Liste ve sayaç aynı kapsamı kullanır. */
export function messageReportScopeWhere(
  departmentIds: readonly string[],
  system: boolean,
  status: 'OPEN',
): Prisma.MessageReportWhereInput {
  return {
    status,
    ...(system
      ? {}
      : {
          sender: {
            memberships: {
              some: {
                endedAt: null,
                verificationStatus: 'VERIFIED',
                departmentId: { in: [...departmentIds] },
              },
            },
          },
        }),
  };
}

/** Yöneticinin kapsamındaki açık mesaj şikâyetleri (yeniden eskiye). */
export async function listMessageReports(
  deps: AdminDeps,
  adminId: string,
  input: ListMessageReportsInput,
): Promise<MessageReportPage> {
  const parsed = listMessageReportsSchema.parse(input);
  return readAsAdmin(deps, adminId, 'ANY_ADMIN', async ({ tx, departmentIds, system }) => {
    await requireConsent(tx, adminId);
    const rows = await tx.messageReport.findMany({
      where: {
        ...messageReportScopeWhere(departmentIds, system, 'OPEN'),
        ...idCursorWhere(parsed.cursor),
      },
      orderBy: { id: 'desc' },
      take: PAGE_LIMIT + 1,
      select: {
        id: true,
        createdAt: true,
        reason: true,
        snapshot: true,
        senderId: true,
        sender: { select: { name: true } },
        message: { select: { deletedAt: true } },
      },
    });
    const page = toPage(rows, PAGE_LIMIT);
    const senderIds = [...new Set(page.items.map((row) => row.senderId))];
    const counts = senderIds.length
      ? await tx.messageReport.groupBy({
          by: ['senderId'],
          where: {
            ...messageReportScopeWhere(departmentIds, system, 'OPEN'),
            senderId: { in: senderIds },
          },
          _count: { _all: true },
        })
      : [];
    const countOf = new Map(counts.map((row) => [row.senderId, row._count._all]));
    return messageReportPageSchema.parse({
      items: page.items.map((row) => ({
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        reason: row.reason,
        snapshot: row.snapshot,
        senderId: row.senderId,
        senderName: row.sender.name,
        messageDeleted: row.message.deletedAt !== null,
        openAboutSender: countOf.get(row.senderId) ?? 1,
      })),
      nextCursor: page.nextCursor,
    });
  });
}

/**
 * Şikâyeti sonuçlandırır. `REMOVE` mesajı kaldırır (içerik silinir), şikâyeti ve aynı mesajın diğer açık şikâyetlerini RESOLVED yapar;
 * `DISMISS` mesajı yerinde bırakır. Gerekçe zorunlu ve kişisel veri içeremez (işlem kaydı kuralı).
 */
export async function resolveMessageReport(
  deps: AdminDeps,
  adminId: string,
  input: ResolveMessageReportInput,
): Promise<ResolveMessageReportOutput> {
  const parsed = resolveMessageReportSchema.parse(input);
  const now = nowOf(deps);
  return deps.db.$transaction(async (tx) => {
    const admin = await loadAnyAdmin(tx, adminId, now);
    const candidate = await tx.messageReport.findUnique({
      where: { id: parsed.reportId },
      select: { messageId: true },
    });
    if (!candidate) throw codedNotFound('RESOURCE_NOT_FOUND');
    // Hesap silmeyle ortak sıra: Message → MessageReport; çoklu satırlar kimlik sırasıyla.
    await tx.$queryRaw`SELECT "id" FROM "Message" WHERE "id" = ${candidate.messageId} FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "MessageReport" WHERE "messageId" = ${candidate.messageId} ORDER BY "id" FOR UPDATE`;
    const report = await tx.messageReport.findUnique({
      where: { id: parsed.reportId },
      select: {
        status: true,
        messageId: true,
        sender: {
          select: {
            memberships: {
              where: { endedAt: null, verificationStatus: 'VERIFIED' },
              select: { departmentId: true },
            },
          },
        },
      },
    });
    if (!report) throw codedNotFound('RESOURCE_NOT_FOUND');
    let inScope = isSystem(admin);
    for (const membership of report.sender.memberships) {
      if (inScope) break;
      inScope = await covers(tx, admin, membership.departmentId);
    }
    // Kapsam dışı şikâyetin varlığı sızmaz.
    if (!inScope) throw codedNotFound('RESOURCE_NOT_FOUND');
    await requireConsent(tx, adminId);
    if (report.status !== 'OPEN') throw codedConflict('REPORT_NOT_OPEN');
    const status = parsed.decision === 'REMOVE' ? 'RESOLVED' : 'DISMISSED';
    const decided = {
      status,
      reviewedAt: now,
      reviewedById: adminId,
      resolutionNote: parsed.reason,
      // Kart 592: kanıt yalnız açık şikâyette tutulur; iki karar da içeriği temizler.
      snapshot: messages.privacyScreens.erasedPersonalText,
    } as const;
    await tx.messageReport.update({ where: { id: parsed.reportId }, data: decided });
    if (parsed.decision === 'REMOVE') {
      await markMessagesDeleted(tx, { id: report.messageId }, now);
      // Aynı mesajın diğer açık şikâyetleri aynı karara bağlanır (kuyrukta sahipsiz kalmaz).
      await tx.messageReport.updateMany({
        where: { messageId: report.messageId, status: 'OPEN' },
        data: decided,
      });
    }
    await recordAdminAction(tx, {
      actor: admin,
      action: 'REPORT_RESOLVE',
      targetType: 'REPORT',
      targetId: parsed.reportId,
      reason: parsed.reason,
      metadata: { kind: 'MESSAGE', decision: parsed.decision },
    });
    return resolveMessageReportOutputSchema.parse({ reportId: parsed.reportId, status });
  }, TX_OPTIONS);
}
