import 'server-only';
import { photoSources } from './photo-presentation';

import {
  CONTACT_TARGET_NOT_REQUESTABLE,
  type ContactTargetPreview,
} from '@/contracts/contact-request';
import type {
  ContactRequestItem,
  ContactRequestPage,
  ContactRequestStatus,
  ContactRequestStatusOutput,
  SendContactRequestOutput,
} from '@/contracts/contact-request';
import { CONTACT_FIELDS, type ContactField, type VisibilityLevel } from '@/contracts/privacy';
import { Prisma, type PrismaClient } from '@/generated/prisma/client';
import { codedConflict, codedNotFound, codedValidation } from '@/lib/errors';

import { effectiveLevel, fieldAccess } from '../rules/visibility';
import { accountStatusOf } from '../rules/authorization';
import { loadVisibilityLevels } from './privacy';
import { contactRequestOrigin } from './contact-request-history';
import { emitEvent } from './event';
import { stageNotification } from './notification-intent';
import { RATE_LIMITS, consumeRateLimit } from './rateLimit';
import { hasRequestBlock, lockRequestParticipants } from './request-block';

/**
 * İletişim talebi servisi (P1-03; D7). Yetki eylem katmanında: göndermek doğrulanmış üyelik ister;
 * burada kimlik o korumadan gelir. Başkasının talebine dokunma girişimi `RESOURCE_NOT_FOUND` olur (talebin
 * varlığı sızmaz). Durum geçişleri koşullu güncellemeyle yapılır: eşzamanlı iki istekten yalnız biri geçer.
 */

const OPEN_REQUEST_INDEXES = ['ContactRequest_open_context_key'];

function isOpenContextViolation(error: unknown): boolean {
  return (
    (error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002' &&
      OPEN_REQUEST_INDEXES.some((index) => JSON.stringify(error.meta ?? {}).includes(index))) ||
    (error instanceof Error && OPEN_REQUEST_INDEXES.some((index) => error.message.includes(index)))
  );
}

/** İlan kaynaklı talep (P2-04, D7): yalnız sunucu içi (ilan üzerinden iletişim servisi) verir; istemci girdisinden gelmez. */
export type ContactRequestOrigin =
  | { source: 'JOB_POSTING'; jobPostingId: string; title: string; organization: string }
  | { source: 'SEEKER_PROFILE'; title: string; organization: string };

export async function sendContactRequest(
  db: PrismaClient,
  requesterId: string,
  input: { targetUserId: string; fields: ContactField[]; message?: string | null },
  now: Date = new Date(),
  origin?: ContactRequestOrigin,
): Promise<SendContactRequestOutput> {
  if (input.targetUserId === requesterId) throw codedValidation('CONTACT_REQUEST_SELF');
  await consumeRateLimit(db, RATE_LIMITS.contactRequest, requesterId, now);

  try {
    const created = await db.$transaction(async (tx) => {
      await lockRequestParticipants(tx, requesterId, input.targetUserId);
      if (await hasRequestBlock(tx, requesterId, input.targetUserId))
        throw codedNotFound('RESOURCE_NOT_FOUND');
      const target = await tx.user.findUnique({
        where: { id: input.targetUserId },
        select: { id: true, deletedAt: true, banned: true, banExpires: true },
      });
      if (!target || accountStatusOf(target, now) !== 'ACTIVE')
        throw codedNotFound('RESOURCE_NOT_FOUND');
      const levels = (await loadVisibilityLevels(tx, [target.id])).get(target.id) ?? new Map();
      if (input.fields.some((field) => effectiveLevel(field, levels) !== 'ON_APPROVED_REQUEST'))
        throw codedValidation('CONTACT_FIELD_NOT_REQUESTABLE');
      const row = await tx.contactRequest.create({
        data: {
          requesterId,
          targetId: target.id,
          fields: input.fields,
          message: input.message ?? null,
          ...(origin
            ? {
                source: origin.source,
                jobPostingId: origin.source === 'JOB_POSTING' ? origin.jobPostingId : null,
                sourceTitle: origin.title,
                sourceOrganization: origin.organization,
              }
            : {}),
        },
        select: { id: true },
      });
      await stageNotification(tx, target.id, {
        type: 'generic',
        event: 'contact',
        eventId: row.id,
        path: '/hesap/iletisim',
      });
      return row;
    });
    emitEvent(db, requesterId, {
      type: 'CONTACT_REQUESTED',
      props: { fieldCount: input.fields.length },
    });
    return { requestId: created.id, status: 'PENDING' };
  } catch (error) {
    if (isOpenContextViolation(error)) throw codedConflict('CONTACT_REQUEST_ALREADY_OPEN');
    throw error;
  }
}

/**
 * Talep formu önizlemesi. Talep edilemeyen her durum (yok, silinmiş, askıda, kendisi, talep alanı yok)
 * TEK genel yanıta düşer; ayrım yalnız sunucudadır. Hız sınırı önce: kimlik taraması yavaşlar.
 */
export async function previewContactTarget(
  db: PrismaClient,
  requesterId: string,
  input: { targetUserId: string },
  now: Date = new Date(),
): Promise<ContactTargetPreview> {
  await consumeRateLimit(db, RATE_LIMITS.contactPreview, requesterId, now);
  const target = await db.user.findUnique({
    where: { id: input.targetUserId },
    select: { id: true, name: true, deletedAt: true, banned: true, banExpires: true },
  });
  // Olumsuz durumlarda aynı sorgu akışını uygula; erken çıkışlar kullanıcı varlığı hakkında
  // gözlenebilir süre farkı oluşturabilir. Bu, sabit süre garantisi değil, kaba farkı azaltır.
  const levels =
    (await loadVisibilityLevels(db, [input.targetUserId])).get(input.targetUserId) ?? new Map();
  if (input.targetUserId === requesterId || !target || accountStatusOf(target, now) !== 'ACTIVE')
    return CONTACT_TARGET_NOT_REQUESTABLE;
  if (await hasRequestBlock(db, requesterId, target.id)) return CONTACT_TARGET_NOT_REQUESTABLE;
  const requestableFields = CONTACT_FIELDS.filter(
    (field) => effectiveLevel(field, levels) === 'ON_APPROVED_REQUEST',
  );
  if (requestableFields.length === 0) return CONTACT_TARGET_NOT_REQUESTABLE;
  const pending = await db.contactRequest.findFirst({
    where: { requesterId, targetId: target.id, ...pendingProfileRequest },
    select: { id: true },
  });
  return {
    canRequest: true,
    displayName: target.name,
    requestableFields,
    pendingRequest: pending !== null,
  };
}

type Transition = {
  /** Talepteki hangi taraf bu geçişi yapabilir. */
  side: 'targetId' | 'requesterId';
  from: ContactRequestStatus;
  to: ContactRequestStatus;
  stamp: 'decidedAt' | 'closedAt';
  wrongStateCode: 'CONTACT_REQUEST_NOT_PENDING' | 'CONTACT_REQUEST_NOT_APPROVED';
};

async function transition(
  db: Pick<PrismaClient, 'contactRequest'>,
  actorId: string,
  requestId: string,
  rule: Transition,
  now: Date,
): Promise<ContactRequestStatusOutput> {
  const updated = await db.contactRequest.updateMany({
    where: { id: requestId, [rule.side]: actorId, status: rule.from },
    data: { status: rule.to, [rule.stamp]: now },
  });
  if (updated.count === 1) return { requestId, status: rule.to };
  const own = await db.contactRequest.findFirst({
    where: { id: requestId, [rule.side]: actorId },
    select: { id: true },
  });
  if (!own) throw codedNotFound('RESOURCE_NOT_FOUND');
  throw codedConflict(rule.wrongStateCode);
}

export function respondToContactRequest(
  db: PrismaClient,
  targetId: string,
  input: { requestId: string; decision: 'APPROVE' | 'REJECT' },
  now: Date = new Date(),
): Promise<ContactRequestStatusOutput> {
  const rule: Transition = {
    side: 'targetId',
    from: 'PENDING',
    to: input.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
    stamp: 'decidedAt',
    wrongStateCode: 'CONTACT_REQUEST_NOT_PENDING',
  };
  return transition(db, targetId, input.requestId, rule, now);
}

export function withdrawContactRequest(
  db: Pick<PrismaClient, 'contactRequest'>,
  requesterId: string,
  input: { requestId: string },
  now: Date = new Date(),
): Promise<ContactRequestStatusOutput> {
  return transition(
    db,
    requesterId,
    input.requestId,
    {
      side: 'requesterId',
      from: 'PENDING',
      to: 'WITHDRAWN',
      stamp: 'closedAt',
      wrongStateCode: 'CONTACT_REQUEST_NOT_PENDING',
    },
    now,
  );
}

export function revokeContactRequest(
  db: PrismaClient,
  targetId: string,
  input: { requestId: string },
  now: Date = new Date(),
): Promise<ContactRequestStatusOutput> {
  return transition(
    db,
    targetId,
    input.requestId,
    {
      side: 'targetId',
      from: 'APPROVED',
      to: 'REVOKED',
      stamp: 'closedAt',
      wrongStateCode: 'CONTACT_REQUEST_NOT_APPROVED',
    },
    now,
  );
}

/**
 * Onaylı giden talepte açılan değerler: istenen alanlar × hedefin GÜNCEL seviyesi × görünürlük kuralı.
 * Hedef sonradan alanı PRIVATE yaparsa değer artık dönmez.
 */
function revealFor(
  fields: readonly ContactField[],
  levels: ReadonlyMap<ContactField, VisibilityLevel>,
  values: { email: string; phone: string | null },
): ContactRequestItem['revealed'] {
  const revealed: NonNullable<ContactRequestItem['revealed']> = {};
  for (const field of fields) {
    const access = fieldAccess({
      field,
      level: effectiveLevel(field, levels),
      relation: 'APPROVED_REQUESTER',
    });
    if (access !== 'FULL') continue;
    if (field === 'EMAIL') revealed.EMAIL = values.email;
    if (field === 'PHONE' && values.phone) revealed.PHONE = values.phone;
    // SOCIAL_LINKS / LINKEDIN profilde (P1-04) gelince buraya eklenir.
  }
  return revealed;
}

export async function listContactRequests(
  db: PrismaClient | Prisma.TransactionClient,
  userId: string,
  input: {
    box: 'INCOMING' | 'OUTGOING';
    status?: ContactRequestStatus;
    cursor?: string;
    limit: number;
  },
): Promise<ContactRequestPage> {
  const where =
    input.box === 'INCOMING'
      ? { targetId: userId, ...(input.status ? { status: input.status } : {}) }
      : { requesterId: userId, ...(input.status ? { status: input.status } : {}) };
  const base = {
    where,
    orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }],
    take: input.limit + 1,
    ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
  };
  const common = {
    id: true,
    fields: true,
    message: true,
    status: true,
    createdAt: true,
    decidedAt: true,
    closedAt: true,
    source: true,
    sourceTitle: true,
    sourceOrganization: true,
  } as const;
  let items: ContactRequestItem[];
  if (input.box === 'INCOMING') {
    // Gelen kutusunda talep edenin YALNIZ kimliği ve adı seçilir; iletişim alanı sorguya bile girmez.
    const rows = await db.contactRequest.findMany({
      ...base,
      select: {
        ...common,
        requester: { select: { id: true, name: true } },
        requesterCompany: { select: { company: { select: { name: true } } } },
      },
    });
    items = rows.map(
      ({ requester, requesterCompany, source, sourceTitle, sourceOrganization, ...row }) => ({
        ...row,
        counterpart: requesterCompany ? null : { userId: requester.id, name: requester.name },
        companyRequester: requesterCompany ? { name: requesterCompany.company.name } : null,
        origin: contactRequestOrigin({ source, sourceTitle, sourceOrganization }),
        revealed: null,
      }),
    );
  } else {
    const rows = await db.contactRequest.findMany({
      ...base,
      select: {
        ...common,
        target: { select: { id: true, name: true, email: true, phone: true, deletedAt: true } },
      },
    });
    const approvedTargets = rows
      .filter((row) => row.status === 'APPROVED')
      .map((row) => row.target.id);
    const levels = await loadVisibilityLevels(db, approvedTargets);
    items = rows.map(({ target, source, sourceTitle, sourceOrganization, ...row }) => ({
      ...row,
      // D7: ilan ya da aday kartı kaynaklı talepte hedefin kimliği/adı yalnız `APPROVED`'da açılır; kaynak kapansa/silinse de işaret kalır.
      counterpart:
        source !== 'PROFILE' && row.status !== 'APPROVED'
          ? null
          : { userId: target.id, name: target.name },
      origin: contactRequestOrigin(
        { source, sourceTitle, sourceOrganization },
        target.deletedAt !== null,
      ),
      revealed:
        row.status === 'APPROVED'
          ? revealFor(row.fields, levels.get(target.id) ?? new Map(), target)
          : null,
    }));
  }

  const hasMore = items.length > input.limit;
  const page = hasMore ? items.slice(0, input.limit) : items;
  const photos = await photoSources(
    db,
    page.flatMap((item) => (item.counterpart ? [item.counterpart.userId] : [])),
    { viewerId: userId },
  );
  for (const item of page)
    if (item.counterpart && photos.has(item.counterpart.userId))
      item.counterpart.photoSrc = photos.get(item.counterpart.userId);
  return { items: page, nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null };
}

/** Profilden açılıp yanıt bekleyen talep (ilan bağlamı ayrı); form önizlemesi de kart da bu tanımı kullanır. */
const pendingProfileRequest = {
  source: 'PROFILE',
  jobPostingId: null,
  status: 'PENDING',
} as const;

/** Bakanın bu kişilerden yanıt beklediği profil talepleri; tek sorgu. */
export async function pendingContactTargets(
  db: Pick<PrismaClient, 'contactRequest'>,
  requesterId: string,
  targetIds: readonly string[],
): Promise<Set<string>> {
  const rows = await db.contactRequest.findMany({
    where: { requesterId, targetId: { in: [...targetIds] }, ...pendingProfileRequest },
    select: { targetId: true },
  });
  return new Set(rows.map((row) => row.targetId));
}

/** `requestableFieldsOf`un toplu hâli: onaylı talebe açık en az bir alanı olanlar. Görünürlük süzgeci çağırandadır. */
export async function contactableAmong(
  db: Pick<PrismaClient, 'fieldVisibility'>,
  userIds: readonly string[],
): Promise<Set<string>> {
  const levels = await loadVisibilityLevels(db, userIds);
  return new Set(
    userIds.filter((id) =>
      CONTACT_FIELDS.some(
        (field) => effectiveLevel(field, levels.get(id) ?? new Map()) === 'ON_APPROVED_REQUEST',
      ),
    ),
  );
}

/**
 * Hedefin onaylı talebe açık (`ON_APPROVED_REQUEST`) alanları. Hedef yok/silinmiş/askıdaysa boş. İlan üzerinden önizleme
 * (P2-04) ad döndürmeden bu kümeyi kullanır.
 */
export async function requestableFieldsOf(
  db: Pick<PrismaClient, 'user' | 'fieldVisibility'>,
  targetUserId: string,
  now: Date = new Date(),
): Promise<ContactField[]> {
  const target = await db.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, deletedAt: true, banned: true, banExpires: true },
  });
  const levels = (await loadVisibilityLevels(db, [targetUserId])).get(targetUserId) ?? new Map();
  if (!target || accountStatusOf(target, now) !== 'ACTIVE') return [];
  return CONTACT_FIELDS.filter((field) => effectiveLevel(field, levels) === 'ON_APPROVED_REQUEST');
}
