import { randomUUID } from 'node:crypto';
import { CURRENT_CONSENT_VERSIONS } from '@/contracts/privacy';
import { afterAll, expect, it } from 'vitest';

import { createTestPrisma } from '@/test/db';
import {
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
} from '@/test/fixtures';

import { RATE_LIMITS, consumeRateLimitBy } from './rateLimit';
import { loadActor } from '../permissions/actor';
import { searchMessageRecipients } from './message-recipients';
import { respondMessageRequest, startConversation } from './messaging';

const db = createTestPrisma();
afterAll(() => db.$disconnect());
const now = new Date('2030-06-20T09:00:00Z');

it('ad araması yalnız ortak üniversitede, etkin, doğrulanmış ve yazılabilir kişileri döndürür', async () => {
  const school = await createInstitution(db);
  const another = await createInstitution(db);
  const make = async (
    label: string,
    options: {
      departmentId?: string;
      status?: 'PENDING' | 'VERIFIED';
      endedAt?: Date;
      banned?: boolean;
      closed?: boolean;
      hidden?: boolean;
      deleted?: boolean;
      mentor?: boolean;
    } = {},
  ) => {
    const userId = await createUser(db, {
      name: `Işıl ${label}`,
      banned: options.banned,
      deletedAt: options.deleted ? now : null,
    });
    await addMembership(db, {
      userId,
      departmentId: options.departmentId ?? school.deptA1,
      role: options.mentor ? 'ACADEMIC' : 'ALUMNI',
      status: options.status,
      endedAt: options.endedAt,
    });
    await grantRequiredConsents(db, userId);
    if (options.mentor) {
      await db.mentorProfile.create({
        data: {
          userId,
          isActive: true,
          monthlyCapacity: 4,
          sessionMinutes: 20,
          meetingModes: ['ONLINE'],
        },
      });
    } else if (!options.hidden) {
      await db.profile.create({ data: { userId, alumniDirectoryVisible: true } });
    }
    if (options.closed)
      await db.user.update({ where: { id: userId }, data: { messageRequestsOpen: false } });
    return userId;
  };
  const viewer = await make('Arayan');
  const visible = await make('Açık', { departmentId: school.deptB1 });
  const existing = await make('Sohbet', { hidden: true });
  const mentor = await make('Mentor', { mentor: true });
  const appointment = await make('Randevu', { hidden: true, closed: true });
  await db.appointment.create({
    data: {
      mentorId: appointment,
      menteeId: viewer,
      mode: 'ONLINE',
      status: 'CONFIRMED',
      startsAt: new Date(now.getTime() + 3600_000),
      endsAt: new Date(now.getTime() + 4800_000),
      expiresAt: new Date(now.getTime() + 1800_000),
      decidedAt: now,
    },
  });
  await make('Gizli', { hidden: true });
  await make('Silinmiş', { deleted: true });
  await make('Yabancı', { departmentId: another.deptA1 });
  await make('Bekleyen', { status: 'PENDING' });
  await make('Ayrılmış', { endedAt: now });
  await make('Askıda', { banned: true });
  await make('Kapalı', { closed: true });
  const blocked = await make('Engellenen');
  const blocker = await make('Engelleyen');
  await db.messageBlock.createMany({
    data: [
      { blockerId: viewer, blockedId: blocked },
      { blockerId: blocker, blockedId: viewer },
    ],
  });
  const { conversationId } = await startConversation(
    db,
    viewer,
    { targetUserId: existing, body: 'Merhaba' },
    now,
  );
  await respondMessageRequest(db, existing, { conversationId, decision: 'ACCEPT' }, now);
  await db.user.update({ where: { id: existing }, data: { messageRequestsOpen: false } });

  const actor = (await loadActor(db, viewer, now))!;
  expect(await searchMessageRecipients(db, actor, 'isil', now)).toEqual([
    { userId: visible, name: 'Işıl Açık', conversationId: null },
    { userId: mentor, name: 'Işıl Mentor', conversationId: null },
    { userId: appointment, name: 'Işıl Randevu', conversationId: null },
    { userId: existing, name: 'Işıl Sohbet', conversationId },
  ]);
  expect(await searchMessageRecipients(db, actor, '%%', now)).toEqual([]);
  await db.profile.update({ where: { userId: visible }, data: { alumniDirectoryVisible: false } });
  expect(await searchMessageRecipients(db, actor, 'Açık', now)).toEqual([]);
  const rule = RATE_LIMITS.messageRecipientSearch;
  await consumeRateLimitBy(db, rule, viewer, rule.limit - 3, now);
  await expect(searchMessageRecipients(db, actor, 'isil', now)).rejects.toMatchObject({
    code: 'RATE_LIMITED',
  });
  const minuteLater = new Date(now.getTime() + rule.windowMs + 1);
  expect(await searchMessageRecipients(db, actor, 'isik', minuteLater)).toEqual([]);
});

it('anonim aday adı aramayla açılamaz; onay, güncel rıza ve aday görme yetkisi bir arada gerekir', async () => {
  const school = await createInstitution(db);
  const viewer = await createUser(db, { name: 'Arayan Mezun' });
  const student = await createUser(db, { name: 'Aday Öğrenci' });
  await addMembership(db, { userId: viewer, departmentId: school.deptA1, role: 'ALUMNI' });
  await addMembership(db, { userId: student, departmentId: school.deptA1, role: 'STUDENT' });
  await grantRequiredConsents(db, viewer);
  await db.profile.create({
    data: { userId: student, seekingInternship: true, seekerRef: randomUUID() },
  });
  const version = CURRENT_CONSENT_VERSIONS.JOB_SEEKER_VISIBILITY;
  await db.consent.create({
    data: {
      userId: student,
      documentType: 'JOB_SEEKER_VISIBILITY',
      version,
      granted: true,
      createdAt: now,
    },
  });
  const actor = (await loadActor(db, viewer, now))!;
  const search = () => searchMessageRecipients(db, actor, 'Aday Öğrenci', now);
  expect(await search()).toEqual([]);
  await db.profile.create({ data: { userId: viewer, hiringDeclaredAt: now } });
  const request = await db.contactRequest.create({
    data: {
      requesterId: viewer,
      targetId: student,
      fields: ['EMAIL'],
      source: 'SEEKER_PROFILE',
      sourceTitle: 'Staj adayı',
      sourceOrganization: 'Bölüm',
    },
  });
  expect(await search()).toEqual([]);
  await db.contactRequest.update({
    where: { id: request.id },
    data: { status: 'APPROVED', decidedAt: now },
  });
  expect(await search()).toEqual([{ userId: student, name: 'Aday Öğrenci', conversationId: null }]);
  await db.consent.create({
    data: {
      userId: student,
      documentType: 'JOB_SEEKER_VISIBILITY',
      version,
      granted: false,
      createdAt: now,
    },
  });
  expect(await search()).toEqual([]);
});
