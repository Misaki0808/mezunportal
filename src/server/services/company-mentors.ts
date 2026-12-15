import 'server-only';
import type { Prisma, PrismaClient } from '@/generated/prisma/client';
import { codedNotFound } from '@/lib/errors';
import { mentorRatings } from './feedback-summary';
import { visibleMentorWhere } from './mentor-directory';
import { withoutRequestBlock } from './request-block';

/** Firmaya yalnız kendi üniversitesindeki, dizinde ve firma sıralamasında görünür mentorlar döner. */
export async function companyMentorRanking(
  db: PrismaClient | Prisma.TransactionClient,
  companyUserId: string,
  departmentId: string,
) {
  const department = await db.department.findUnique({
    where: { id: departmentId },
    select: { faculty: { select: { universityId: true } } },
  });
  if (!department) throw codedNotFound('RESOURCE_NOT_FOUND');
  const now = new Date();
  const visible = {
    AND: [
      visibleMentorWhere([department.faculty.universityId], companyUserId, {}, now),
      { user: withoutRequestBlock(companyUserId) },
    ],
  };
  const candidates = await db.mentorProfile.findMany({
    where: { ...visible, companyRankingVisible: true },
    select: { userId: true },
    orderBy: { userId: 'asc' },
  });
  const candidateIds = candidates.map((row) => row.userId);
  if (!candidateIds.length) return [];
  // Önce kullanıcı, sonra mentor satırı: görünürlük kapatması ve hesap silmeyle aynı sırada.
  await db.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ANY(${candidateIds}::text[]) ORDER BY "id" FOR SHARE`;
  await db.$queryRaw`SELECT "userId" FROM "MentorProfile" WHERE "userId" = ANY(${candidateIds}::text[]) ORDER BY "userId" FOR SHARE`;
  const rows = await db.mentorProfile.findMany({
    where: {
      AND: [visible, { userId: { in: candidateIds } }],
      companyRankingVisible: true,
    },
    select: {
      userId: true,
      user: {
        select: {
          name: true,
          positions: {
            where: { isCurrent: true },
            select: { companyRaw: true, titleRaw: true },
            orderBy: [{ startYear: 'desc' }, { startMonth: 'desc' }, { id: 'asc' }],
            take: 1,
          },
        },
      },
    },
    orderBy: { userId: 'asc' },
  });
  const ids = rows.map((row) => row.userId);
  if (!ids.length) return [];
  const ratings = await mentorRatings(db, ids);
  const appointments = await db.appointment.groupBy({
    by: ['mentorId'],
    where: { mentorId: { in: ids }, status: 'COMPLETED' },
    _count: { _all: true },
  });
  const points = await db.pointEntry.groupBy({
    by: ['userId'],
    where: { userId: { in: ids }, status: 'FINAL' },
    _sum: { points: true },
  });
  const counts = new Map(appointments.map((item) => [item.mentorId, item._count._all]));
  const totals = new Map(points.map((item) => [item.userId, item._sum.points ?? 0]));
  return rows
    .map((row) => ({
      id: row.userId,
      name: row.user.name,
      title: row.user.positions[0]?.titleRaw ?? null,
      company: row.user.positions[0]?.companyRaw ?? null,
      completedMeetings: counts.get(row.userId) ?? 0,
      points: totals.get(row.userId) ?? 0,
      rating: ratings.get(row.userId)?.average ?? null,
    }))
    .sort(
      (a, b) =>
        b.completedMeetings - a.completedMeetings ||
        b.points - a.points ||
        a.name.localeCompare(b.name, 'tr') ||
        a.id.localeCompare(b.id),
    );
}
