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
import * as m from './messaging';
import { listMessageReports, resolveMessageReport } from './message-moderation';
import { deleteAccount, ERASED_PERSONAL_TEXT } from './accountDeletion';

const db = createTestPrisma();
afterAll(() => db.$disconnect());
const before = new Date('2030-06-17T20:59:59.999Z'),
  midnight = new Date('2030-06-17T21:00:00Z');
const code = async (p: Promise<unknown>) => {
  const e = await p.catch((e: unknown) => e);
  return isCodedError(e) ? e.code : null;
};
async function setup() {
  const inst = await createInstitution(db);
  const member = async () => {
    const id = await createUser(db);
    await addMembership(db, {
      userId: id,
      departmentId: inst.deptA1,
      role: 'STUDENT',
      entryYear: 2024,
    });
    await grantRequiredConsents(db, id);
    return id;
  };
  return { inst, member, a: await member(), b: await member() };
}
async function chat(a: string, b: string) {
  const { conversationId } = await m.startConversation(
    db,
    a,
    { targetUserId: b, body: 'İlk mesaj' },
    before,
  );
  await m.respondMessageRequest(db, b, { conversationId, decision: 'ACCEPT' }, before);
  return conversationId;
}
it('10 istek İstanbul00:00’da yenilenir; ilk gönderimden24saat ve UTC günü kullanılmaz', async () => {
  const { a, member } = await setup();
  for (let i = 0; i < 10; i++)
    await m.startConversation(db, a, { targetUserId: await member(), body: 'Gece isteği' }, before);
  const target = await member();
  expect(
    await code(m.startConversation(db, a, { targetUserId: target, body: 'On birinci' }, before)),
  ).toBe('MESSAGE_REQUEST_LIMIT');
  await m.startConversation(db, a, { targetUserId: target, body: 'Yeni İstanbul günü' }, midnight);
  for (let i = 0; i < 9; i++)
    await m.startConversation(
      db,
      a,
      { targetUserId: await member(), body: 'Yeni gün isteği' },
      midnight,
    );
  expect(
    await code(
      m.startConversation(
        db,
        a,
        { targetUserId: await member(), body: 'UTC gece yarısı' },
        new Date('2030-06-18T00:00:00Z'),
      ),
    ),
  ).toBe('MESSAGE_REQUEST_LIMIT');
});
it('300.mesaj kabul,301.red; İstanbul00:00 yeni hak, UTC00:00 aynı gün', async () => {
  const { a, b } = await setup(),
    id = await chat(a, b);
  await db.rateLimit.update({
    where: { key: `app:message-send:${a}` },
    data: { count: 299, lastRequest: BigInt(before.getTime()) },
  });
  await m.sendMessage(db, a, { conversationId: id, body: 'Üç yüzüncü' }, before);
  expect(await code(m.sendMessage(db, a, { conversationId: id, body: 'Fazla' }, before))).toBe(
    'MESSAGE_DAILY_LIMIT',
  );
  await m.sendMessage(db, a, { conversationId: id, body: 'Yeni günün ilki' }, midnight);
  await db.rateLimit.update({ where: { key: `app:message-send:${a}` }, data: { count: 300 } });
  expect(
    await code(
      m.sendMessage(
        db,
        a,
        { conversationId: id, body: 'UTC gece yarısı' },
        new Date('2030-06-18T00:00:00Z'),
      ),
    ),
  ).toBe('MESSAGE_DAILY_LIMIT');
  await m.sendMessage(
    db,
    a,
    { conversationId: id, body: 'Sonraki İstanbul günü' },
    new Date('2030-06-18T21:00:00Z'),
  );
});
it('10 şikâyet sınırı İstanbul00:00’da yenilenir', async () => {
  const { a, b } = await setup(),
    id = await chat(a, b),
    ids: string[] = [];
  for (let i = 0; i < 11; i++)
    ids.push(
      (await m.sendMessage(db, b, { conversationId: id, body: `İncelenecek ${i}` }, before)).message
        .id,
    );
  for (const messageId of ids.slice(0, 10))
    await m.reportMessage(db, a, { messageId, reason: 'İnceleme talebi' }, before);
  expect(
    await code(m.reportMessage(db, a, { messageId: ids[10]!, reason: 'Sınır aşılıyor' }, before)),
  ).toBe('RATE_LIMITED');
  await m.reportMessage(db, a, { messageId: ids[10]!, reason: 'Yeni gün şikâyeti' }, midnight);
});
it.each(['REMOVE', 'DISMISS'] as const)(
  'açık şikâyet kopyası kalır, %s kararında silinir; önceden silinmiş mesaj şikâyet edilemez',
  async (decision) => {
    const { inst, a, b, member } = await setup(),
      id = await chat(a, b);
    const message = (
      await m.sendMessage(
        db,
        b,
        { conversationId: id, body: 'Yalnız açık şikâyet süresince saklanan kanıt' },
        before,
      )
    ).message;
    await m.reportMessage(db, a, { messageId: message.id, reason: 'İçerik incelemesi' }, before);
    await m.deleteMessage(db, b, { messageId: message.id }, before);
    expect((await db.message.findUniqueOrThrow({ where: { id: message.id } })).body).toBeNull();
    const report = await db.messageReport.findFirstOrThrow({ where: { messageId: message.id } });
    expect(report.snapshot).toBe(message.body);
    expect(report.status).toBe('OPEN');
    const deleted = (
      await m.sendMessage(db, b, { conversationId: id, body: 'Önceden silinen mesaj' }, before)
    ).message;
    await m.deleteMessage(db, b, { messageId: deleted.id }, before);
    expect(
      await code(
        m.reportMessage(db, a, { messageId: deleted.id, reason: 'Silindikten sonra' }, before),
      ),
    ).toBe('RESOURCE_NOT_FOUND');
    const admin = await member();
    await addGrant(db, { userId: admin, scope: 'DEPARTMENT', departmentId: inst.deptA1 });
    await resolveMessageReport({ db, now: () => before }, admin, {
      reportId: report.id,
      decision,
      reason: 'İnceleme tamamlandı',
    });
    expect((await db.messageReport.findUniqueOrThrow({ where: { id: report.id } })).snapshot).toBe(
      ERASED_PERSONAL_TEXT,
    );
    expect(
      (await listMessageReports({ db, now: () => before }, admin, {})).items.some(
        (r) => r.id === report.id,
      ),
    ).toBe(false);
  },
);
it('mesaj isteği bildirimi kapatılabilir; yeni mesaj için bildirim/e-posta oluşmaz', async () => {
  const { a, b } = await setup();
  await db.notificationPreference.create({
    data: { userId: b, type: 'MESSAGE_REQUEST', enabled: false },
  });
  const { conversationId } = await m.startConversation(
    db,
    a,
    { targetUserId: b, body: 'Sessiz istek' },
    before,
  );
  expect(await db.inAppNotification.count({ where: { userId: b, refId: conversationId } })).toBe(0);
  await m.respondMessageRequest(db, b, { conversationId, decision: 'ACCEPT' }, before);
  await m.sendMessage(db, a, { conversationId, body: 'Normal mesaj' }, before);
  expect(await db.inAppNotification.count({ where: { userId: b, refId: conversationId } })).toBe(0);
  expect(await db.notificationIntent.count({ where: { userId: b } })).toBe(0);
});
it('100 yeni mesajdan eski silme de after yanıtıyla önceden yüklenmiş istemciden temizlenir', async () => {
  const { a, b } = await setup(),
    id = await chat(a, b);
  const first = await db.message.findFirstOrThrow({ where: { conversationId: id } });
  await db.message.createMany({
    data: Array.from({ length: 120 }, (_, i) => ({
      conversationId: id,
      senderId: b,
      position: i + 2,
      body: `Sonraki mesaj ${i}`,
      createdAt: before,
    })),
  });
  await db.conversation.update({ where: { id }, data: { messageCount: 121 } });
  await m.deleteMessage(db, a, { messageId: first.id }, before);
  const tail = await m.getConversation(db, b, { conversationId: id, after: 121 }, before);
  expect(tail.messages).toEqual([]);
  expect(tail.deletedPositions).toContain(1);
});
it('sona ermiş üyelik eski bölüm yöneticisine mesaj kopyası açmaz', async () => {
  const { inst, a, b, member } = await setup(),
    id = await chat(a, b);
  const message = (
    await m.sendMessage(
      db,
      b,
      { conversationId: id, body: 'Yeni bölüm kapsamındaki mesaj' },
      before,
    )
  ).message;
  await m.reportMessage(db, a, { messageId: message.id, reason: 'İnceleme talebi' }, before);
  await db.membership.updateMany({ where: { userId: b }, data: { endedAt: before } });
  await addMembership(db, {
    userId: b,
    departmentId: inst.deptA2,
    role: 'STUDENT',
    entryYear: 2024,
  });
  const oldAdmin = await member(),
    currentAdmin = await member();
  await addGrant(db, { userId: oldAdmin, scope: 'DEPARTMENT', departmentId: inst.deptA1 });
  await addGrant(db, { userId: currentAdmin, scope: 'DEPARTMENT', departmentId: inst.deptA2 });
  const old = await listMessageReports({ db, now: () => before }, oldAdmin, {});
  expect(old.items.some((r) => r.senderId === b)).toBe(false);
  const report = (await listMessageReports({ db, now: () => before }, currentAdmin, {})).items.find(
    (r) => r.senderId === b,
  )!;
  expect(report.snapshot).toBe(message.body);
  expect(
    await code(
      resolveMessageReport({ db, now: () => before }, oldAdmin, {
        reportId: report.id,
        decision: 'REMOVE',
        reason: 'Kapsam dışı',
      }),
    ),
  ).toBe('RESOURCE_NOT_FOUND');
});
it('gönderenin üyeliği kapandıysa işlem içinde tekrar denetlenir', async () => {
  const { a, b } = await setup(),
    id = await chat(a, b);
  await db.membership.updateMany({ where: { userId: a }, data: { endedAt: before } });
  expect(
    await code(
      m.sendMessage(db, a, { conversationId: id, body: 'Yetkisini kaybetmiş gönderici' }, before),
    ),
  ).toBe('AUTH_NOT_VERIFIED');
});
it('hesap silme ile şikâyet yarışında eski mesaj kopyası yeniden saklanamaz', async () => {
  const { a, b } = await setup(),
    id = await chat(a, b);
  const text = 'Silinen hesaba ait sentetik kanıt';
  const message = (await m.sendMessage(db, b, { conversationId: id, body: text }, before)).message;
  const user = await db.user.findUniqueOrThrow({ where: { id: b }, select: { email: true } });
  const results = await Promise.allSettled([
    deleteAccount(
      db,
      b,
      { publishedContent: 'DELETE', confirmEmail: user.email },
      { removeStoredFiles: null },
      before,
    ),
    m.reportMessage(db, a, { messageId: message.id, reason: 'Eşzamanlı şikâyet' }, before),
  ]);
  expect(results[0]!.status).toBe('fulfilled');
  expect((await db.message.findUniqueOrThrow({ where: { id: message.id } })).body).toBeNull();
  expect(await db.messageReport.count({ where: { senderId: b, snapshot: text } })).toBe(0);
});
