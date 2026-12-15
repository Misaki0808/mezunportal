import { afterAll, expect, it } from 'vitest';
import { CURRENT_CONSENT_VERSIONS } from '@/contracts/privacy';
import { isCodedError } from '@/lib/errors';
import { createTestPrisma } from '@/test/db';
import {
  addGrant,
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
} from '@/test/fixtures';
import { applyForCompany, decideCompanyApplication } from './company-account';
import { setSeekerSettings } from './job-seekers';
import { recordConsents } from './privacy';
import { searchCompanySeekers } from './company-seekers';
import { previewCompanyContact, sendCompanyContact } from './company-contact';
import { listContactRequests } from './contactRequest';
import { buildDataExport } from './dataExport';
import { consumeRateLimitBy, RATE_LIMITS } from './rateLimit';

const db = createTestPrisma();
afterAll(() => db.$disconnect());
const code = async (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => (isCodedError(error) ? error.code : `HATA:${String(error)}`),
  );

it('firma yalnız ayrı rızalı adayları görür; talepte şirket görünür, geri alma erişimi ve bekleyen talebi kapatır', async () => {
  const institution = await createInstitution(db);
  const foreign = await createInstitution(db);
  const userId = await createUser(db, {
    name: 'Gizli Firma Yetkilisi',
    email: `${crypto.randomUUID()}@sirket.example`,
  });
  const admin = await createUser(db);
  await grantRequiredConsents(db, userId);
  await grantRequiredConsents(db, admin);
  await addMembership(db, { userId: admin, departmentId: institution.deptA1, role: 'ACADEMIC' });
  await addGrant(db, { userId: admin, scope: 'DEPARTMENT', departmentId: institution.deptA1 });
  const companyName = `Firma ${crypto.randomUUID()}`;
  const application = await applyForCompany(db, userId, {
    departmentId: institution.deptA1,
    companyName,
    contactTitle: 'Yetkili',
  });
  await decideCompanyApplication(db, admin, {
    id: application.id,
    decision: 'APPROVE',
    reason: 'Başvuru doğrulandı',
  });
  const company = { userId, account: { id: application.id, departmentId: institution.deptA1 } };
  const makeStudent = async (departmentId: string, companyConsent: boolean) => {
    const id = await createUser(db, { name: `Aday ${crypto.randomUUID()}` });
    await addMembership(db, { userId: id, departmentId, role: 'STUDENT', entryYear: 2025 });
    await grantRequiredConsents(db, id);
    await recordConsents(db, id, [
      {
        documentType: 'JOB_SEEKER_VISIBILITY',
        version: CURRENT_CONSENT_VERSIONS.JOB_SEEKER_VISIBILITY,
        granted: true,
      },
      ...(companyConsent
        ? [
            {
              documentType: 'JOB_SEEKER_COMPANY_VISIBILITY' as const,
              version: CURRENT_CONSENT_VERSIONS.JOB_SEEKER_COMPANY_VISIBILITY,
              granted: true,
            },
          ]
        : []),
    ]);
    await setSeekerSettings({ db }, id, { seekingInternship: true });
    const profile = await db.profile.findUniqueOrThrow({
      where: { userId: id },
      select: { seekerRef: true },
    });
    const user = await db.user.findUniqueOrThrow({
      where: { id },
      select: { name: true, email: true },
    });
    return { id, ref: profile.seekerRef!, ...user };
  };
  const allowed = await makeStudent(institution.deptA1, true);
  const noCompanyConsent = await makeStudent(institution.deptA1, false);
  const outside = await makeStudent(foreign.deptA1, true);
  const tied = await makeStudent(institution.deptA1, true);
  const tiedGrant = await db.consent.findFirstOrThrow({
    where: { userId: tied.id, documentType: 'JOB_SEEKER_COMPANY_VISIBILITY' },
    select: { createdAt: true, version: true },
  });
  await db.consent.create({
    data: {
      id: '00000000-0000-7000-8000-000000000633',
      userId: tied.id,
      documentType: 'JOB_SEEKER_COMPANY_VISIBILITY',
      ...tiedGrant,
      granted: false,
    },
  });
  const page = await db.$transaction((tx) =>
    searchCompanySeekers(tx, userId, institution.deptA1, {}),
  );
  expect(page.items.map((row) => row.ref)).toContain(allowed.ref);
  expect(page.items.map((row) => row.ref)).not.toContain(noCompanyConsent.ref);
  expect(page.items.map((row) => row.ref)).not.toContain(outside.ref);
  expect(page.items.map((row) => row.ref)).not.toContain(tied.ref);
  const card = page.items.find((row) => row.ref === allowed.ref)!;
  expect(JSON.stringify(card)).not.toContain(allowed.id);
  expect(JSON.stringify(card)).not.toContain(allowed.name);
  expect(JSON.stringify(card)).not.toContain(allowed.email);
  expect(card.supportSummary).toBeNull();
  const addMentorFeedback = async (day: number) => {
    const mentorId = await createUser(db);
    const startsAt = new Date(Date.UTC(2034, 0, day, 10));
    const appointment = await db.appointment.create({
      data: {
        mentorId,
        menteeId: allowed.id,
        status: 'COMPLETED',
        decidedAt: new Date(startsAt.getTime() - 90_000_000),
        startsAt,
        endsAt: new Date(startsAt.getTime() + 3_600_000),
        expiresAt: new Date(startsAt.getTime() - 86_400_000),
        mode: 'ONLINE',
      },
    });
    await db.sessionFeedback.create({
      data: {
        appointmentId: appointment.id,
        authorId: mentorId,
        happened: true,
        answerOne: 'POSITIVE',
        answerTwo: 'POSITIVE',
        answerThree: 'POSITIVE',
        ratingHalf: 8,
      },
    });
    return mentorId;
  };
  const firstMentor = await addMentorFeedback(1);
  const one = await db.$transaction((tx) =>
    searchCompanySeekers(tx, userId, institution.deptA1, {}),
  );
  expect(one.items.find((row) => row.ref === allowed.ref)?.supportSummary).toBeNull();
  const secondMentor = await addMentorFeedback(2);
  const two = await db.$transaction((tx) =>
    searchCompanySeekers(tx, userId, institution.deptA1, {}),
  );
  const summarized = two.items.find((row) => row.ref === allowed.ref)!;
  expect(summarized).toMatchObject({ completedMeetings: 2, supportSummary: { total: 2 } });
  expect(JSON.stringify(summarized)).not.toContain(firstMentor);
  expect(JSON.stringify(summarized)).not.toContain(secondMentor);
  const target = { kind: 'SEEKER' as const, ref: allowed.ref };
  const block = { blockerId: allowed.id, blockedId: userId };
  await db.messageBlock.create({ data: block });
  const notifications = await db.inAppNotification.count({ where: { userId: allowed.id } });
  const intents = await db.notificationIntent.count({ where: { userId: allowed.id } });
  expect(await db.$transaction((tx) => previewCompanyContact(tx, company, target))).toMatchObject({
    canRequest: false,
  });
  await expect(
    db.$transaction((tx) => sendCompanyContact(tx, company, { target, fields: ['EMAIL'] })),
  ).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
  expect(await db.contactRequest.count({ where: { requesterId: userId } })).toBe(0);
  expect(await db.inAppNotification.count({ where: { userId: allowed.id } })).toBe(notifications);
  expect(await db.notificationIntent.count({ where: { userId: allowed.id } })).toBe(intents);
  await db.messageBlock.delete({ where: { blockerId_blockedId: block } });
  expect(await db.$transaction((tx) => previewCompanyContact(tx, company, target))).toMatchObject({
    canRequest: true,
  });
  const sent = await db.$transaction((tx) =>
    sendCompanyContact(tx, company, { target, fields: ['EMAIL'], message: 'Görüşmek isteriz.' }),
  );
  const incoming = await listContactRequests(db, allowed.id, { box: 'INCOMING', limit: 20 });
  const item = incoming.items.find((row) => row.id === sent.requestId)!;
  expect(item).toMatchObject({ counterpart: null, companyRequester: { name: companyName } });
  expect(JSON.stringify(item)).not.toContain('Gizli Firma Yetkilisi');
  expect(JSON.stringify(item)).not.toContain(userId);
  const exported = await buildDataExport(db, allowed.id);
  expect(exported.contactRequests.received.find((row) => row.id === sent.requestId)).toMatchObject({
    requesterId: null,
    requesterCompanyName: companyName,
  });
  await recordConsents(db, allowed.id, [
    {
      documentType: 'JOB_SEEKER_COMPANY_VISIBILITY',
      version: CURRENT_CONSENT_VERSIONS.JOB_SEEKER_COMPANY_VISIBILITY,
      granted: false,
    },
  ]);
  expect(
    (await db.contactRequest.findUniqueOrThrow({ where: { id: sent.requestId } })).status,
  ).toBe('REJECTED');
  expect(
    (
      await db.$transaction((tx) => searchCompanySeekers(tx, userId, institution.deptA1, {}))
    ).items.map((row) => row.ref),
  ).not.toContain(allowed.ref);
  expect(await db.$transaction((tx) => previewCompanyContact(tx, company, target))).toEqual({
    canRequest: false,
    title: null,
    fields: [],
  });
  expect(
    await code(
      db.$transaction((tx) => sendCompanyContact(tx, company, { target, fields: ['EMAIL'] })),
    ),
  ).toBe('RESOURCE_NOT_FOUND');
  await recordConsents(db, noCompanyConsent.id, [
    {
      documentType: 'JOB_SEEKER_COMPANY_VISIBILITY',
      version: CURRENT_CONSENT_VERSIONS.JOB_SEEKER_COMPANY_VISIBILITY,
      granted: true,
    },
  ]);
  await consumeRateLimitBy(db, RATE_LIMITS.companyContact, userId, 19, new Date());
  expect(
    await code(
      db.$transaction((tx) =>
        sendCompanyContact(tx, company, {
          target: { kind: 'SEEKER', ref: noCompanyConsent.ref },
          fields: ['EMAIL'],
        }),
      ),
    ),
  ).toBe('RATE_LIMITED');
});
