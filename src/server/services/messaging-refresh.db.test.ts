import { afterAll, expect, it } from 'vitest';
import { createTestPrisma } from '@/test/db';
import {
  addGrant,
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
} from '@/test/fixtures';
import {
  deleteMessage,
  getConversation,
  reportMessage,
  respondMessageRequest,
  sendMessage,
  startConversation,
} from './messaging';
import { resolveMessageReport } from './message-moderation';
import { deleteAccount } from './accountDeletion';

const db = createTestPrisma();
afterAll(() => db.$disconnect());
const NOW = new Date('2030-06-20T09:00:00Z');
async function world() {
  const institution = await createInstitution(db);
  const make = async () => {
    const id = await createUser(db);
    await addMembership(db, { userId: id, departmentId: institution.deptA1, role: 'ACADEMIC' });
    await grantRequiredConsents(db, id);
    return id;
  };
  const a = await make(),
    b = await make(),
    outsider = await make();
  const { conversationId } = await startConversation(
    db,
    a,
    { targetUserId: b, body: 'Önceden yüklenmiş ilk mesaj' },
    NOW,
  );
  return { a, b, outsider, conversationId };
}

it('250 eski silme sınırlı imleçle bir kez gelir; aynı saatteki sayfalar ve geç biten eski silme kaybolmaz', async () => {
  const w = await world();
  const first = await db.message.findFirstOrThrow({ where: { conversationId: w.conversationId } });
  await db.message.createMany({
    data: Array.from({ length: 250 }, (_, i) => ({
      conversationId: w.conversationId,
      senderId: w.a,
      position: i + 2,
      body: null,
      deletedAt: NOW,
    })),
  });
  await db.conversation.update({ where: { id: w.conversationId }, data: { messageCount: 251 } });
  const read = (
    deletedAfter?: NonNullable<Awaited<ReturnType<typeof getConversation>>['deletionCursor']>,
  ) =>
    getConversation(db, w.a, { conversationId: w.conversationId, after: 251, deletedAfter }, NOW);
  const p1 = await read();
  expect(p1.deletedPositions).toEqual(Array.from({ length: 100 }, (_, i) => i + 2));
  const p2 = await read(p1.deletionCursor!);
  expect(p2.deletedPositions).toEqual(Array.from({ length: 100 }, (_, i) => i + 102));
  const p3 = await read(p2.deletionCursor!);
  expect(p3.deletedPositions).toEqual(Array.from({ length: 50 }, (_, i) => i + 202));
  const none = await read(p3.deletionCursor!);
  expect(none.deletedPositions).toEqual([]);
  expect(none.deletionCursor).toEqual(p3.deletionCursor);
  const initial = await getConversation(db, w.a, { conversationId: w.conversationId }, NOW);
  expect(initial.deletedPositions).toEqual([]);
  expect(initial.deletionCursor).toEqual(p3.deletionCursor);
  // İstek daha önce başlamış olsa bile silme commit sırası imlecin gerisinde kalmaz.
  await deleteMessage(db, w.a, { messageId: first.id }, new Date(NOW.getTime() - 60_000));
  const late = await read(initial.deletionCursor!);
  expect(late.deletedPositions).toEqual([1]);
  expect(late.deletionCursor!.at > initial.deletionCursor!.at).toBe(true);
  expect((await read(late.deletionCursor!)).deletedPositions).toEqual([]);
  await expect(
    getConversation(
      db,
      w.outsider,
      {
        conversationId: w.conversationId,
        after: 251,
        deletedAfter: late.deletionCursor!,
      },
      NOW,
    ),
  ).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
});

it('kullanıcı silmesi, moderasyon ve hesap silme aynı saatle de ileri silme imleci üretir', async () => {
  const w = await world();
  await addGrant(db, { userId: w.outsider, scope: 'SYSTEM' });
  await respondMessageRequest(
    db,
    w.b,
    { conversationId: w.conversationId, decision: 'ACCEPT' },
    NOW,
  );
  const first = await db.message.findFirstOrThrow({ where: { conversationId: w.conversationId } });
  const second = await sendMessage(
    db,
    w.a,
    { conversationId: w.conversationId, body: 'Şikâyet edilen' },
    NOW,
  );
  await sendMessage(db, w.a, { conversationId: w.conversationId, body: 'Hesapla silinecek' }, NOW);
  await deleteMessage(db, w.a, { messageId: first.id }, NOW);
  const one = await getConversation(db, w.b, { conversationId: w.conversationId, after: 3 }, NOW);
  expect(one.deletedPositions).toEqual([1]);
  await reportMessage(db, w.b, { messageId: second.message.id, reason: 'İnceleme talebi' }, NOW);
  const report = await db.messageReport.findFirstOrThrow({
    where: { messageId: second.message.id },
  });
  await resolveMessageReport({ db, now: () => NOW }, w.outsider, {
    reportId: report.id,
    decision: 'REMOVE',
    reason: 'İçerik kaldırıldı',
  });
  const two = await getConversation(
    db,
    w.b,
    { conversationId: w.conversationId, after: 3, deletedAfter: one.deletionCursor! },
    NOW,
  );
  expect(two.deletedPositions).toEqual([2]);
  const user = await db.user.findUniqueOrThrow({ where: { id: w.a } });
  await deleteAccount(
    db,
    w.a,
    { publishedContent: 'DELETE', confirmEmail: user.email },
    { removeStoredFiles: null },
    NOW,
  );
  const three = await getConversation(
    db,
    w.b,
    { conversationId: w.conversationId, after: 3, deletedAfter: two.deletionCursor! },
    NOW,
  );
  expect(three.deletedPositions).toEqual([3]);
  expect(three.deletionCursor!.at > two.deletionCursor!.at).toBe(true);
});

it('ilk imleç ve mesaj okuması arasındaki silme ilk yanıtta veya sonraki deltada temizlenir', async () => {
  const w = await world();
  const first = await db.message.findFirstOrThrow({ where: { conversationId: w.conversationId } });
  let deleted = false;
  const intercepted = db.$extends({
    query: {
      message: {
        async findFirst({ args, query }) {
          const value = await query(args);
          if (!deleted) {
            deleted = true;
            await deleteMessage(db, w.a, { messageId: first.id }, NOW);
          }
          return value;
        },
      },
    },
  }) as unknown as typeof db;
  const initial = await getConversation(
    intercepted,
    w.a,
    { conversationId: w.conversationId },
    NOW,
  );
  expect(initial.messages[0]).toMatchObject({ body: null, deleted: true });
  const next = await getConversation(
    db,
    w.a,
    {
      conversationId: w.conversationId,
      after: initial.lastPosition,
      ...(initial.deletionCursor ? { deletedAfter: initial.deletionCursor } : {}),
    },
    NOW,
  );
  expect(next.deletedPositions).toEqual([1]);
});

it('aynı gönderim anahtarı eşzamanlı tekrar denendiğinde tek mesaj ve tek konum yaratır', async () => {
  const w = await world();
  await respondMessageRequest(
    db,
    w.b,
    { conversationId: w.conversationId, decision: 'ACCEPT' },
    NOW,
  );
  const input = {
    conversationId: w.conversationId,
    body: 'Tek gönderim',
    clientMessageId: 'a'.repeat(32),
  };
  const [first, retry] = await Promise.all([
    sendMessage(db, w.a, input, NOW),
    sendMessage(db, w.a, input, NOW),
  ]);
  expect(first).toEqual(retry);
  expect(first.message.position).toBe(2);
  const otherSender = await sendMessage(db, w.b, input, NOW);
  expect(otherSender.message.id).not.toBe(first.message.id);
  expect(otherSender.message.position).toBe(3);
  expect(await db.message.count({ where: { conversationId: w.conversationId } })).toBe(3);
  await deleteMessage(db, w.a, { messageId: first.message.id }, NOW);
  expect((await sendMessage(db, w.a, input, NOW)).message).toMatchObject({
    body: null,
    deleted: true,
  });
  expect(await db.message.count({ where: { conversationId: w.conversationId } })).toBe(3);
});
