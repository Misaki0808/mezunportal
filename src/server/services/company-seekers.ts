import 'server-only';
import type { Prisma } from '@/generated/prisma/client';
import { companySeekerPageSchema } from '@/contracts/company-seekers';
import { CURRENT_CONSENT_VERSIONS } from '@/contracts/privacy';
import { type SearchSeekersInput, searchSeekersSchema } from '@/contracts/job-seekers';
import { codedNotFound, codedRateLimited } from '@/lib/errors';
import { findSeekerByRef, searchSeekerRows } from '../repositories/job-seekers';
import { studentFeedbackSummary, type StudentFeedback } from '../rules/feedback-summary';
import { consumeRateLimitBy, peekRateLimit, RATE_LIMITS } from './rateLimit';
import { seekerCardFromRow } from './job-seekers';

/** Çağıran şirketi ve rızayı kullanıcı kilidinde doğrular. Adayı tanımlayan alanlar yalnız sunucudadır. */
export async function searchCompanySeekers(
  tx: Prisma.TransactionClient,
  companyUserId: string,
  departmentId: string,
  input: SearchSeekersInput,
  now = new Date(),
) {
  const parsed = searchSeekersSchema.parse(input);
  const department = await tx.department.findUnique({
    where: { id: departmentId },
    select: { faculty: { select: { universityId: true } } },
  });
  if (!department) throw codedNotFound('RESOURCE_NOT_FOUND');
  const { remaining } = await peekRateLimit(tx, RATE_LIMITS.seekerCards, companyUserId, now);
  if (remaining <= 0) throw codedRateLimited('RATE_LIMITED');
  const query = {
    viewerId: companyUserId,
    universityIds: [department.faculty.universityId],
    now,
    consentVersion: CURRENT_CONSENT_VERSIONS.JOB_SEEKER_VISIBILITY,
    companyConsentVersion: CURRENT_CONSENT_VERSIONS.JOB_SEEKER_COMPANY_VISIBILITY,
    departmentId: parsed.departmentId,
    tagSlugs: parsed.tags,
    termYear: parsed.termYear,
    termSeason: parsed.termSeason,
  };
  const found = await searchSeekerRows(tx, query, {
    limit: Math.min(parsed.pageSize, remaining),
    offset: (parsed.page - 1) * parsed.pageSize,
  });
  const ids = found.rows.map((row) => row.userId).sort();
  // Öğrencinin rıza geri alması ve hesap silmesi de aynı User kilidini kullanır; kilitten sonra tekrar oku.
  if (ids.length)
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ANY(${ids}::text[]) ORDER BY "id" FOR SHARE`;
  const rows = [];
  for (const original of found.rows) {
    const current = await findSeekerByRef(tx, query, original.ref);
    if (current) rows.push(current);
  }
  const { total } = await searchSeekerRows(tx, query, { limit: 0, offset: 0 });
  if (rows.length) {
    await consumeRateLimitBy(tx, RATE_LIMITS.seekerCards, companyUserId, rows.length, now);
    await tx.profile.updateMany({
      where: { seekerRef: { in: rows.map((row) => row.ref) } },
      data: { seekerViewCount: { increment: 1 } },
    });
  }
  const keptIds = rows.map((row) => row.userId);
  const counts = keptIds.length
    ? await tx.appointment.groupBy({
        by: ['menteeId'],
        where: { menteeId: { in: keptIds }, status: 'COMPLETED' },
        _count: { _all: true },
      })
    : [];
  const feedbacks = keptIds.length
    ? await tx.sessionFeedback.findMany({
        where: { happened: true, appointment: { menteeId: { in: keptIds }, status: 'COMPLETED' } },
        select: {
          authorId: true,
          answerOne: true,
          answerTwo: true,
          answerThree: true,
          appointment: { select: { mentorId: true, menteeId: true } },
        },
      })
    : [];
  const totals = new Map(counts.map((row) => [row.menteeId, row._count._all]));
  const summaries = new Map<string, StudentFeedback[]>();
  for (const row of feedbacks) {
    if (
      row.authorId !== row.appointment.mentorId ||
      !row.answerOne ||
      !row.answerTwo ||
      !row.answerThree
    )
      continue;
    const list = summaries.get(row.appointment.menteeId) ?? [];
    list.push({
      mentorId: row.appointment.mentorId,
      answerOne: row.answerOne,
      answerTwo: row.answerTwo,
      answerThree: row.answerThree,
    });
    summaries.set(row.appointment.menteeId, list);
  }
  return companySeekerPageSchema.parse({
    items: rows.map((row) => ({
      ...seekerCardFromRow(row, now),
      completedMeetings: totals.get(row.userId) ?? 0,
      supportSummary: studentFeedbackSummary(summaries.get(row.userId) ?? [], companyUserId),
    })),
    total,
    page: parsed.page,
    pageSize: parsed.pageSize,
    remainingCardsToday: remaining - rows.length,
  });
}
