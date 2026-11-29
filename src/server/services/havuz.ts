import 'server-only';
import { Prisma, type PrismaClient } from '@/generated/prisma/client';
import {
  createHavuzAnswerSchema,
  createHavuzQuestionSchema,
  havuzTargetSchema,
  havuzDetailSchema,
  updateHavuzAnswerSchema,
  updateHavuzQuestionSchema,
  type CreateHavuzAnswer,
  type CreateHavuzQuestion,
  type HavuzTarget,
  type HavuzDetailInput,
  type UpdateHavuzAnswer,
  type UpdateHavuzQuestion,
} from '@/contracts/havuz';
import { codedConflict, codedNotFound } from '@/lib/errors';
import messages from '../../../messages/tr.json';
import { createPermissions } from '../permissions/guards';
import type { Actor } from '../permissions/actor';
import { HAVUZ_PUBLICATION_DELAY_MS, requiresHavuzReview } from '../rules/havuz';
import { requireConsent } from './privacy';
import { consumeRateLimit, RATE_LIMITS } from './rateLimit';
import { viewerUniversityIds } from './search';
import { TX_OPTIONS } from './admin-access';

type Tx = Prisma.TransactionClient;
const nowOf = (now: Date) => new Date(now.getTime() + HAVUZ_PUBLICATION_DELAY_MS);

/** Kimlik, askı, üyelik ve rıza yazan işlemin içinde ve kullanıcı kilidi altında yeniden okunur. */
async function withMember<T>(
  db: PrismaClient,
  userId: string,
  now: Date,
  run: (tx: Tx, actor: Actor) => Promise<T>,
) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR SHARE`;
    const actor = await createPermissions({
      db: () => tx,
      getSessionUserId: async () => userId,
      now: () => now,
    }).requireVerifiedMember();
    await requireConsent(tx, userId);
    return run(tx, actor);
  }, TX_OPTIONS);
}
function writingMembership(actor: Actor) {
  const member = actor.facts.memberships
    .filter((m) => m.endedAt === null && m.verificationStatus === 'VERIFIED')
    .sort((a, b) => a.id.localeCompare(b.id))[0];
  if (!member) throw codedNotFound('RESOURCE_NOT_FOUND');
  return member;
}
async function questionInScope(tx: Tx, actor: Actor, id: string, lock = false) {
  if (lock) await tx.$queryRaw`SELECT "id" FROM "HavuzQuestion" WHERE "id" = ${id} FOR UPDATE`;
  const universityIds = await viewerUniversityIds(tx, actor);
  const question = await tx.havuzQuestion.findFirst({
    where: {
      id,
      department: { faculty: { universityId: { in: universityIds } } },
      OR: [
        { status: 'PUBLISHED' },
        { authorId: actor.userId, status: { in: ['WAITING', 'REVIEW', 'REJECTED'] } },
      ],
    },
  });
  if (!question) throw codedNotFound('RESOURCE_NOT_FOUND');
  return question;
}
async function answerInScope(tx: Tx, actor: Actor, id: string, lock = false) {
  if (lock) await tx.$queryRaw`SELECT "id" FROM "HavuzAnswer" WHERE "id" = ${id} FOR UPDATE`;
  const answer = await tx.havuzAnswer.findUnique({ where: { id } });
  if (!answer) throw codedNotFound('RESOURCE_NOT_FOUND');
  await questionInScope(tx, actor, answer.questionId);
  if (
    answer.status !== 'PUBLISHED' &&
    !(answer.authorId === actor.userId && ['WAITING', 'REVIEW', 'REJECTED'].includes(answer.status))
  )
    throw codedNotFound('RESOURCE_NOT_FOUND');
  return answer;
}
function pendingStatus(text: string) {
  return requiresHavuzReview(text) ? ('REVIEW' as const) : ('WAITING' as const);
}

export async function createHavuzQuestion(
  db: PrismaClient,
  userId: string,
  input: CreateHavuzQuestion,
  now = new Date(),
) {
  const parsed = createHavuzQuestionSchema.parse(input);
  return withMember(db, userId, now, async (tx, actor) => {
    const membership = writingMembership(actor);
    await consumeRateLimit(tx, RATE_LIMITS.havuzQuestion, userId, now);
    const question = await tx.havuzQuestion.create({
      data: {
        text: parsed.text,
        category: parsed.category,
        authorId: userId,
        departmentIdAtWrite: membership.departmentId,
        authorRole: membership.role,
        status: pendingStatus(parsed.text),
        visibleAt: nowOf(now),
        createdAt: now,
      },
      select: { id: true, status: true, visibleAt: true },
    });
    return question;
  });
}
export async function createHavuzAnswer(
  db: PrismaClient,
  userId: string,
  input: CreateHavuzAnswer,
  now = new Date(),
) {
  const parsed = createHavuzAnswerSchema.parse(input);
  return withMember(db, userId, now, async (tx, actor) => {
    const question = await questionInScope(tx, actor, parsed.questionId, true);
    if (question.status !== 'PUBLISHED') throw codedNotFound('RESOURCE_NOT_FOUND');
    const membership = writingMembership(actor);
    await consumeRateLimit(tx, RATE_LIMITS.havuzAnswer, userId, now);
    return tx.havuzAnswer.create({
      data: {
        questionId: question.id,
        text: parsed.text,
        authorId: userId,
        departmentIdAtWrite: membership.departmentId,
        authorRole: membership.role,
        status: pendingStatus(parsed.text),
        visibleAt: nowOf(now),
        createdAt: now,
      },
      select: { id: true, status: true, visibleAt: true },
    });
  });
}
export async function updateHavuzQuestion(
  db: PrismaClient,
  userId: string,
  input: UpdateHavuzQuestion,
  now = new Date(),
) {
  const parsed = updateHavuzQuestionSchema.parse(input);
  return withMember(db, userId, now, async (tx, actor) => {
    const row = await questionInScope(tx, actor, parsed.id, true);
    if (
      row.authorId !== userId ||
      !['WAITING', 'REVIEW'].includes(row.status) ||
      row.visibleAt <= now
    )
      throw codedNotFound('RESOURCE_NOT_FOUND');
    return tx.havuzQuestion.update({
      where: { id: row.id },
      data: {
        text: parsed.text,
        category: parsed.category,
        status: pendingStatus(parsed.text),
        visibleAt: nowOf(now),
      },
      select: { id: true },
    });
  });
}
export async function updateHavuzAnswer(
  db: PrismaClient,
  userId: string,
  input: UpdateHavuzAnswer,
  now = new Date(),
) {
  const parsed = updateHavuzAnswerSchema.parse(input);
  return withMember(db, userId, now, async (tx, actor) => {
    const row = await answerInScope(tx, actor, parsed.id, true);
    if (
      row.authorId !== userId ||
      !['WAITING', 'REVIEW'].includes(row.status) ||
      row.visibleAt <= now
    )
      throw codedNotFound('RESOURCE_NOT_FOUND');
    return tx.havuzAnswer.update({
      where: { id: row.id },
      data: { text: parsed.text, status: pendingStatus(parsed.text), visibleAt: nowOf(now) },
      select: { id: true },
    });
  });
}
export async function deleteHavuzQuestion(
  db: PrismaClient,
  userId: string,
  input: HavuzTarget,
  now = new Date(),
) {
  const { id } = havuzTargetSchema.parse(input);
  return withMember(db, userId, now, async (tx, actor) => {
    const row = await questionInScope(tx, actor, id, true);
    if (row.authorId !== userId) throw codedNotFound('RESOURCE_NOT_FOUND');
    const { revokeHavuzSource } = await import('./havuz-points');
    const answers = await tx.havuzAnswer.findMany({
      where: { questionId: id },
      select: { id: true },
    });
    await revokeHavuzSource(tx, 'FAQ_REQUEST', [id], now);
    await revokeHavuzSource(
      tx,
      'FAQ_ANSWER',
      answers.map((answer) => answer.id),
      now,
    );
    await tx.havuzQuestion.update({
      where: { id },
      data: {
        status: 'DELETED',
        text: messages.privacyScreens.erasedPersonalText,
        authorId: null,
        authorRole: null,
      },
    });
    return { deleted: true };
  });
}
export async function deleteHavuzAnswer(
  db: PrismaClient,
  userId: string,
  input: HavuzTarget,
  now = new Date(),
) {
  const { id } = havuzTargetSchema.parse(input);
  return withMember(db, userId, now, async (tx, actor) => {
    const row = await answerInScope(tx, actor, id, true);
    if (row.authorId !== userId) throw codedNotFound('RESOURCE_NOT_FOUND');
    const { revokeHavuzSource, reconcileHavuzAnswerAwards } = await import('./havuz-points');
    await revokeHavuzSource(tx, 'FAQ_ANSWER', [id], now);
    await tx.havuzAnswer.update({
      where: { id },
      data: {
        status: 'DELETED',
        isSelected: false,
        text: messages.privacyScreens.erasedPersonalText,
        authorId: null,
        authorRole: null,
      },
    });
    await reconcileHavuzAnswerAwards(tx, row.questionId, userId, now);
    return { deleted: true };
  });
}
export async function interestHavuzQuestion(
  db: PrismaClient,
  userId: string,
  input: HavuzTarget,
  now = new Date(),
) {
  const { id } = havuzTargetSchema.parse(input);
  return withMember(db, userId, now, async (tx, actor) => {
    const row = await questionInScope(tx, actor, id, true);
    if (row.status !== 'PUBLISHED' || row.authorId === userId)
      throw codedNotFound('RESOURCE_NOT_FOUND');
    await tx.havuzInterest.createMany({
      data: [{ questionId: id, userId }],
      skipDuplicates: true,
    });
    return { registered: true };
  });
}
export async function likeHavuzAnswer(
  db: PrismaClient,
  userId: string,
  input: HavuzTarget,
  now = new Date(),
) {
  const { id } = havuzTargetSchema.parse(input);
  return withMember(db, userId, now, async (tx, actor) => {
    const row = await answerInScope(tx, actor, id, true);
    if (row.status !== 'PUBLISHED' || row.authorId === userId)
      throw codedNotFound('RESOURCE_NOT_FOUND');
    await tx.havuzLike.createMany({
      data: [{ answerId: id, userId }],
      skipDuplicates: true,
    });
    return { registered: true };
  });
}

const questionSelect = {
  id: true,
  text: true,
  category: true,
  status: true,
  visibleAt: true,
  isArchive: true,
  authorId: true,
  authorRole: true,
  createdAt: true,
  author: { select: { name: true, deletedAt: true } },
  department: { select: { name: true } },
  _count: { select: { interests: true, answers: { where: { status: 'PUBLISHED' } } } },
} satisfies Prisma.HavuzQuestionSelect;
const answerSelect = {
  id: true,
  text: true,
  status: true,
  visibleAt: true,
  isArchive: true,
  isSelected: true,
  authorId: true,
  authorRole: true,
  createdAt: true,
  author: { select: { name: true, deletedAt: true } },
  department: { select: { name: true } },
  _count: { select: { likes: true } },
} satisfies Prisma.HavuzAnswerSelect;
type QuestionRow = Prisma.HavuzQuestionGetPayload<{ select: typeof questionSelect }>;
type AnswerRow = Prisma.HavuzAnswerGetPayload<{ select: typeof answerSelect }>;
function publicQuestion(row: QuestionRow, userId: string, now: Date) {
  return {
    id: row.id,
    text: row.text,
    category: row.category,
    status: row.status,
    visibleAt: row.visibleAt,
    isArchive: row.isArchive,
    isMine: row.authorId === userId,
    canEdit:
      row.authorId === userId && ['WAITING', 'REVIEW'].includes(row.status) && row.visibleAt > now,
    authorName: row.isArchive || row.author?.deletedAt ? null : (row.author?.name ?? null),
    authorRole: row.isArchive ? null : row.authorRole,
    departmentName: row.isArchive ? null : row.department.name,
    createdAt: row.createdAt,
    interestCount: row._count.interests,
    answerCount: row._count.answers,
  };
}
function publicAnswer(row: AnswerRow, userId: string, now: Date) {
  return {
    id: row.id,
    text: row.text,
    status: row.status,
    visibleAt: row.visibleAt,
    isArchive: row.isArchive,
    isSelected: row.isSelected,
    isMine: row.authorId === userId,
    canEdit:
      row.authorId === userId && ['WAITING', 'REVIEW'].includes(row.status) && row.visibleAt > now,
    authorName: row.isArchive || row.author?.deletedAt ? null : (row.author?.name ?? null),
    authorRole: row.isArchive ? null : row.authorRole,
    departmentName: row.isArchive ? null : row.department.name,
    createdAt: row.createdAt,
    likeCount: row._count.likes,
  };
}
export async function searchHavuz(
  db: PrismaClient,
  userId: string,
  input: import('@/contracts/havuz').SearchHavuzInput,
  now = new Date(),
) {
  const { searchHavuzSchema } = await import('@/contracts/havuz');
  const { havuzQuestionIds } = await import('../repositories/havuz');
  const parsed = searchHavuzSchema.parse(input);
  return withMember(db, userId, now, async (tx, actor) => {
    const universityIds = await viewerUniversityIds(tx, actor);
    const found = await havuzQuestionIds(tx, userId, universityIds, parsed);
    const rows = await tx.havuzQuestion.findMany({
      where: {
        id: { in: found.ids },
        department: { faculty: { universityId: { in: universityIds } } },
        OR: [
          { status: 'PUBLISHED' },
          { authorId: userId, status: { in: ['WAITING', 'REVIEW', 'REJECTED'] } },
        ],
      },
      select: questionSelect,
    });
    const byId = new Map(rows.map((row) => [row.id, publicQuestion(row, userId, now)]));
    return {
      items: found.ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])),
      total: found.total,
      page: parsed.page,
      pageSize: 20,
    };
  });
}
export async function getHavuzQuestion(
  db: PrismaClient,
  userId: string,
  input: HavuzDetailInput,
  now = new Date(),
) {
  const { id, answerCursor } = havuzDetailSchema.parse(input);
  return withMember(db, userId, now, async (tx, actor) => {
    // Kaldırma/yayın değişikliğiyle detayın gönderilmesi aynı içerik kilidi altında sıralanır.
    await tx.$queryRaw`SELECT "id" FROM "HavuzQuestion" WHERE "id" = ${id} FOR SHARE`;
    await questionInScope(tx, actor, id);
    const universityIds = await viewerUniversityIds(tx, actor);
    const row = await tx.havuzQuestion.findFirst({
      where: {
        id,
        department: { faculty: { universityId: { in: universityIds } } },
        OR: [
          { status: 'PUBLISHED' },
          { authorId: userId, status: { in: ['WAITING', 'REVIEW', 'REJECTED'] } },
        ],
      },
      select: questionSelect,
    });
    if (!row) throw codedNotFound('RESOURCE_NOT_FOUND');
    // İmleç yalnız aynı sorunun yayımlanmış cevabı olabilir. Yabancı veya silinmiş imleç veri açığa çıkarmaz.
    if (
      answerCursor &&
      !(await tx.havuzAnswer.findFirst({
        where: { id: answerCursor, questionId: id, status: 'PUBLISHED' },
        select: { id: true },
      }))
    )
      throw codedNotFound('RESOURCE_NOT_FOUND');
    const published = await tx.havuzAnswer.findMany({
      where: { questionId: id, status: 'PUBLISHED' },
      select: answerSelect,
      // ID son eşitlik bozucudur: aynı puan ve zamanda sıra sayfalar arasında belirgindir.
      orderBy: [
        { isSelected: 'desc' },
        { likes: { _count: 'desc' } },
        { createdAt: 'asc' },
        { id: 'asc' },
      ],
      ...(answerCursor ? { cursor: { id: answerCursor }, skip: 1 } : {}),
      take: 51,
    });
    const nextAnswerCursor = published.length > 50 ? published[49]!.id : null;
    const page = published.slice(0, 50);
    // Yazarın bütün cevapları sayfa sınırından bağımsız görünür; başkasının bekleyeni okunmaz.
    const own = await tx.havuzAnswer.findMany({
      where: {
        questionId: id,
        authorId: userId,
        status: { in: ['PUBLISHED', 'WAITING', 'REVIEW', 'REJECTED'] },
      },
      select: answerSelect,
      orderBy: [
        { isSelected: 'desc' },
        { likes: { _count: 'desc' } },
        { createdAt: 'asc' },
        { id: 'asc' },
      ],
    });
    const answerIds = [...new Set([...page, ...own].map((answer) => answer.id))];
    if (answerIds.length)
      await tx.$queryRaw`SELECT "id" FROM "HavuzAnswer" WHERE "id" IN (${Prisma.join(answerIds)}) ORDER BY "id" FOR SHARE`;
    // Kilit alınırken kaldırılmış cevaplar son okumada yer almaz.
    const current = answerIds.length
      ? await tx.havuzAnswer.findMany({
          where: {
            id: { in: answerIds },
            questionId: id,
            OR: [
              { status: 'PUBLISHED' },
              { authorId: userId, status: { in: ['WAITING', 'REVIEW', 'REJECTED'] } },
            ],
          },
          select: answerSelect,
        })
      : [];
    const byId = new Map(current.map((answer) => [answer.id, publicAnswer(answer, userId, now)]));
    return {
      ...publicQuestion(row, userId, now),
      answers: answerIds.flatMap((answerId) => (byId.has(answerId) ? [byId.get(answerId)!] : [])),
      pageAnswerIds: page.map((answer) => answer.id),
      nextAnswerCursor,
    };
  });
}

/** Yalnız sorunun yazarı karar verir; kilit seçim ve puan değişimini tek işlemde sıralar. */
export async function selectHavuzAnswer(
  db: PrismaClient,
  userId: string,
  input: HavuzTarget,
  now = new Date(),
) {
  const { id } = havuzTargetSchema.parse(input);
  const { reconcileHavuzAnswerAwards } = await import('./havuz-points');
  return withMember(db, userId, now, async (tx, actor) => {
    const candidate = await tx.havuzAnswer.findUnique({
      where: { id },
      select: { questionId: true },
    });
    if (!candidate) throw codedNotFound('RESOURCE_NOT_FOUND');
    // Aynı sorunun seçimleri önce sıralanır; etkilenen yazarların kilitleri içerik kilidinden önce alınır.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${candidate.questionId}, 575))::text AS locked`;
    const authorRows = await tx.havuzAnswer.findMany({
      where: { questionId: candidate.questionId, OR: [{ id }, { isSelected: true }] },
      select: { authorId: true },
    });
    const authorIds = [
      ...new Set(authorRows.flatMap((row) => (row.authorId ? [row.authorId] : []))),
    ].sort();
    if (authorIds.length)
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" IN (${Prisma.join(authorIds)}) ORDER BY "id" FOR SHARE`;
    const question = await questionInScope(tx, actor, candidate.questionId, true);
    if (question.status !== 'PUBLISHED' || question.authorId !== userId)
      throw codedNotFound('RESOURCE_NOT_FOUND');
    await tx.$queryRaw`SELECT "id" FROM "HavuzAnswer" WHERE "id" = ${id} FOR UPDATE`;
    const answer = await tx.havuzAnswer.findFirst({
      where: { id, questionId: question.id, status: 'PUBLISHED' },
    });
    if (!answer) throw codedNotFound('RESOURCE_NOT_FOUND');
    const previous = await tx.havuzAnswer.findFirst({
      where: { questionId: question.id, isSelected: true, status: 'PUBLISHED' },
    });
    if (previous?.id === answer.id) {
      await tx.havuzAnswer.update({ where: { id: previous.id }, data: { isSelected: false } });
      await reconcileHavuzAnswerAwards(tx, question.id, previous.authorId, now);
      return { selected: false };
    }
    if (previous)
      await tx.havuzAnswer.update({ where: { id: previous.id }, data: { isSelected: false } });
    await tx.havuzAnswer.update({ where: { id: answer.id }, data: { isSelected: true } });
    const changedAuthors = [
      ...new Set([previous?.authorId, answer.authorId].filter((id): id is string => Boolean(id))),
    ].sort();
    for (const authorId of changedAuthors)
      await reconcileHavuzAnswerAwards(tx, question.id, authorId, now);
    return { selected: true };
  });
}

export async function reportHavuz(
  db: PrismaClient,
  userId: string,
  input: import('@/contracts/havuz').HavuzReportInput,
  now = new Date(),
) {
  const { havuzReportSchema } = await import('@/contracts/havuz');
  const parsed = havuzReportSchema.parse(input);
  return withMember(db, userId, now, async (tx, actor) => {
    if (parsed.target === 'QUESTION') {
      const row = await questionInScope(tx, actor, parsed.id, true);
      if (row.status !== 'PUBLISHED' || row.authorId === userId)
        throw codedNotFound('RESOURCE_NOT_FOUND');
    } else {
      const row = await answerInScope(tx, actor, parsed.id, true);
      if (row.status !== 'PUBLISHED' || row.authorId === userId)
        throw codedNotFound('RESOURCE_NOT_FOUND');
    }
    const existing = await tx.havuzReport.findFirst({
      where: {
        reporterId: userId,
        status: 'OPEN',
        ...(parsed.target === 'QUESTION' ? { questionId: parsed.id } : { answerId: parsed.id }),
      },
      select: { id: true },
    });
    if (existing) throw codedConflict('REPORT_ALREADY_OPEN');
    await consumeRateLimit(tx, RATE_LIMITS.havuzReport, userId, now);
    const report = await tx.havuzReport.create({
      data: {
        targetType: parsed.target === 'QUESTION' ? 'HAVUZ_QUESTION' : 'HAVUZ_ANSWER',
        questionId: parsed.target === 'QUESTION' ? parsed.id : null,
        answerId: parsed.target === 'ANSWER' ? parsed.id : null,
        reporterId: userId,
        reason: parsed.reason,
      },
      select: { id: true },
    });
    return { id: report.id };
  });
}
