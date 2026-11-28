import 'server-only';
import { Prisma, type PrismaClient } from '@/generated/prisma/client';
import { accountStatusOf } from '../rules/authorization';
import { createPermissions } from '../permissions/guards';
import { isCodedError } from '@/lib/errors';
import { requireConsent } from './privacy';
import { awardPoint } from './points';

type Tx = Prisma.TransactionClient;
/** Yayın/puan/bildirim aynı işlemde; kullanıcı satırları içerikten önce sıralı kilitlenir. */
async function lockAuthors(tx: Tx, ids: (string | null)[]) {
  const ordered = [...new Set(ids.filter((id): id is string => Boolean(id)))].sort();
  if (ordered.length)
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" IN (${Prisma.join(ordered)}) ORDER BY "id" FOR SHARE`;
}
/** Askı, doğrulama ya da zorunlu rıza yayın anında da geçerli olmalı. */
async function authorCanPublish(tx: Tx, userId: string | null, now: Date) {
  if (!userId) return false;
  try {
    await createPermissions({
      db: () => tx,
      getSessionUserId: async () => userId,
      now: () => now,
    }).requireVerifiedMember();
    await requireConsent(tx, userId);
    return true;
  } catch (error) {
    if (isCodedError(error)) return false;
    throw error;
  }
}
async function publishQuestion(db: PrismaClient, id: string, authorId: string | null, now: Date) {
  return db.$transaction(async (tx) => {
    await lockAuthors(tx, [authorId]);
    await tx.$queryRaw`SELECT "id" FROM "HavuzQuestion" WHERE "id" = ${id} FOR UPDATE`;
    const row = await tx.havuzQuestion.findFirst({
      where: { id, status: 'WAITING', visibleAt: { lte: now }, authorId },
    });
    if (!row || !(await authorCanPublish(tx, row.authorId, now))) return false;
    await tx.havuzQuestion.update({
      where: { id },
      data: { status: 'PUBLISHED', publishedAt: now },
    });
    if (row.authorId && !row.isArchive)
      await awardPoint(
        tx,
        {
          userId: row.authorId,
          action: 'FAQ_QUESTION_PUBLISHED',
          sourceType: 'FAQ_REQUEST',
          sourceId: row.id,
          eventAt: now,
        },
        now,
      );
    return true;
  });
}
async function publishAnswer(
  db: PrismaClient,
  candidate: {
    id: string;
    questionId: string;
    authorId: string | null;
    questionAuthorId: string | null;
  },
  now: Date,
) {
  return db.$transaction(async (tx) => {
    await lockAuthors(tx, [candidate.authorId, candidate.questionAuthorId]);
    await tx.$queryRaw`SELECT "id" FROM "HavuzQuestion" WHERE "id" = ${candidate.questionId} FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "HavuzAnswer" WHERE "id" = ${candidate.id} FOR UPDATE`;
    const row = await tx.havuzAnswer.findFirst({
      where: {
        id: candidate.id,
        authorId: candidate.authorId,
        status: 'WAITING',
        visibleAt: { lte: now },
        question: { status: 'PUBLISHED', authorId: candidate.questionAuthorId },
      },
      include: { question: { select: { authorId: true } } },
    });
    if (!row || !(await authorCanPublish(tx, row.authorId, now))) return false;
    await tx.havuzAnswer.update({
      where: { id: row.id },
      data: { status: 'PUBLISHED', publishedAt: now },
    });
    if (row.authorId && row.authorId !== row.question.authorId && !row.isArchive)
      await awardPoint(
        tx,
        {
          userId: row.authorId,
          action: 'FAQ_ANSWER_PARTICIPATION',
          sourceType: 'FAQ_ANSWER',
          sourceId: row.id,
          eventAt: now,
        },
        now,
      );
    if (row.question.authorId && row.question.authorId !== row.authorId) {
      const user = await tx.user.findUnique({
        where: { id: row.question.authorId },
        select: { deletedAt: true, banned: true, banExpires: true },
      });
      const preference = await tx.notificationPreference.findUnique({
        where: { userId_type: { userId: row.question.authorId, type: 'FAQ' } },
        select: { enabled: true },
      });
      if (user && accountStatusOf(user, now) === 'ACTIVE' && preference?.enabled !== false)
        await tx.inAppNotification.createMany({
          data: [
            {
              userId: row.question.authorId,
              kind: 'havuzAnswer',
              refId: row.questionId,
              key: `havuzAnswer:${row.id}:${row.question.authorId}`,
              createdAt: now,
            },
          ],
          skipDuplicates: true,
        });
    }
    return true;
  });
}
/** Dakikalık tarama: işçi kapalı olsa bile bekleyen kayıt kaybolmaz; her geçiş tekrar çalıştırılabilir. */
export async function publishDueHavuz(db: PrismaClient, now = new Date()) {
  let questionCount = 0;
  let answerCount = 0;
  let after = '';
  for (;;) {
    const rows = await db.havuzQuestion.findMany({
      where: { id: { gt: after }, status: 'WAITING', visibleAt: { lte: now } },
      select: { id: true, authorId: true },
      orderBy: { id: 'asc' },
      take: 100,
    });
    if (!rows.length) break;
    for (const row of rows)
      if (await publishQuestion(db, row.id, row.authorId, now)) questionCount++;
    after = rows[rows.length - 1]!.id;
  }
  after = '';
  for (;;) {
    const rows = await db.havuzAnswer.findMany({
      where: {
        id: { gt: after },
        status: 'WAITING',
        visibleAt: { lte: now },
        question: { status: 'PUBLISHED' },
      },
      select: {
        id: true,
        questionId: true,
        authorId: true,
        question: { select: { authorId: true } },
      },
      orderBy: { id: 'asc' },
      take: 100,
    });
    if (!rows.length) break;
    for (const row of rows)
      if (
        await publishAnswer(
          db,
          {
            id: row.id,
            questionId: row.questionId,
            authorId: row.authorId,
            questionAuthorId: row.question.authorId,
          },
          now,
        )
      )
        answerCount++;
    after = rows[rows.length - 1]!.id;
  }
  return { questions: questionCount, answers: answerCount };
}
