import { afterAll, expect, it } from 'vitest';
import { createTestPrisma } from '@/test/db';
import {
  addGrant,
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
} from '@/test/fixtures';
import { isCodedError } from '@/lib/errors';
import { applyForCompany, decideCompanyApplication } from './company-account';

const db = createTestPrisma();
afterAll(() => db.$disconnect());
const errorCode = async (p: Promise<unknown>) => {
  const result = await p.catch((error: unknown) => error);
  return isCodedError(result) ? result.code : null;
};

it('firma üye olmadan başvurur; kapsam dışı yönetici reddedilir, onay kararı işlem kaydına yazılır', async () => {
  const institution = await createInstitution(db);
  const user = await createUser(db, { email: `yetkili-${crypto.randomUUID()}@ornek-firma.com` });
  const admin = await createUser(db);
  const foreignAdmin = await createUser(db);
  await grantRequiredConsents(db, user);
  for (const [adminId, departmentId] of [
    [admin, institution.deptA1],
    [foreignAdmin, institution.deptB1],
  ] as const) {
    await addMembership(db, { userId: adminId, departmentId, role: 'ACADEMIC' });
    await addGrant(db, { userId: adminId, scope: 'DEPARTMENT', departmentId });
    await grantRequiredConsents(db, adminId);
  }
  const application = await applyForCompany(db, user, {
    departmentId: institution.deptA1,
    companyName: 'Örnek Firma AŞ',
    contactTitle: 'İnsan kaynakları',
  });
  expect(application.status).toBe('PENDING');
  expect(await db.membership.count({ where: { userId: user } })).toBe(0);
  const decision = {
    id: application.id,
    decision: 'APPROVE' as const,
    reason: 'Kurumsal başvuru incelendi',
  };
  expect(await errorCode(decideCompanyApplication(db, foreignAdmin, decision))).toBe(
    'RESOURCE_NOT_FOUND',
  );
  expect(await decideCompanyApplication(db, admin, decision)).toMatchObject({ status: 'VERIFIED' });
  const audit = await db.adminAuditLog.findFirstOrThrow({
    where: { targetType: 'COMPANY_ACCOUNT', targetId: application.id },
  });
  expect(audit.action).toBe('COMPANY_APPROVE');
  expect(JSON.stringify(audit.metadata)).not.toContain('ornek-firma');
});

it('ücretsiz veya üniversite e-postası ve etkin üyelik firma başvurusunda reddedilir', async () => {
  const institution = await createInstitution(db);
  for (const email of [
    `${crypto.randomUUID()}@gmail.com`,
    `${crypto.randomUUID()}@ogr.iu.edu.tr`,
  ]) {
    const user = await createUser(db, { email });
    await grantRequiredConsents(db, user);
    expect(
      await errorCode(
        applyForCompany(db, user, {
          departmentId: institution.deptA1,
          companyName: 'Örnek Firma',
          contactTitle: 'Yetkili',
        }),
      ),
    ).toBe('EMAIL_DOMAIN_NOT_ALLOWED');
  }
  const inactive = await createUser(db, { email: `${crypto.randomUUID()}@sirket.example` });
  await grantRequiredConsents(db, inactive);
  await db.department.update({ where: { id: institution.deptA2 }, data: { isActive: false } });
  expect(
    await errorCode(
      applyForCompany(db, inactive, {
        departmentId: institution.deptA2,
        companyName: 'Örnek Firma',
        contactTitle: 'Yetkili',
      }),
    ),
  ).toBe('RESOURCE_NOT_FOUND');
  const member = await createUser(db, { email: `${crypto.randomUUID()}@sirket.example` });
  await addMembership(db, {
    userId: member,
    departmentId: institution.deptA1,
    role: 'STUDENT',
    entryYear: 2026,
  });
  await grantRequiredConsents(db, member);
  expect(
    await errorCode(
      applyForCompany(db, member, {
        departmentId: institution.deptA1,
        companyName: 'Örnek Firma',
        contactTitle: 'Yetkili',
      }),
    ),
  ).toBe('AUTH_FORBIDDEN');
});
