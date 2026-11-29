import 'server-only';
import type { PrismaClient } from '@/generated/prisma/client';
import { codedNotFound } from '@/lib/errors';
import { mentorRatings } from './feedback-summary';
import { visibleMentorWhere } from './mentor-directory';

/** Firmaya yalnız kendi üniversitesindeki, dizinde ve firma sıralamasında görünür mentorlar döner. */
export async function companyMentorRanking(
  db: PrismaClient,
  companyUserId: string,
  departmentId: string,
) {
  const department = await db.department.findUnique({
    where: { id: departmentId },
    select: { faculty: { select: { universityId: true } } },
  });
  if (!department) throw codedNotFound('RESOURCE_NOT_FOUND');
  const now = new Date();
  const rows = await db.mentorProfile.findMany({
    where: {
      ...visibleMentorWhere([department.faculty.universityId], companyUserId, {}, now),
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
    take: 500,
  });
  const ids = rows.map((row) => row.userId);
  if (!ids.length) return [];
  const [ratings, appointments, points] = await Promise.all([
    mentorRatings(db, ids),
    db.appointment.groupBy({
      by: ['mentorId'],
      where: { mentorId: { in: ids }, status: 'COMPLETED' },
      _count: { _all: true },
    }),
    db.pointEntry.groupBy({
      by: ['userId'],
      where: { userId: { in: ids }, status: 'FINAL' },
      _sum: { points: true },
    }),
  ]);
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
