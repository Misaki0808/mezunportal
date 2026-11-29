import 'server-only';
import type { PrismaClient } from '@/generated/prisma/client';
import { havuzModerateSchema, type HavuzModerateInput } from '@/contracts/havuz';
import { codedConflict, codedNotFound } from '@/lib/errors';
import { covers, loadAnyAdmin, readAsAdmin, TX_OPTIONS } from './admin-access';
import { recordAdminAction } from './audit';
import { publishDueHavuz } from './havuz-publication';
import { reconcileHavuzAnswerAwards, revokeHavuzSource } from './havuz-points';
import { logUnexpected } from '../unexpected-log';

/** Kuyruk kapsamı, içeriğin yazıldığı andaki bölümdür; şikâyet edenin kimliği dönmez. */
export async function listHavuzModeration(db: PrismaClient, adminId: string, now = new Date()) {
  return readAsAdmin(
    { db, now: () => now },
    adminId,
    'ANY_ADMIN',
    async ({ tx, departmentIds }) => {
      const questions = await tx.havuzQuestion.findMany({
        where: {
          departmentIdAtWrite: { in: departmentIds },
          status: { in: ['REVIEW', 'WAITING'] },
        },
        orderBy: [{ status: 'desc' }, { createdAt: 'asc' }],
        take: 100,
        select: {
          id: true,
          text: true,
          status: true,
          visibleAt: true,
          department: { select: { name: true } },
        },
      });
      const answers = await tx.havuzAnswer.findMany({
        where: {
          departmentIdAtWrite: { in: departmentIds },
          status: { in: ['REVIEW', 'WAITING'] },
        },
        orderBy: [{ status: 'desc' }, { createdAt: 'asc' }],
        take: 100,
        select: {
          id: true,
          text: true,
          status: true,
          visibleAt: true,
          questionId: true,
          department: { select: { name: true } },
        },
      });
      const reports = await tx.havuzReport.findMany({
        where: {
          status: 'OPEN',
          OR: [
            { question: { departmentIdAtWrite: { in: departmentIds } } },
            { answer: { departmentIdAtWrite: { in: departmentIds } } },
          ],
        },
        orderBy: { createdAt: 'asc' },
        take: 100,
        select: {
          id: true,
          reason: true,
          createdAt: true,
          question: { select: { id: true, text: true } },
          answer: { select: { id: true, text: true, questionId: true } },
        },
      });
      return { questions, answers, reports };
    },
  );
}
export async function moderateHavuz(
  db: PrismaClient,
  adminId: string,
  input: HavuzModerateInput,
  now = new Date(),
) {
  const parsed = havuzModerateSchema.parse(input);
  const result = await db.$transaction(async (tx) => {
    const admin = await loadAnyAdmin(tx, adminId, now);
    if (parsed.target === 'QUESTION') {
      await tx.$queryRaw`SELECT "id" FROM "HavuzQuestion" WHERE "id" = ${parsed.id} FOR UPDATE`;
      const row = await tx.havuzQuestion.findUnique({ where: { id: parsed.id } });
      if (!row || !(await covers(tx, admin, row.departmentIdAtWrite)))
        throw codedNotFound('RESOURCE_NOT_FOUND');
      if (parsed.decision === 'PUBLISH' && row.status !== 'REVIEW')
        throw codedConflict('VALIDATION_INVALID');
      if (parsed.decision !== 'PUBLISH' && ['DELETED', 'REJECTED'].includes(row.status))
        throw codedNotFound('RESOURCE_NOT_FOUND');
      if (parsed.decision !== 'PUBLISH') {
        const answers = await tx.havuzAnswer.findMany({
          where: { questionId: row.id },
          select: { id: true },
        });
        await revokeHavuzSource(tx, 'FAQ_REQUEST', [row.id], now);
        await revokeHavuzSource(
          tx,
          'FAQ_ANSWER',
          answers.map((answer) => answer.id),
          now,
        );
      }
      await tx.havuzQuestion.update({
        where: { id: row.id },
        data: { status: parsed.decision === 'PUBLISH' ? 'WAITING' : 'REJECTED' },
      });
    } else {
      // Hesap silme önce kullanıcıyı kilitler; puanları uzlaştırmadan önce aynı sırayı izle.
      const candidate = await tx.havuzAnswer.findUnique({
        where: { id: parsed.id },
        select: { authorId: true },
      });
      if (candidate?.authorId)
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${candidate.authorId} FOR SHARE`;
      await tx.$queryRaw`SELECT "id" FROM "HavuzAnswer" WHERE "id" = ${parsed.id} FOR UPDATE`;
      const row = await tx.havuzAnswer.findUnique({ where: { id: parsed.id } });
      if (!row || !(await covers(tx, admin, row.departmentIdAtWrite)))
        throw codedNotFound('RESOURCE_NOT_FOUND');
      if (parsed.decision === 'PUBLISH' && row.status !== 'REVIEW')
        throw codedConflict('VALIDATION_INVALID');
      if (parsed.decision !== 'PUBLISH' && ['DELETED', 'REJECTED'].includes(row.status))
        throw codedNotFound('RESOURCE_NOT_FOUND');
      if (parsed.decision !== 'PUBLISH') await revokeHavuzSource(tx, 'FAQ_ANSWER', [row.id], now);
      await tx.havuzAnswer.update({
        where: { id: row.id },
        data: {
          status: parsed.decision === 'PUBLISH' ? 'WAITING' : 'REJECTED',
          ...(parsed.decision === 'PUBLISH' ? {} : { isSelected: false }),
        },
      });
      if (parsed.decision !== 'PUBLISH')
        await reconcileHavuzAnswerAwards(tx, row.questionId, row.authorId, now);
    }
    await recordAdminAction(tx, {
      actor: admin,
      action: parsed.decision === 'PUBLISH' ? 'MODERATION_PUBLISH' : 'MODERATION_REJECT',
      targetType: parsed.target === 'QUESTION' ? 'HAVUZ_QUESTION' : 'HAVUZ_ANSWER',
      targetId: parsed.id,
      ...(parsed.decision === 'PUBLISH' ? {} : { reason: 'Havuz moderasyonu' }),
    });
    return { accepted: true };
  }, TX_OPTIONS);
  if (parsed.decision === 'PUBLISH') {
    try {
      await publishDueHavuz(db, now);
    } catch (error) {
      // Onay kaydedildi; dakikalık iş tekrar deneyecek, isteği başarısız göstermeyiz.
      logUnexpected('action', 'havuz.publish', error);
    }
  }
  return result;
}
