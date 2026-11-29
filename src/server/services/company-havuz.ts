import 'server-only';
import type { PrismaClient } from '@/generated/prisma/client';
import { codedConflict, codedForbidden, codedNotFound } from '@/lib/errors';
import { havuzReportSchema, type HavuzReportInput } from '@/contracts/havuz';
import { loadActor } from '../permissions/actor';
import { evaluateAccess } from '../rules/authorization';
import { isCorporateEmail } from '../rules/company-account';
import { requireConsent } from './privacy';
import { consumeRateLimit, RATE_LIMITS } from './rateLimit';

async function universityId(db: PrismaClient, departmentId: string) {
  const department = await db.department.findUnique({
    where: { id: departmentId },
    select: { faculty: { select: { universityId: true } } },
  });
  if (!department) throw codedNotFound('RESOURCE_NOT_FOUND');
  return department.faculty.universityId;
}

/** Firma yalnız yayımlanan soruları kendi üniversitesinde okuyabilir. */
export async function companyHavuzQuestions(db: PrismaClient, departmentId: string, page: number) {
  const university = await universityId(db, departmentId);
  const where = {
    status: 'PUBLISHED' as const,
    department: { faculty: { universityId: university } },
  };
  const [rows, total] = await Promise.all([
    db.havuzQuestion.findMany({
      where,
      select: {
        id: true,
        text: true,
        isArchive: true,
        author: { select: { name: true, deletedAt: true } },
        department: { select: { name: true } },
        _count: { select: { answers: { where: { status: 'PUBLISHED' } } } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * 20,
      take: 20,
    }),
    db.havuzQuestion.count({ where }),
  ]);
  return {
    page,
    total,
    items: rows.map((row) => ({
      id: row.id,
      text: row.text,
      authorName: row.isArchive || row.author?.deletedAt ? null : (row.author?.name ?? null),
      departmentName: row.isArchive ? null : row.department.name,
      answerCount: row._count.answers,
    })),
  };
}

export async function companyHavuzQuestion(
  db: PrismaClient,
  departmentId: string,
  id: string,
  page: number,
) {
  const university = await universityId(db, departmentId);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "HavuzQuestion" WHERE "id" = ${id} FOR SHARE`;
    const question = await tx.havuzQuestion.findFirst({
      where: { id, status: 'PUBLISHED', department: { faculty: { universityId: university } } },
      select: {
        id: true,
        text: true,
        isArchive: true,
        author: { select: { name: true, deletedAt: true } },
        department: { select: { name: true } },
      },
    });
    if (!question) throw codedNotFound('RESOURCE_NOT_FOUND');
    const where = { questionId: id, status: 'PUBLISHED' as const };
    const answers = await tx.havuzAnswer.findMany({
      where,
      select: {
        id: true,
        text: true,
        isArchive: true,
        author: { select: { name: true, deletedAt: true } },
        department: { select: { name: true } },
      },
      orderBy: [{ isSelected: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * 50,
      take: 50,
    });
    const total = await tx.havuzAnswer.count({ where });
    const present = (row: typeof question) => ({
      id: row.id,
      text: row.text,
      authorName: row.isArchive || row.author?.deletedAt ? null : (row.author?.name ?? null),
      departmentName: row.isArchive ? null : row.department.name,
    });
    return { question: present(question), answers: answers.map(present), total, page };
  });
}

/** Karar anında hesabı, zorunlu rızayı ve içeriğin kapsamını yeniden doğrula. */
export async function reportCompanyHavuz(
  db: PrismaClient,
  userId: string,
  input: HavuzReportInput,
) {
  const parsed = havuzReportSchema.parse(input);
  return db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR SHARE`;
      const now = new Date();
      const actor = await loadActor(tx, userId, now);
      if (
        !actor ||
        !evaluateAccess(actor.facts, { action: 'selfProfile' }).allowed ||
        actor.facts.memberships.some((membership) => membership.endedAt === null)
      )
        throw codedForbidden('AUTH_FORBIDDEN');
      await requireConsent(tx, userId);
      const account = await tx.companyAccount.findUnique({
        where: { userId },
        select: {
          status: true,
          department: { select: { faculty: { select: { universityId: true } } } },
          user: { select: { email: true, emailVerified: true } },
        },
      });
      if (
        !account ||
        account.status !== 'VERIFIED' ||
        !account.user.emailVerified ||
        !isCorporateEmail(account.user.email)
      )
        throw codedForbidden('AUTH_FORBIDDEN');
      const university = account.department.faculty.universityId;
      const candidate =
        parsed.target === 'QUESTION'
          ? { questionId: parsed.id }
          : await tx.havuzAnswer.findUnique({
              where: { id: parsed.id },
              select: { questionId: true },
            });
      if (!candidate) throw codedNotFound('RESOURCE_NOT_FOUND');
      await tx.$queryRaw`SELECT "id" FROM "HavuzQuestion" WHERE "id" = ${candidate.questionId} FOR SHARE`;
      if (parsed.target === 'ANSWER')
        await tx.$queryRaw`SELECT "id" FROM "HavuzAnswer" WHERE "id" = ${parsed.id} FOR SHARE`;
      const question = await tx.havuzQuestion.findFirst({
        where: {
          id: candidate.questionId,
          status: 'PUBLISHED',
          department: { faculty: { universityId: university } },
        },
        select: { authorId: true },
      });
      if (!question) throw codedNotFound('RESOURCE_NOT_FOUND');
      const answer =
        parsed.target === 'ANSWER'
          ? await tx.havuzAnswer.findFirst({
              where: { id: parsed.id, questionId: candidate.questionId, status: 'PUBLISHED' },
              select: { authorId: true },
            })
          : null;
      if (
        (parsed.target === 'ANSWER' && !answer) ||
        (parsed.target === 'QUESTION' ? question.authorId : answer?.authorId) === userId
      )
        throw codedNotFound('RESOURCE_NOT_FOUND');
      const target =
        parsed.target === 'QUESTION' ? { questionId: parsed.id } : { answerId: parsed.id };
      if (
        await tx.havuzReport.findFirst({
          where: { reporterId: userId, status: 'OPEN', ...target },
          select: { id: true },
        })
      )
        throw codedConflict('REPORT_ALREADY_OPEN');
      await consumeRateLimit(tx, RATE_LIMITS.havuzReport, userId, now);
      const report = await tx.havuzReport.create({
        data: {
          reporterId: userId,
          reason: parsed.reason,
          targetType: parsed.target === 'QUESTION' ? 'HAVUZ_QUESTION' : 'HAVUZ_ANSWER',
          ...target,
        },
        select: { id: true },
      });
      return { id: report.id };
    },
    { timeout: 20_000, maxWait: 10_000 },
  );
}
