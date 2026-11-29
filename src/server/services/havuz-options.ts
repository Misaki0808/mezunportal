import 'server-only';
import type { PrismaClient } from '@/generated/prisma/client';
import type { Actor } from '../permissions/actor';
import { viewerUniversityIds } from './search';

/** Seçenekler yalnız arayanın doğrulanmış üniversitelerinden gelir; sunucu süzgeci ayrıca uygulanır. */
export async function havuzDepartmentOptions(db: PrismaClient, actor: Actor) {
  const universityIds = await viewerUniversityIds(db, actor);
  return db.department.findMany({
    where: { faculty: { universityId: { in: universityIds } } },
    orderBy: { name: 'asc' },
    select: { id: true, name: true },
  });
}
