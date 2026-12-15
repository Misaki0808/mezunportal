import { afterAll, expect, it } from 'vitest';

import { createTestPrisma } from '@/test/db';
import {
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
} from '@/test/fixtures';

import { previewContactTarget, sendContactRequest } from './contactRequest';
import { blockUser, unblockUser } from './messaging';

const db = createTestPrisma();
afterAll(() => db.$disconnect());

async function people() {
  const school = await createInstitution(db);
  const requester = await createUser(db);
  const target = await createUser(db);
  for (const userId of [requester, target]) {
    await addMembership(db, { userId, departmentId: school.deptA1, role: 'ACADEMIC' });
    await grantRequiredConsents(db, userId);
  }
  return {
    requester,
    target,
    send: (client = db) =>
      sendContactRequest(client, requester, { targetUserId: target, fields: ['EMAIL'] }),
  };
}

async function expectNoContact(requesterId: string, targetId: string) {
  expect(await db.contactRequest.count({ where: { requesterId, targetId } })).toBe(0);
  expect(await db.inAppNotification.count({ where: { userId: targetId } })).toBe(0);
  expect(await db.notificationIntent.count({ where: { userId: targetId } })).toBe(0);
}

it('profil isteğinde iki yöndeki engel genel sonuç verir; kaldırılınca talep ve bildirim oluşur', async () => {
  const { requester, target, send } = await people();
  const missing = await previewContactTarget(db, requester, { targetUserId: 'not-found' });
  for (const [blocker, blocked] of [
    [target, requester],
    [requester, target],
  ] as const) {
    await blockUser(db, blocker, { userId: blocked });
    expect(await previewContactTarget(db, requester, { targetUserId: target })).toEqual(missing);
    await expect(send()).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
    await expectNoContact(requester, target);
    await unblockUser(db, blocker, { userId: blocked });
  }
  const result = await send();
  expect(result.status).toBe('PENDING');
  expect(
    await db.inAppNotification.count({ where: { userId: target, refId: result.requestId } }),
  ).toBe(1);
});

it('engel işlemi beklerken istek katılımcı kilidinde bekler ve commit edilen engeli görür', async () => {
  const { requester, target, send } = await people();
  const inserted = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const blockingDb = db.$extends({
    query: {
      messageBlock: {
        async createMany({ args, query }) {
          const result = await query(args);
          inserted.resolve();
          await release.promise;
          return result;
        },
      },
    },
  }) as unknown as typeof db;

  const block = blockUser(blockingDb, target, { userId: requester });
  let attempt: Promise<unknown> | undefined;
  try {
    await Promise.race([inserted.promise, block]);
    attempt = send().catch((error: unknown) => error);
    await expect
      .poll(async () => {
        const [row] = await db.$queryRaw<{ waiting: boolean }[]>`
        SELECT EXISTS (
          SELECT 1 FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'
            AND query LIKE 'SELECT "id" FROM "User" WHERE "id" IN%FOR SHARE'
        ) AS "waiting"`;
        return row?.waiting;
      })
      .toBe(true);
  } finally {
    release.resolve();
    await block;
    await attempt;
  }
  expect(await attempt).toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
  await expectNoContact(requester, target);
});
