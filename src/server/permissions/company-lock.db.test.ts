import { afterAll, expect, it, vi } from 'vitest';
import { createTestPrisma } from '@/test/db';
import {
  addGrant,
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
} from '@/test/fixtures';
import { isCodedError } from '@/lib/errors';

const session = vi.hoisted(() => ({ userId: '' }));
vi.mock('../db', () => ({ getDb: () => db }));
vi.mock('./session', () => ({ getSessionUserId: async () => session.userId }));
import { withLockedCompany } from './company';
import { applyForCompany, decideCompanyApplication } from '../services/company-account';

const db = createTestPrisma();
afterAll(() => db.$disconnect());

it('firma okuması askı işlemiyle kullanıcı kilidinde sıralanır; askıdan sonra veri okunmaz', async () => {
  const institution = await createInstitution(db);
  const user = await createUser(db, { email: `${crypto.randomUUID()}@firma.example` });
  const admin = await createUser(db);
  await grantRequiredConsents(db, user);
  await grantRequiredConsents(db, admin);
  await addMembership(db, { userId: admin, departmentId: institution.deptA1, role: 'ACADEMIC' });
  await addGrant(db, { userId: admin, scope: 'DEPARTMENT', departmentId: institution.deptA1 });
  const application = await applyForCompany(db, user, {
    departmentId: institution.deptA1,
    companyName: 'Kilit Firması',
    contactTitle: 'Yetkili',
  });
  await decideCompanyApplication(db, admin, {
    id: application.id,
    decision: 'APPROVE',
    reason: 'Başvuru doğrulandı',
  });
  session.userId = user;
  let called = false;
  const result = await withLockedCompany('MENTORS', async () => {
    called = true;
    const error = await db
      .$transaction(async (tx) => {
        await tx.$executeRaw`SET LOCAL lock_timeout = '100ms'`;
        await tx.user.update({ where: { id: user }, data: { banned: true } });
      })
      .catch((caught: unknown) => caught);
    expect(String(error)).toMatch(/lock timeout/i);
    return 'ok';
  });
  expect(result).toBe('ok');
  expect(called).toBe(true);
  await db.user.update({ where: { id: user }, data: { banned: true } });
  called = false;
  const failure = await withLockedCompany('MENTORS', async () => {
    called = true;
    return 'data';
  }).catch((error: unknown) => error);
  expect(isCodedError(failure) && failure.code).toBe('AUTH_ACCOUNT_SUSPENDED');
  expect(called).toBe(false);
});
