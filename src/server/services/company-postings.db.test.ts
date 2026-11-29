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
import { createCompanyPosting } from './company-postings';
import { reviewJobPosting } from './job-posting-moderation';
import { searchJobPostings } from './job-postings';
import { awardForJobPosting } from './points';

const db = createTestPrisma();
afterAll(() => db.$disconnect());
const code = async (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => (isCodedError(error) ? error.code : `HATA:${String(error)}`),
  );

it('firma ilanı yalnız dış bağlantılıdır, aynı üniversitede görünür ve puan üretmez', async () => {
  const inst = await createInstitution(db);
  const foreign = await createInstitution(db);
  const userId = await createUser(db, {
    name: 'Gizli Yetkili',
    email: `${crypto.randomUUID()}@sirket.example`,
  });
  const admin = await createUser(db);
  const foreignAdmin = await createUser(db);
  const reader = await createUser(db);
  const outsider = await createUser(db);
  for (const id of [userId, admin, foreignAdmin, reader, outsider])
    await grantRequiredConsents(db, id);
  await addMembership(db, { userId: admin, departmentId: inst.deptA1, role: 'ACADEMIC' });
  await addMembership(db, { userId: foreignAdmin, departmentId: foreign.deptA1, role: 'ACADEMIC' });
  await addMembership(db, {
    userId: reader,
    departmentId: inst.deptA1,
    role: 'STUDENT',
    entryYear: 2025,
  });
  await addMembership(db, {
    userId: outsider,
    departmentId: foreign.deptA1,
    role: 'STUDENT',
    entryYear: 2025,
  });
  await addGrant(db, { userId: admin, scope: 'DEPARTMENT', departmentId: inst.deptA1 });
  await addGrant(db, { userId: foreignAdmin, scope: 'DEPARTMENT', departmentId: foreign.deptA1 });
  const application = await applyForCompany(db, userId, {
    departmentId: inst.deptA1,
    companyName: 'Örnek Firma',
    contactTitle: 'Yetkili',
  });
  await decideCompanyApplication(db, admin, {
    id: application.id,
    decision: 'APPROVE',
    reason: 'Başvuru doğrulandı',
  });
  const account = await db.companyAccount.findUniqueOrThrow({
    where: { id: application.id },
    select: { id: true, companyId: true, departmentId: true },
  });
  const company = { userId, account };
  // Ham yazımda bile firma bağlamı başka bir kişiye veya iletişimli ilana bağlanamaz.
  await expect(
    db.jobPosting.create({
      data: {
        authorId: admin,
        companyAccountId: account.id,
        companyId: account.companyId,
        departmentIdAtWrite: account.departmentId,
        kind: 'JOB',
        applyMethod: 'URL',
      },
    }),
  ).rejects.toThrow();
  await expect(
    db.jobPosting.create({
      data: {
        authorId: userId,
        companyAccountId: account.id,
        companyId: account.companyId,
        departmentIdAtWrite: account.departmentId,
        kind: 'JOB',
        applyMethod: 'CONTACT_REQUEST',
      },
    }),
  ).rejects.toThrow();
  await expect(
    db.contactRequest.create({
      data: {
        requesterId: admin,
        requesterCompanyId: account.id,
        targetId: reader,
        fields: ['EMAIL'],
      },
    }),
  ).rejects.toThrow();
  const now = new Date('2030-06-20T09:00:00Z');
  const input = {
    kind: 'INTERNSHIP' as const,
    title: 'Sentetik staj ilanı',
    location: 'İstanbul',
    isRemote: false,
    description: 'Bu ilan deneme için yeterince uzun bir açıklama içerir.',
    applyUrl: 'https://example.com/basvuru',
    deadlineOn: '2030-07-01',
  };
  const posting = await db.$transaction((tx) => createCompanyPosting(tx, company, input, now));
  expect(
    await code(
      reviewJobPosting({ db, now: () => now }, foreignAdmin, {
        postingId: posting.postingId,
        decision: 'PUBLISH',
      }),
    ),
  ).toBe('RESOURCE_NOT_FOUND');
  await reviewJobPosting({ db, now: () => now }, admin, {
    postingId: posting.postingId,
    decision: 'PUBLISH',
  });
  const notice = await db.notificationIntent.findFirstOrThrow({
    where: { userId, key: `generic:jobPostingPublished:${posting.postingId}:${userId}` },
  });
  expect(notice.payload).toMatchObject({ path: '/firma/ilanlarim' });
  const result = await searchJobPostings({ db, now: () => now }, reader, { section: 'EXTERNAL' });
  const card = result.items.find((item) => item.id === posting.postingId);
  expect(card).toMatchObject({ authorKind: 'COMPANY', applyMethod: 'URL' });
  expect(JSON.stringify(card)).not.toContain(userId);
  expect(JSON.stringify(card)).not.toContain('Gizli Yetkili');
  expect(
    (await searchJobPostings({ db, now: () => now }, outsider, { section: 'EXTERNAL' })).items.map(
      (item) => item.id,
    ),
  ).not.toContain(posting.postingId);
  expect(await db.pointEntry.count({ where: { userId, action: 'JOB_POSTING_PUBLISHED' } })).toBe(0);
  expect(await awardForJobPosting({ db, now: () => now }, posting.postingId)).toBeNull();
  await db.user.update({ where: { id: userId }, data: { banned: true } });
  expect(
    (await searchJobPostings({ db, now: () => now }, reader, { section: 'EXTERNAL' })).items.map(
      (item) => item.id,
    ),
  ).not.toContain(posting.postingId);
});
