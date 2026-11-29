import type { PrismaClient } from '../src/generated/prisma/client';
import { normalizeName } from '../src/server/rules/dictionary';
import { createTestPrisma } from '../src/test/db';

/** Üretim seed'ini aynı DB'de, başka testin doğal/sabit anahtarlarına dokunmadan çalıştırır. */
export function seedDataForTest(data: typeof import('./seed-data'), scope: string) {
  const institution = data.INSTITUTION_SEED;
  return {
    ...data,
    INSTITUTION_SEED: {
      university: {
        ...institution.university,
        name: `${institution.university.name} (${scope})`,
        shortName: `${institution.university.shortName}-${scope}`,
      },
      faculty: { ...institution.faculty, name: `${institution.faculty.name} (${scope})` },
      department: {
        ...institution.department,
        name: `${institution.department.name} (${scope})`,
        code: `${institution.department.code}-${scope}`,
      },
    },
    TEST_PERSONAS: Object.fromEntries(
      Object.entries(data.TEST_PERSONAS).map(([key, value]) => [
        key,
        { ...value, email: scopedEmail(value.email, scope) },
      ]),
    ),
  };
}

export function seedIdsForTest(ids: typeof import('./seed-util'), scope: string) {
  return {
    ...ids,
    seedId: (namespace: string, key: string) => ids.seedId(`${scope}:${namespace}`, key),
    seedUuid: (namespace: string, key: string) => ids.seedUuid(`${scope}:${namespace}`, key),
  };
}

function scopedEmail(email: string, scope: string) {
  return email.startsWith(`${scope}-`) ? email : `${scope}-${email}`;
}

export function seedCompanyName(name: string, scope: string) {
  const prefix = `Örnek ${scope} `;
  return name.startsWith(prefix) ? name : prefix + name.replace(/^Örnek\s*/, '');
}

/** Faz 2'nin sabit örnek e-posta/şirket adları da dosyaya özgü doğal anahtar alır. */
export function createSeedTestPrisma(scope: string): PrismaClient {
  return createTestPrisma().$extends({
    query: {
      user: {
        upsert({ args, query }) {
          args.create.email = scopedEmail(args.create.email, scope);
          if (typeof args.update.email === 'string')
            args.update.email = scopedEmail(args.update.email, scope);
          return query(args);
        },
      },
      company: {
        create({ args, query }) {
          args.data.name = seedCompanyName(args.data.name, scope);
          args.data.normalizedName = normalizeName(args.data.name, 'COMPANY');
          return query(args);
        },
        upsert({ args, query }) {
          const name = seedCompanyName(args.create.name, scope);
          const normalizedName = normalizeName(name, 'COMPANY');
          if (args.where.normalizedName) args.where.normalizedName = normalizedName;
          args.create = { ...args.create, name, normalizedName };
          if (typeof args.update.name === 'string')
            args.update = { ...args.update, name, normalizedName };
          return query(args);
        },
      },
    },
  }) as unknown as PrismaClient;
}

/** Yalnız bu dosyanın ayrı kurumundaki bağları siler; rıza/audit taşıyan kullanıcılar kalır. */
export async function cleanupSeedTestScope(db: PrismaClient, scope: string) {
  const departments = await db.department.findMany({
    where: {
      code: { endsWith: `-${scope}` },
      faculty: { university: { name: { endsWith: `(${scope})` } } },
    },
    select: { id: true, faculty: { select: { id: true, universityId: true } } },
  });
  const departmentIds = departments.map((row) => row.id);
  const users = await db.membership.findMany({
    where: { departmentId: { in: departmentIds } },
    select: { userId: true },
  });
  const userIds = users.map((row) => row.userId);
  await db.availabilityRule.deleteMany({ where: { mentorId: { in: userIds } } });
  await db.mentorProfile.deleteMany({ where: { userId: { in: userIds } } });
  await db.adminGrant.deleteMany({ where: { userId: { in: userIds } } });
  await db.membership.deleteMany({ where: { departmentId: { in: departmentIds } } });
  await db.event.deleteMany({ where: { departmentId: { in: departmentIds } } });
  await db.course.deleteMany({ where: { departmentId: { in: departmentIds } } });
  await db.department.deleteMany({ where: { id: { in: departmentIds } } });
  await db.faculty.deleteMany({ where: { id: { in: departments.map((row) => row.faculty.id) } } });
  await db.university.deleteMany({
    where: { id: { in: departments.map((row) => row.faculty.universityId) } },
  });
}
