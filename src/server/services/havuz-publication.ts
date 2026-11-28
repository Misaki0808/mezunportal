import 'server-only';
import { Prisma, type PrismaClient } from '@/generated/prisma/client';
import { accountStatusOf } from '../rules/authorization';
import { awardPoint } from './points';

type Tx = Prisma.TransactionClient;
/** Yayın/puan/bildirim aynı işlemde; kullanıcı satırları içerikten önce sıralı kilitlenir. */
async function lockAuthors(tx: Tx, ids: (string | null)[]) {
  const ordered = [...new Set(ids.filter((id): id is string => Boolean(id)))].sort();
  if (ordered.length)
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" IN (${Prisma.join(ordered)}) ORDER BY "id" FOR SHARE`;
}
async function publishQuestion(db: PrismaClient, id: string, authorId: string | null, now: Date) {
  return db.$transaction(async (tx) => {
    await lockAuthors(tx, [authorId]);
    await tx.$queryRaw`SELECT "id" FROM "HavuzQuestion" WHERE "id" = ${id} FOR UPDATE`;
    const row = await tx.havuzQuestion.findFirst({
      where: { id, status: 'WAITING', visibleAt: { lte: now }, authorId },
    });
    if (!row) return false;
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
    if (!row) return false;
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
  const questions = await db.havuzQuestion.findMany({
    where: { status: 'WAITING', visibleAt: { lte: now } },
    select: { id: true, authorId: true },
    orderBy: { visibleAt: 'asc' },
    take: 100,
  });
  for (const row of questions) await publishQuestion(db, row.id, row.authorId, now);
  const answers = await db.havuzAnswer.findMany({
    where: { status: 'WAITING', visibleAt: { lte: now }, question: { status: 'PUBLISHED' } },
    select: {
      id: true,
      questionId: true,
      authorId: true,
      question: { select: { authorId: true } },
    },
    orderBy: { visibleAt: 'asc' },
    take: 100,
  });
  for (const row of answers)
    await publishAnswer(
      db,
      {
        id: row.id,
        questionId: row.questionId,
        authorId: row.authorId,
        questionAuthorId: row.question.authorId,
      },
      now,
    );
  return { questions: questions.length, answers: answers.length };
}
