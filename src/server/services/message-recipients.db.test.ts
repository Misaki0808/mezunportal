import { afterAll, expect, it } from 'vitest';

import { createTestPrisma } from '@/test/db';
import {
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
} from '@/test/fixtures';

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
    } = {},
  ) => {
    const userId = await createUser(db, { name: `Işıl ${label}`, banned: options.banned });
    await addMembership(db, {
      userId,
      departmentId: options.departmentId ?? school.deptA1,
      role: 'ACADEMIC',
      status: options.status,
      endedAt: options.endedAt,
    });
    await grantRequiredConsents(db, userId);
    if (options.closed)
      await db.user.update({ where: { id: userId }, data: { messageRequestsOpen: false } });
    return userId;
  };
  const viewer = await make('Arayan');
  const visible = await make('Açık', { departmentId: school.deptB1 });
  const existing = await make('Sohbet');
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
    { userId: existing, name: 'Işıl Sohbet', conversationId },
  ]);
  expect(await searchMessageRecipients(db, actor, '%%', now)).toEqual([]);
});
