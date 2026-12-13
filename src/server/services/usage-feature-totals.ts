import 'server-only';

import { JOB_POSTING_SECTION_METHOD } from '@/contracts/job-postings';
import { REPORT_MIN_GROUP_SIZE } from '@/contracts/admin';
import type { UsageFeatureTotals } from '@/contracts/metrics';
import { Prisma } from '@/generated/prisma/client';

type Aggregate = { key: string; count: number; smallGroupPeople: number; average: number | null };

/** Canlı kayıtlardan, tek anlık görüntüde hesaplanır. SQL dışına yalnız sayılar çıkar. */
export async function getUsageFeatureTotals(
  tx: Prisma.TransactionClient,
  departments: string[] | null,
  from: Date,
  to: Date,
  now: Date,
): Promise<UsageFeatureTotals> {
  const scoped = (department: Prisma.Sql) =>
    departments === null
      ? Prisma.sql`TRUE`
      : Prisma.sql`${department} = ANY(${departments}::text[])`;
  const inRange = (date: Prisma.Sql) => Prisma.sql`${date} >= ${from} AND ${date} < ${to}`;
  const feedbackWindowStart = new Date(from.getTime() - 3600_000);
  const personal = JOB_POSTING_SECTION_METHOD.PERSONAL;
  const external = JOB_POSTING_SECTION_METHOD.EXTERNAL;

  const rows = await tx.$queryRaw<Aggregate[]>`
    WITH active_users AS (
      SELECT "id" FROM "User"
      WHERE "deletedAt" IS NULL AND (NOT "banned" OR "banExpires" <= ${now})
    ),
    -- Kayıtta bölüm anlık görüntüsü yoksa eventSubject rol sırası kullanılır.
    subjects AS (
      SELECT DISTINCT ON ("userId") "userId", "departmentId", "role"
      FROM "Membership"
      WHERE "verificationStatus" = 'VERIFIED' AND "endedAt" IS NULL
      ORDER BY "userId", "role" DESC, "departmentId" COLLATE "C"
    ),
    conversations AS (
      SELECT c."id", c."initiatorId", c."status", c."createdAt", c."decidedAt", s."departmentId"
      FROM "Conversation" c
      JOIN active_users u ON u."id" = c."initiatorId"
      LEFT JOIN subjects s ON s."userId" = c."initiatorId"
      WHERE NOT EXISTS (
        SELECT 1 FROM "ConversationMember" m
        LEFT JOIN active_users member ON member."id" = m."userId"
        WHERE m."conversationId" = c."id" AND member."id" IS NULL
      )
    ),
    messages AS (
      SELECT m."conversationId", m."senderId", s."departmentId"
      FROM "Message" m
      JOIN conversations c ON c."id" = m."conversationId" AND c."status" = 'ACCEPTED'
      JOIN active_users u ON u."id" = m."senderId"
      LEFT JOIN subjects s ON s."userId" = m."senderId"
      WHERE m."deletedAt" IS NULL AND ${inRange(Prisma.sql`m."createdAt"`)}
    ),
    companies AS (
      SELECT c."id", c."userId", c."status", c."createdAt", c."departmentId"
      FROM "CompanyAccount" c
      JOIN active_users u ON u."id" = c."userId"
      WHERE ${scoped(Prisma.sql`c."departmentId"`)}
    ),
    meetings AS (
      SELECT a."id", a."mentorId", a."menteeId", a."status", a."endsAt",
        a."endsAt" + INTERVAL '1 hour' AS feedback_available_at,
        mentee_subject."departmentId"
      FROM "Appointment" a
      JOIN active_users mentor ON mentor."id" = a."mentorId"
      JOIN active_users mentee ON mentee."id" = a."menteeId"
      LEFT JOIN subjects mentee_subject ON mentee_subject."userId" = a."menteeId"
      WHERE a."status" IN ('CONFIRMED', 'COMPLETED', 'NO_SHOW')
        AND a."endsAt" >= ${feedbackWindowStart} AND a."endsAt" < ${to} AND a."endsAt" <= ${now}
        AND ${scoped(Prisma.sql`mentee_subject."departmentId"`)}
    ),
    feedback AS (
      SELECT participant.id AS person, f."id" IS NOT NULL AS answered, f."ratingHalf", a."departmentId"
      FROM meetings a
      CROSS JOIN LATERAL (VALUES (a."mentorId"), (a."menteeId")) participant(id)
      LEFT JOIN "SessionFeedback" f ON f."appointmentId" = a."id" AND f."authorId" = participant.id
        AND f."createdAt" < ${to} AND f."createdAt" <= ${now}
      WHERE ${inRange(Prisma.sql`a.feedback_available_at`)} AND a.feedback_available_at <= ${now}
    ),
    facts (key, person, department, rating) AS (
      SELECT 'havuzQuestions', q."authorId", q."departmentIdAtWrite", NULL::smallint
      FROM "HavuzQuestion" q JOIN active_users u ON u."id" = q."authorId"
      WHERE q."status" NOT IN ('DELETED', 'REJECTED') AND NOT q."isArchive" AND ${inRange(Prisma.sql`q."createdAt"`)}
        AND ${scoped(Prisma.sql`q."departmentIdAtWrite"`)}
      UNION ALL
      SELECT CASE WHEN a."isSelected" THEN 'havuzSelectedAnswers' ELSE 'havuzOtherAnswers' END, a."authorId", a."departmentIdAtWrite", NULL
      FROM "HavuzAnswer" a
      JOIN active_users u ON u."id" = a."authorId"
      JOIN "HavuzQuestion" q ON q."id" = a."questionId" AND q."status" NOT IN ('DELETED', 'REJECTED')
      LEFT JOIN active_users qa ON qa."id" = q."authorId"
      WHERE a."status" NOT IN ('DELETED', 'REJECTED') AND NOT a."isArchive" AND (q."isArchive" OR qa."id" IS NOT NULL)
        AND ${inRange(Prisma.sql`a."createdAt"`)} AND ${scoped(Prisma.sql`a."departmentIdAtWrite"`)}
      UNION ALL
      SELECT CASE
               WHEN c."status" = 'ACCEPTED' AND c."decidedAt" <= c."createdAt" THEN 'appointmentConversations'
               WHEN c."status" = 'ACCEPTED' THEN 'messageRequestsAccepted'
               WHEN c."status" = 'DECLINED' THEN 'messageRequestsDeclined'
               ELSE 'messageRequestsPending'
             END, c."initiatorId", c."departmentId", NULL
      FROM conversations c
      WHERE ${inRange(Prisma.sql`c."createdAt"`)} AND ${scoped(Prisma.sql`c."departmentId"`)}
      UNION ALL
      SELECT 'activeConversations', c."initiatorId", c."departmentId", NULL
      FROM conversations c
      WHERE ${scoped(Prisma.sql`c."departmentId"`)}
        AND EXISTS (SELECT 1 FROM messages m WHERE m."conversationId" = c."id")
      UNION ALL
      SELECT 'messages', m."senderId", m."departmentId", NULL
      FROM messages m WHERE ${scoped(Prisma.sql`m."departmentId"`)}
      UNION ALL
      SELECT CASE c."status" WHEN 'VERIFIED' THEN 'companyApplicationsApproved'
               WHEN 'REJECTED' THEN 'companyApplicationsRejected' ELSE 'companyApplicationsPending' END, c."userId", c."departmentId", NULL
      FROM companies c WHERE ${inRange(Prisma.sql`c."createdAt"`)}
      UNION ALL
      SELECT 'companyContactRequests', r."requesterId", c."departmentId", NULL
      FROM "ContactRequest" r JOIN companies c ON c."id" = r."requesterCompanyId"
      JOIN active_users target ON target."id" = r."targetId"
      WHERE ${inRange(Prisma.sql`r."createdAt"`)}
      UNION ALL
      SELECT CASE WHEN j."applyMethod" = ${personal}::"JobApplyMethod" THEN 'personalPostings'
               WHEN j."companyAccountId" IS NOT NULL THEN 'companyExternalPostings'
               ELSE 'otherExternalPostings' END, j."authorId", j."departmentIdAtWrite", NULL
      FROM "JobPosting" j JOIN active_users u ON u."id" = j."authorId"
      WHERE j."applyMethod" IN (${personal}::"JobApplyMethod", ${external}::"JobApplyMethod")
        AND ${inRange(Prisma.sql`j."publishedAt"`)} AND ${scoped(Prisma.sql`j."departmentIdAtWrite"`)}
      UNION ALL
      SELECT 'studentMentorMeetings', a."mentorId", a."departmentId", NULL
      FROM meetings a
      WHERE a."status" = 'COMPLETED' AND ${inRange(Prisma.sql`a."endsAt"`)}
        AND EXISTS (
          SELECT 1 FROM "Membership" m
          WHERE m."userId" = a."mentorId" AND m."role" = 'STUDENT'
            AND m."verificationStatus" = 'VERIFIED' AND m."verifiedAt" <= a."endsAt"
            AND (m."endedAt" IS NULL OR m."endedAt" > a."endsAt")
        )
      UNION ALL
      SELECT CASE WHEN f.answered THEN 'feedbackAnswered' ELSE 'feedbackUnanswered' END, f.person, f."departmentId", NULL
      FROM feedback f
      UNION ALL
      SELECT 'feedbackAverageRating', f.person, f."departmentId", f."ratingHalf"
      FROM feedback f WHERE f."ratingHalf" IS NOT NULL
    ),
    small_groups AS (
      SELECT key, department FROM facts GROUP BY key, department
      HAVING count(DISTINCT person) < ${REPORT_MIN_GROUP_SIZE}
    )
    SELECT f.key, count(*)::int AS count,
      count(DISTINCT f.person) FILTER (WHERE g.key IS NOT NULL)::int AS "smallGroupPeople",
      avg(f.rating)::float8 / 2 AS average
    FROM facts f LEFT JOIN small_groups g ON g.key = f.key AND g.department IS NOT DISTINCT FROM f.department
    GROUP BY f.key
  `;

  const byKey = new Map(rows.map((row) => [row.key, row]));
  const count = (key: string) => {
    const row = byKey.get(key);
    if (!row?.count) return 0;
    return row.smallGroupPeople > 0 && row.smallGroupPeople < REPORT_MIN_GROUP_SIZE
      ? null
      : row.count;
  };
  // Toplamdan görünür alt kümeler çıkarılarak küçük bir küme bulunamasın.
  const sum = (...counts: (number | null)[]) =>
    counts.some((value) => value === null)
      ? null
      : counts.reduce<number>((a, b) => a + (b ?? 0), 0);

  const havuzSelectedAnswers = count('havuzSelectedAnswers');
  const messageRequestsAccepted = count('messageRequestsAccepted');
  const messageRequestsDeclined = count('messageRequestsDeclined');
  const companyApplicationsPending = count('companyApplicationsPending');
  const companyApplicationsApproved = count('companyApplicationsApproved');
  const companyApplicationsRejected = count('companyApplicationsRejected');
  const companyExternalPostings = count('companyExternalPostings');
  const feedbackAnswered = count('feedbackAnswered');
  const feedbackUnanswered = count('feedbackUnanswered');
  const eligibleFeedback = sum(feedbackAnswered, feedbackUnanswered);
  return {
    havuzQuestions: count('havuzQuestions'),
    havuzAnswers: sum(havuzSelectedAnswers, count('havuzOtherAnswers')),
    havuzSelectedAnswers,
    messageRequests: sum(
      messageRequestsAccepted,
      messageRequestsDeclined,
      count('messageRequestsPending'),
    ),
    messageRequestsAccepted,
    messageRequestsDeclined,
    appointmentConversations: count('appointmentConversations'),
    activeConversations: count('activeConversations'),
    messages: count('messages'),
    companyApplications: sum(
      companyApplicationsPending,
      companyApplicationsApproved,
      companyApplicationsRejected,
    ),
    companyApplicationsPending,
    companyApplicationsApproved,
    companyApplicationsRejected,
    companyContactRequests: count('companyContactRequests'),
    companyExternalPostings,
    studentMentorMeetings: count('studentMentorMeetings'),
    personalPostings: count('personalPostings'),
    externalPostings: sum(companyExternalPostings, count('otherExternalPostings')),
    feedbackResponseRate:
      eligibleFeedback === null || feedbackAnswered === null
        ? null
        : eligibleFeedback === 0
          ? 'NO_DATA'
          : feedbackAnswered / eligibleFeedback,
    feedbackAverageRating:
      count('feedbackAverageRating') === null
        ? null
        : (byKey.get('feedbackAverageRating')?.average ?? 'NO_DATA'),
  };
}
