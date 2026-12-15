import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ZodError } from 'zod';

import { MESSAGE_MAX_LENGTH, MESSAGE_REQUEST_MAX_LENGTH } from '@/contracts/messaging';
import { isCodedError } from '@/lib/errors';
import { createTestPrisma } from '@/test/db';
import {
  addGrant,
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
  type Institution,
} from '@/test/fixtures';

import { deleteAccount, ERASED_PERSONAL_TEXT } from './accountDeletion';
import { listMessageReports, resolveMessageReport } from './message-moderation';
import {
  blockUser,
  countUnread,
  deleteMessage,
  getConversation,
  getMessageSettings,
  getMessageTarget,
  listConversations,
  markConversationRead,
  reportMessage,
  respondMessageRequest,
  sendMessage,
  setMessageRequestsOpen,
  startConversation,
  unblockUser,
} from './messaging';

const db = createTestPrisma();
afterAll(() => db.$disconnect());

// 2030-06-17 pazartesi 09:00 İstanbul.
const NOW = new Date('2030-06-17T06:00:00Z');
const DAY = 24 * 3_600_000;

let inst: Institution;
let other: Institution;
beforeAll(async () => {
  inst = await createInstitution(db);
  other = await createInstitution(db);
});

async function expectCode(promise: Promise<unknown>, code: string) {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(isCodedError(error), `kodlu hata bekleniyordu (${code}); gelen: ${String(error)}`).toBe(
    true,
  );
  expect(isCodedError(error) && error.code).toBe(code);
}

async function member(departmentId = inst.deptA1, name?: string) {
  const userId = await createUser(db, name ? { name } : {});
  await addMembership(db, { userId, departmentId, role: 'STUDENT', entryYear: 2028 });
  await grantRequiredConsents(db, userId);
  return userId;
}
/** Servis girdiyi `schema.parse` ile doğrular (ZodError); eylem katmanı bunu VALIDATION_INVALID'e çevirir. */
async function expectInvalid(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  const invalid =
    error instanceof ZodError || (isCodedError(error) && error.code === 'VALIDATION_INVALID');
  expect(invalid, `geçersiz girdi hatası bekleniyordu; gelen: ${String(error)}`).toBe(true);
}
const ask = (from: string, to: string, body = 'Merhaba, kısaca tanışmak isterim.', now = NOW) =>
  startConversation(db, from, { targetUserId: to, body }, now);
/** Kabul edilmiş sohbet: `a` istek atar, `b` kabul eder. */
async function chat(a: string, b: string) {
  const { conversationId } = await ask(a, b);
  await respondMessageRequest(db, b, { conversationId, decision: 'ACCEPT' }, NOW);
  return conversationId;
}
async function confirmedAppointment(mentorId: string, menteeId: string) {
  const startsAt = new Date(NOW.getTime() + 3 * DAY);
  return db.appointment.create({
    data: {
      mentorId,
      menteeId,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 30 * 60_000),
      mode: 'ONLINE',
      status: 'CONFIRMED',
      expiresAt: new Date(NOW.getTime() + DAY),
      decidedAt: NOW,
    },
  });
}
const bodies = async (id: string) =>
  (await db.message.findMany({ where: { conversationId: id }, orderBy: { position: 'asc' } })).map(
    (row) => row.body,
  );

describe('mesaj isteği → kabul → sohbet', () => {
  it('ilk mesaj istek olarak gider; kabul edilmeden ikinci mesaj yazılamaz, kabul edilince yazışılır', async () => {
    const a = await member();
    const b = await member(other.deptA1);
    const started = await ask(a, b);
    expect(started.mode).toBe('REQUEST');
    // Bölüm sınırı yok: farklı üniversiteden bile istek gider.
    await expectCode(
      sendMessage(db, a, { conversationId: started.conversationId, body: 'İkinci' }, NOW),
      'MESSAGE_REQUEST_PENDING',
    );
    await expectCode(ask(a, b, 'Yeniden'), 'MESSAGE_REQUEST_PENDING');
    // Alıcı da kabul etmeden yazamaz: karar vermeden mesaj eklemek kabul sayılır, ama istek ekranında yazma alanı yoktur.
    const asReceiver = await getConversation(
      db,
      b,
      { conversationId: started.conversationId },
      NOW,
    );
    expect(asReceiver.view).toBe('INCOMING_REQUEST');
    expect(asReceiver.canSend).toBe(false);
    const asSender = await getConversation(db, a, { conversationId: started.conversationId }, NOW);
    expect(asSender.view).toBe('OUTGOING_PENDING');
    expect(asSender.canSend).toBe(false);
    expect(asSender.sendBlockedReason).toBe('WAITING_ACCEPT');

    await respondMessageRequest(
      db,
      b,
      { conversationId: started.conversationId, decision: 'ACCEPT' },
      NOW,
    );
    await sendMessage(db, b, { conversationId: started.conversationId, body: 'Merhaba!' }, NOW);
    await sendMessage(db, a, { conversationId: started.conversationId, body: 'Teşekkürler.' }, NOW);
    expect(await bodies(started.conversationId)).toEqual([
      'Merhaba, kısaca tanışmak isterim.',
      'Merhaba!',
      'Teşekkürler.',
    ]);
    expect(
      (await getConversation(db, a, { conversationId: started.conversationId }, NOW)).canSend,
    ).toBe(true);
  });

  it('istek en çok 500 karakter; mesaj en çok 2000; kendine ve boşa yazılamaz', async () => {
    const a = await member();
    const b = await member();
    const c = await member();
    await expectInvalid(ask(a, b, 'x'.repeat(MESSAGE_REQUEST_MAX_LENGTH + 1)));
    await expectCode(ask(a, a), 'MESSAGE_SELF');
    await expectInvalid(ask(a, b, '   '));
    const ok = await ask(a, b, 'x'.repeat(MESSAGE_REQUEST_MAX_LENGTH));
    expect(ok.mode).toBe('REQUEST');
    const id = await chat(a, c);
    await sendMessage(db, a, { conversationId: id, body: 'y'.repeat(MESSAGE_MAX_LENGTH) }, NOW);
    await expectInvalid(
      sendMessage(db, a, { conversationId: id, body: 'y'.repeat(MESSAGE_MAX_LENGTH + 1) }, NOW),
    );
  });

  it('yeni istek alıcıya uygulama içi bildirim yazar (e-posta niyeti yok), gönderene yazmaz', async () => {
    const a = await member();
    const b = await member();
    const { conversationId } = await ask(a, b);
    const rows = await db.inAppNotification.findMany({ where: { refId: conversationId } });
    expect(rows.map((row) => [row.userId, row.kind])).toEqual([[b, 'messageRequest']]);
    expect(
      await db.notificationIntent.count({
        where: { userId: b, key: { contains: conversationId } },
      }),
    ).toBe(0);
  });

  it.each(['ACCEPT', 'DECLINE', 'REPLY', 'START_REPLY'] as const)(
    'istek %s ile yanıtlanınca yalnız ilgili bildirim okundu olur',
    async (decision) => {
      const sender = await member();
      const recipient = await member();
      const another = await member();
      const { conversationId } = await ask(sender, recipient);
      const unrelated = (await ask(another, recipient)).conversationId;
      const readAt = new Date(NOW.getTime() + 1000);
      if (decision === 'REPLY') {
        await sendMessage(db, recipient, { conversationId, body: 'Merhaba' }, readAt);
      } else if (decision === 'START_REPLY') {
        expect(await ask(recipient, sender, 'Merhaba', readAt)).toMatchObject({ conversationId });
      } else {
        await respondMessageRequest(db, recipient, { conversationId, decision }, readAt);
      }
      const notifications = await db.inAppNotification.findMany({
        where: { userId: recipient, refId: { in: [conversationId, unrelated] } },
        select: { refId: true, readAt: true },
      });
      expect(notifications).toEqual(
        expect.arrayContaining([
          { refId: conversationId, readAt },
          { refId: unrelated, readAt: null },
        ]),
      );
    },
  );

  it('reddedilen istek gönderene bildirilmez (beklemede kalır), 30 gün yeni istek atılamaz; süre dolunca yeniden istek gider', async () => {
    const a = await member();
    const b = await member();
    const { conversationId } = await ask(a, b);
    await respondMessageRequest(db, b, { conversationId, decision: 'DECLINE' }, NOW);
    // Gönderen: hâlâ "beklemede"; reddedildiğini göremez.
    const mine = await listConversations(db, a, NOW);
    expect(mine.chats.map((item) => [item.id, item.view])).toContainEqual([
      conversationId,
      'OUTGOING_PENDING',
    ]);
    expect(JSON.stringify(mine)).not.toMatch(/DECLINED|reddedildi/i);
    // Alıcı: sohbet ondan gizlenir ve açılamaz.
    expect((await listConversations(db, b, NOW)).requests).toEqual([]);
    await expectCode(getConversation(db, b, { conversationId }, NOW), 'RESOURCE_NOT_FOUND');
    await expectCode(ask(a, b, 'Tekrar'), 'MESSAGE_RECIPIENT_UNAVAILABLE');
    await expectCode(
      ask(a, b, 'Tekrar', new Date(NOW.getTime() + 29 * DAY)),
      'MESSAGE_RECIPIENT_UNAVAILABLE',
    );
    const again = await ask(a, b, 'Tekrar merhaba', new Date(NOW.getTime() + 30 * DAY));
    expect(again).toEqual({ conversationId, mode: 'REQUEST' });
    expect((await listConversations(db, b, NOW)).requests.map((item) => item.id)).toEqual([
      conversationId,
    ]);
    await expect(
      db.inAppNotification.count({
        where: { userId: b, refId: conversationId, kind: 'messageRequest' },
      }),
    ).resolves.toBe(1);
  });

  it('karşı tarafın bekleyen isteği varken yazmak onu kabul sayar; karar iki kez verilemez', async () => {
    const a = await member();
    const b = await member();
    const { conversationId } = await ask(a, b);
    const reply = await ask(b, a, 'Ben de yazmak istiyordum.');
    expect(reply).toEqual({ conversationId, mode: 'EXISTING' });
    const row = await db.conversation.findUniqueOrThrow({ where: { id: conversationId } });
    expect(row.status).toBe('ACCEPTED');
    await expectCode(
      respondMessageRequest(db, b, { conversationId, decision: 'ACCEPT' }, NOW),
      'MESSAGE_REQUEST_NOT_PENDING',
    );
    // Başlatan kendi isteğine karar veremez: var olmayan istek gibi görünür.
    const c = await member();
    const second = await ask(a, c);
    await expectCode(
      respondMessageRequest(
        db,
        a,
        { conversationId: second.conversationId, decision: 'ACCEPT' },
        NOW,
      ),
      'RESOURCE_NOT_FOUND',
    );
  });

  it('iki kişi aynı anda birbirine yazınca tek konuşma oluşur ve sıra boşluksuz kalır', async () => {
    const a = await member();
    const b = await member();
    const results = await Promise.allSettled([ask(a, b, 'a→b'), ask(b, a, 'b→a')]);
    expect(results.filter((result) => result.status === 'fulfilled').length).toBeGreaterThanOrEqual(
      1,
    );
    const conversations = await db.conversation.findMany({
      where: { members: { some: { userId: a } }, AND: { members: { some: { userId: b } } } },
      include: { messages: { orderBy: { position: 'asc' } } },
    });
    expect(conversations).toHaveLength(1);
    const positions = conversations[0]!.messages.map((row) => row.position);
    expect(positions).toEqual(positions.map((_, index) => index + 1));
    expect(conversations[0]!.messageCount).toBe(positions.length);
  });
});

describe('mesaj isteği kapalı', () => {
  it('kapalıyken yeni istek sunucuda reddedilir, hedef önizlemesi erişilemez döner; var olan sohbet sürer', async () => {
    const a = await member();
    const b = await member();
    const old = await chat(a, b);
    await setMessageRequestsOpen(db, b, { open: false });
    const c = await member();
    await expectCode(ask(c, b), 'MESSAGE_RECIPIENT_UNAVAILABLE');
    expect(await getMessageTarget(db, c, { targetUserId: b }, NOW)).toEqual({
      mode: 'UNAVAILABLE',
      target: null,
      conversationId: null,
    });
    // Var olan sohbette ikisi de yazar.
    await sendMessage(db, a, { conversationId: old, body: 'Hâlâ buradayım' }, NOW);
    await sendMessage(db, b, { conversationId: old, body: 'Ben de' }, NOW);
    expect((await getMessageSettings(db, b)).requestsOpen).toBe(false);
    await setMessageRequestsOpen(db, b, { open: true });
    expect((await ask(c, b)).mode).toBe('REQUEST');
  });

  it('erişilemeyen alıcı (askıda, silinmiş, doğrulanmamış) aynı genel kodla reddedilir', async () => {
    const a = await member();
    const suspended = await createUser(db, { banned: true, banExpires: null });
    await addMembership(db, {
      userId: suspended,
      departmentId: inst.deptA1,
      role: 'STUDENT',
      entryYear: 2028,
    });
    const deleted = await createUser(db, { deletedAt: new Date() });
    await addMembership(db, {
      userId: deleted,
      departmentId: inst.deptA1,
      role: 'STUDENT',
      entryYear: 2028,
    });
    const pending = await createUser(db);
    await addMembership(db, {
      userId: pending,
      departmentId: inst.deptA1,
      role: 'STUDENT',
      status: 'PENDING',
      entryYear: 2028,
    });
    for (const target of [suspended, deleted, pending, randomUUID()])
      await expectCode(ask(a, target), 'MESSAGE_RECIPIENT_UNAVAILABLE');
  });
});

describe('engelleme', () => {
  it('engellenen mesaj ve istek gönderemez (genel kod); sohbet engelleyende gizlenir, engellenene haber verilmez; engel kalkınca düzelir', async () => {
    const a = await member();
    const b = await member();
    const id = await chat(a, b);
    await sendMessage(db, a, { conversationId: id, body: 'selam' }, NOW);
    await blockUser(db, b, { userId: a });
    await blockUser(db, b, { userId: a }); // tekrar engellemek zararsız
    await expectCode(
      sendMessage(db, a, { conversationId: id, body: 'hâlâ?' }, NOW),
      'MESSAGE_RECIPIENT_UNAVAILABLE',
    );
    await expectCode(ask(a, b), 'MESSAGE_RECIPIENT_UNAVAILABLE');
    // Engelleyen kendi tarafında da yazamaz, sohbeti göremez ve rozeti saymaz.
    await expectCode(
      sendMessage(db, b, { conversationId: id, body: 'ben' }, NOW),
      'MESSAGE_RECIPIENT_UNAVAILABLE',
    );
    await expectCode(getConversation(db, b, { conversationId: id }, NOW), 'RESOURCE_NOT_FOUND');
    expect((await listConversations(db, b, NOW)).chats).toEqual([]);
    expect((await countUnread(db, b)).unread).toBe(0);
    // Engellenen sohbeti aynen görür (engellendiğini öğrenmez): yazma alanı açık, gönderim genel kodla reddedilir.
    const seen = await getConversation(db, a, { conversationId: id }, NOW);
    const { sendBlockedReason, ...visible } = seen;
    expect(seen.canSend).toBe(true);
    expect(sendBlockedReason).toBeNull();
    expect(JSON.stringify(visible)).not.toMatch(/engel|block/i);
    expect((await getMessageTarget(db, a, { targetUserId: b }, NOW)).mode).toBe('UNAVAILABLE');
    expect((await getMessageSettings(db, b)).blocks.map((row) => row.userId)).toEqual([a]);

    await unblockUser(db, b, { userId: a });
    await sendMessage(db, a, { conversationId: id, body: 'tekrar merhaba' }, NOW);
    expect((await getConversation(db, b, { conversationId: id }, NOW)).messages).toHaveLength(3);
    await expectCode(blockUser(db, a, { userId: a }), 'MESSAGE_SELF');
  });
});

describe('randevulu ikili', () => {
  it('onaylı randevusu olan öğrenci–mentor istek gerekmeden yazışır (istek kapalı olsa da)', async () => {
    const mentor = await member();
    const student = await member();
    await setMessageRequestsOpen(db, mentor, { open: false });
    // Randevu yokken istek de olmaz.
    await expectCode(ask(student, mentor), 'MESSAGE_RECIPIENT_UNAVAILABLE');
    const requested = await db.appointment.create({
      data: {
        mentorId: mentor,
        menteeId: student,
        startsAt: new Date(NOW.getTime() + 5 * DAY),
        endsAt: new Date(NOW.getTime() + 5 * DAY + 30 * 60_000),
        mode: 'ONLINE',
        status: 'REQUESTED',
        expiresAt: new Date(NOW.getTime() + DAY),
      },
    });
    // Yalnız beklemede olan randevu yetmez.
    await expectCode(ask(student, mentor), 'MESSAGE_RECIPIENT_UNAVAILABLE');
    await db.appointment.update({
      where: { id: requested.id },
      data: { status: 'CONFIRMED', decidedAt: NOW },
    });
    const started = await ask(student, mentor, 'Randevu öncesi bir sorum var.');
    expect(started.mode).toBe('DIRECT');
    const row = await db.conversation.findUniqueOrThrow({ where: { id: started.conversationId } });
    expect(row.status).toBe('ACCEPTED');
    await sendMessage(
      db,
      mentor,
      { conversationId: started.conversationId, body: 'Tabii, sor.' },
      NOW,
    );
    expect(
      (await getConversation(db, student, { conversationId: started.conversationId }, NOW)).canSend,
    ).toBe(true);
    // İkili önceden bekleyen istek atmışsa randevu sohbeti açar.
    const x = await member();
    const y = await member();
    const pending = await ask(x, y);
    await confirmedAppointment(y, x);
    const thread = await getConversation(db, x, { conversationId: pending.conversationId }, NOW);
    expect(thread.canSend).toBe(true);
    await sendMessage(
      db,
      x,
      { conversationId: pending.conversationId, body: 'Randevudan sonra devam' },
      NOW,
    );
    expect(
      (await db.conversation.findUniqueOrThrow({ where: { id: pending.conversationId } })).status,
    ).toBe('ACCEPTED');
  });
});

describe('üçüncü kişi (IDOR)', () => {
  it('sohbet, mesaj ve yenileme uç noktası başkasının verisini açmaz', async () => {
    const a = await member();
    const b = await member();
    const stranger = await member();
    const id = await chat(a, b);
    const sent = await sendMessage(
      db,
      a,
      { conversationId: id, body: 'gizli-sentinel-' + randomUUID() },
      NOW,
    );
    const messageId = sent.message.id;
    await expectCode(
      getConversation(db, stranger, { conversationId: id }, NOW),
      'RESOURCE_NOT_FOUND',
    );
    await expectCode(
      getConversation(db, stranger, { conversationId: id, after: 0 }, NOW),
      'RESOURCE_NOT_FOUND',
    );
    await expectCode(
      sendMessage(db, stranger, { conversationId: id, body: 'ben de' }, NOW),
      'RESOURCE_NOT_FOUND',
    );
    await expectCode(
      markConversationRead(db, stranger, { conversationId: id, upTo: 1 }),
      'RESOURCE_NOT_FOUND',
    );
    await expectCode(deleteMessage(db, stranger, { messageId }, NOW), 'RESOURCE_NOT_FOUND');
    await expectCode(deleteMessage(db, b, { messageId }, NOW), 'RESOURCE_NOT_FOUND');
    await expectCode(
      reportMessage(db, stranger, { messageId, reason: 'Uygunsuz içerik' }, NOW),
      'RESOURCE_NOT_FOUND',
    );
    await expectCode(
      respondMessageRequest(db, stranger, { conversationId: id, decision: 'ACCEPT' }, NOW),
      'RESOURCE_NOT_FOUND',
    );
    expect((await listConversations(db, stranger, NOW)).chats).toEqual([]);
    expect((await countUnread(db, stranger)).unread).toBe(0);
    await expectCode(
      getConversation(db, stranger, { conversationId: randomUUID() }, NOW),
      'RESOURCE_NOT_FOUND',
    );
  });
});

describe('okundu, yenileme, silme', () => {
  it('okunmamış sayısı karşı tarafın mesajlarını sayar; okundu ilerler, son mesajı aşmaz, kendi mesajı sayılmaz', async () => {
    const a = await member();
    const b = await member();
    const id = await chat(a, b);
    await sendMessage(db, a, { conversationId: id, body: 'ikinci' }, NOW);
    expect((await countUnread(db, b)).unread).toBe(2);
    expect((await countUnread(db, a)).unread).toBe(0);
    expect((await listConversations(db, b, NOW)).chats[0]!.unread).toBe(2);
    expect(await markConversationRead(db, b, { conversationId: id, upTo: 1 })).toEqual({
      lastReadPosition: 1,
    });
    expect((await countUnread(db, b)).unread).toBe(1);
    expect(await markConversationRead(db, b, { conversationId: id, upTo: 99 })).toEqual({
      lastReadPosition: 2,
    });
    expect(await markConversationRead(db, b, { conversationId: id, upTo: 1 })).toEqual({
      lastReadPosition: 2,
    });
    expect((await countUnread(db, b)).unread).toBe(0);
  });

  it('after yalnız yeni mesajları döndürür; sonradan silinen mesaj deletedPositions ile bildirilir', async () => {
    const a = await member();
    const b = await member();
    const id = await chat(a, b);
    const second = await sendMessage(db, b, { conversationId: id, body: 'ikinci' }, NOW);
    await sendMessage(db, a, { conversationId: id, body: 'üçüncü' }, NOW);
    const full = await getConversation(db, a, { conversationId: id }, NOW);
    expect(full.messages.map((message) => message.position)).toEqual([1, 2, 3]);
    expect(full.lastPosition).toBe(3);
    const tail = await getConversation(db, a, { conversationId: id, after: 2 }, NOW);
    expect(tail.messages.map((message) => message.position)).toEqual([3]);
    const none = await getConversation(db, a, { conversationId: id, after: 3 }, NOW);
    expect(none.messages).toEqual([]);
    expect(none.lastPosition).toBe(3);
    await deleteMessage(db, b, { messageId: second.message.id }, NOW);
    const after = await getConversation(db, a, { conversationId: id, after: 3 }, NOW);
    expect(after.deletedPositions).toEqual([2]);
  });

  it('silinen mesajın içeriği veritabanında yoktur; başkasının mesajı silinemez; tekrar silmek zararsızdır', async () => {
    const a = await member();
    const b = await member();
    const id = await chat(a, b);
    const secret = `silinecek-${randomUUID()}`;
    const sent = await sendMessage(db, a, { conversationId: id, body: secret }, NOW);
    await expectCode(
      deleteMessage(db, b, { messageId: sent.message.id }, NOW),
      'RESOURCE_NOT_FOUND',
    );
    await deleteMessage(db, a, { messageId: sent.message.id }, NOW);
    await deleteMessage(db, a, { messageId: sent.message.id }, NOW);
    const row = await db.message.findUniqueOrThrow({ where: { id: sent.message.id } });
    expect(row.body).toBeNull();
    expect(row.deletedAt).not.toBeNull();
    const found = await db.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM "Message" WHERE position(${secret} in coalesce("body", '')) > 0`;
    expect(Number(found[0]!.n)).toBe(0);
    const view = await getConversation(db, b, { conversationId: id }, NOW);
    const item = view.messages.find((message) => message.id === sent.message.id)!;
    expect(item).toMatchObject({ deleted: true, body: null });
    expect(JSON.stringify(view)).not.toContain(secret);
  });
});

describe('sınırlar', () => {
  it('günde 10 yeni istek: 11. istek reddedilir, ertesi gün serbest', async () => {
    const a = await member();
    for (let index = 0; index < 10; index += 1) await ask(a, await member());
    const target = await member();
    await expectCode(ask(a, target), 'MESSAGE_REQUEST_LIMIT');
    expect((await ask(a, target, 'Yarın', new Date(NOW.getTime() + DAY + 1000))).mode).toBe(
      'REQUEST',
    );
  });

  it('günde 300 mesaj: sınır dolunca yeni mesaj reddedilir, ertesi gün serbest', async () => {
    const a = await member();
    const b = await member();
    const id = await chat(a, b);
    await db.rateLimit.upsert({
      where: { key: `app:message-send:${a}` },
      create: { key: `app:message-send:${a}`, count: 300, lastRequest: BigInt(NOW.getTime()) },
      update: { count: 300, lastRequest: BigInt(NOW.getTime()) },
    });
    await expectCode(
      sendMessage(db, a, { conversationId: id, body: 'fazla' }, NOW),
      'MESSAGE_DAILY_LIMIT',
    );
    expect(await bodies(id)).toHaveLength(1);
    await sendMessage(
      db,
      a,
      { conversationId: id, body: 'yarın' },
      new Date(NOW.getTime() + DAY + 1000),
    );
    expect(await bodies(id)).toHaveLength(2);
  });

  it('eşzamanlı gönderimlerde mesaj sırası benzersiz ve boşluksuzdur', async () => {
    const a = await member();
    const b = await member();
    const id = await chat(a, b);
    await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        sendMessage(db, index % 2 ? a : b, { conversationId: id, body: `m${index}` }, NOW),
      ),
    );
    const rows = await db.message.findMany({
      where: { conversationId: id },
      orderBy: { position: 'asc' },
    });
    expect(rows.map((row) => row.position)).toEqual(
      Array.from({ length: 9 }, (_, index) => index + 1),
    );
    expect((await db.conversation.findUniqueOrThrow({ where: { id } })).messageCount).toBe(9);
  });
});

describe('şikâyet ve moderasyon', () => {
  async function reported() {
    const sender = await member(inst.deptA1, 'Gönderen Kişi');
    const reporter = await member(other.deptA1);
    const bystander = `diğer-mesaj-${randomUUID()}`;
    const offending = `uygunsuz-mesaj-${randomUUID()}`;
    const id = await chat(reporter, sender);
    await sendMessage(db, sender, { conversationId: id, body: bystander }, NOW);
    const bad = await sendMessage(db, sender, { conversationId: id, body: offending }, NOW);
    await reportMessage(db, reporter, { messageId: bad.message.id, reason: 'Taciz içeriyor' }, NOW);
    return { sender, reporter, id, bad, offending, bystander };
  }
  async function adminFor(scope: 'DEPARTMENT' | 'SYSTEM', institution = inst) {
    const userId = await createUser(db);
    await addMembership(db, { userId, departmentId: institution.deptA1, role: 'ACADEMIC' });
    await addGrant(db, {
      userId,
      scope,
      ...(scope === 'DEPARTMENT' ? { departmentId: institution.deptA1 } : {}),
    });
    await grantRequiredConsents(db, userId);
    return userId;
  }
  const deps = () => ({ db, now: () => NOW });

  it('yalnız karşı tarafın mesajı şikâyet edilir, aynı mesaj açıkken tekrar şikâyet edilemez', async () => {
    const { reporter, sender, bad, id } = await reported();
    await expectCode(
      reportMessage(db, reporter, { messageId: bad.message.id, reason: 'Yeniden' }, NOW),
      'REPORT_ALREADY_OPEN',
    );
    const own = await sendMessage(db, reporter, { conversationId: id, body: 'benim mesajım' }, NOW);
    await expectCode(
      reportMessage(db, reporter, { messageId: own.message.id, reason: 'Kendi mesajım' }, NOW),
      'RESOURCE_NOT_FOUND',
    );
    // Gönderen de karşı tarafın mesajını şikâyet edebilir; ama kendi mesajını edemez.
    await expectCode(
      reportMessage(db, sender, { messageId: bad.message.id, reason: 'Kendi mesajım' }, NOW),
      'RESOURCE_NOT_FOUND',
    );
    await expect(
      reportMessage(db, sender, { messageId: own.message.id, reason: 'Uygunsuz içerik' }, NOW),
    ).resolves.toBeDefined();
    await expectInvalid(
      reportMessage(db, reporter, { messageId: bad.message.id, reason: 'xx' }, NOW),
    );
  });

  it('yönetici yalnız şikâyet edilen mesajı ve göndereni görür; sohbetin geri kalanı ve şikâyet edenin kimliği çıktıda yoktur', async () => {
    const { sender, reporter, offending, bystander } = await reported();
    const admin = await adminFor('DEPARTMENT');
    const page = await listMessageReports(deps(), admin, {});
    const mine = page.items.filter((item) => item.senderId === sender);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({
      snapshot: offending,
      senderName: 'Gönderen Kişi',
      reason: 'Taciz içeriyor',
    });
    const text = JSON.stringify(page);
    expect(text).not.toContain(bystander);
    expect(text).not.toContain(reporter);
    // Kapsam dışı bölüm yöneticisi (başka üniversite) şikâyeti görmez; sistem yöneticisi görür.
    const outsider = await adminFor('DEPARTMENT', other);
    expect(
      (await listMessageReports(deps(), outsider, {})).items.filter(
        (item) => item.senderId === sender,
      ),
    ).toEqual([]);
    const system = await adminFor('SYSTEM');
    expect(
      (await listMessageReports(deps(), system, {})).items.some((item) => item.senderId === sender),
    ).toBe(true);
    // Üye olmayan ya da yönetici olmayan kişi kuyruğu açamaz.
    await expectCode(listMessageReports(deps(), sender, {}), 'AUTH_FORBIDDEN');
  });

  it('gönderen mesajı silse de şikâyet anındaki kopya kalır; kaldırma kararı mesajı siler, kaydı ve gerekçeyi yazar', async () => {
    const { sender, id, bad, offending } = await reported();
    await deleteMessage(db, sender, { messageId: bad.message.id }, NOW);
    const admin = await adminFor('DEPARTMENT');
    const item = (await listMessageReports(deps(), admin, {})).items.find(
      (row) => row.senderId === sender,
    )!;
    expect(item).toMatchObject({ snapshot: offending, messageDeleted: true });
    const outsider = await adminFor('DEPARTMENT', other);
    await expectCode(
      resolveMessageReport(deps(), outsider, {
        reportId: item.id,
        decision: 'DISMISS',
        reason: 'Kapsam dışı',
      }),
      'RESOURCE_NOT_FOUND',
    );
    await expectInvalid(
      resolveMessageReport(deps(), admin, { reportId: item.id, decision: 'DISMISS', reason: 'a' }),
    );
    const out = await resolveMessageReport(deps(), admin, {
      reportId: item.id,
      decision: 'REMOVE',
      reason: 'Kurallara aykırı içerik',
    });
    expect(out.status).toBe('RESOLVED');
    await expectCode(
      resolveMessageReport(deps(), admin, {
        reportId: item.id,
        decision: 'REMOVE',
        reason: 'Tekrar karar',
      }),
      'REPORT_NOT_OPEN',
    );
    const audit = await db.adminAuditLog.findFirstOrThrow({ where: { targetId: item.id } });
    expect(audit).toMatchObject({
      action: 'REPORT_RESOLVE',
      targetType: 'REPORT',
      reason: 'Kurallara aykırı içerik',
    });
    expect(JSON.stringify(audit)).not.toContain(offending);
    expect(await db.messageReport.count({ where: { id: item.id, status: 'RESOLVED' } })).toBe(1);
    expect((await db.messageReport.findUniqueOrThrow({ where: { id: item.id } })).snapshot).toBe(
      ERASED_PERSONAL_TEXT,
    );
    expect(id).toBeTruthy();
  });

  it('kaldırma kararı görünür mesajı siler; ret kararı mesajı yerinde bırakır', async () => {
    const first = await reported();
    const second = await reported();
    const admin = await adminFor('SYSTEM');
    const page = await listMessageReports(deps(), admin, {});
    const firstReport = page.items.find((row) => row.senderId === first.sender)!;
    const secondReport = page.items.find((row) => row.senderId === second.sender)!;
    await resolveMessageReport(deps(), admin, {
      reportId: firstReport.id,
      decision: 'REMOVE',
      reason: 'İhlal var',
    });
    await resolveMessageReport(deps(), admin, {
      reportId: secondReport.id,
      decision: 'DISMISS',
      reason: 'İhlal yok',
    });
    expect(
      (await db.message.findUniqueOrThrow({ where: { id: first.bad.message.id } })).body,
    ).toBeNull();
    expect(
      (await db.message.findUniqueOrThrow({ where: { id: second.bad.message.id } })).body,
    ).toBe(second.offending);
    for (const id of [firstReport.id, secondReport.id])
      expect((await db.messageReport.findUniqueOrThrow({ where: { id } })).snapshot).toBe(
        ERASED_PERSONAL_TEXT,
      );
  });
});

describe('hesap silme', () => {
  it('silinen kişinin mesaj içeriği, şikâyet kopyası ve engelleri temizlenir; karşı tarafta "mesaj kaldırıldı" görünür', async () => {
    const email = `silinen-${randomUUID()}@example.invalid`;
    const leaving = await createUser(db, { email, name: 'Ayrılan Kişi' });
    await addMembership(db, {
      userId: leaving,
      departmentId: inst.deptA1,
      role: 'STUDENT',
      entryYear: 2028,
    });
    await grantRequiredConsents(db, leaving);
    const friend = await member();
    const stranger = await member();
    const third = await member();
    const secret = `ayrilanin-mesaji-${randomUUID()}`;
    const id = await chat(leaving, friend);
    const sent = await sendMessage(db, leaving, { conversationId: id, body: secret }, NOW);
    await reportMessage(
      db,
      friend,
      { messageId: sent.message.id, reason: 'Tamamen uygunsuz' },
      NOW,
    );
    const pending = await ask(leaving, third, 'bekleyen istek');
    await blockUser(db, leaving, { userId: stranger });
    await blockUser(db, stranger, { userId: leaving });
    await deleteAccount(
      db,
      leaving,
      { publishedContent: 'DELETE', confirmEmail: email },
      { removeStoredFiles: null },
      NOW,
    );
    const left = await db.$queryRaw<{ n: bigint }[]>`
      SELECT (SELECT count(*) FROM "Message" WHERE position(${secret} in coalesce("body", '')) > 0)
           + (SELECT count(*) FROM "MessageReport" WHERE position(${secret} in "snapshot") > 0) AS n`;
    expect(Number(left[0]!.n)).toBe(0);
    expect(
      (await db.messageReport.findFirstOrThrow({ where: { messageId: sent.message.id } })).snapshot,
    ).toBe(ERASED_PERSONAL_TEXT);
    expect(
      await db.messageBlock.count({
        where: { OR: [{ blockerId: leaving }, { blockedId: leaving }] },
      }),
    ).toBe(0);
    const view = await getConversation(db, friend, { conversationId: id }, NOW);
    expect(view.counterpart.removed).toBe(true);
    expect(view.canSend).toBe(false);
    expect(view.sendBlockedReason).toBe('UNAVAILABLE');
    expect(view.messages[0]).toMatchObject({ deleted: true, senderRemoved: true, body: null });
    // Silinen kişinin bekleyen isteği alıcıda hayalet kalmaz.
    const requests = (await listConversations(db, third, NOW)).requests.map((item) => item.id);
    expect(requests).not.toContain(pending.conversationId);
    await expectCode(ask(friend, leaving), 'MESSAGE_RECIPIENT_UNAVAILABLE');
  });
});

describe('veritabanı kısıtları', () => {
  it('mesaj gövdesi, sıra, kendini engelleme ve şikâyet durumu kuralları veritabanında da korunur', async () => {
    const a = await member();
    const b = await member();
    const id = await chat(a, b);
    const insert = (position: number, body: string | null, deletedAt: Date | null) =>
      db.message.create({ data: { conversationId: id, senderId: a, position, body, deletedAt } });
    await expect(insert(50, null, null)).rejects.toThrow();
    await expect(insert(51, 'silinmiş ama içerik var', new Date())).rejects.toThrow();
    await expect(insert(52, 'x'.repeat(MESSAGE_MAX_LENGTH + 1), null)).rejects.toThrow();
    await expect(insert(0, 'sıra sıfır', null)).rejects.toThrow();
    await expect(insert(1, 'yinelenen sıra', null)).rejects.toThrow();
    await expect(
      db.messageBlock.create({ data: { blockerId: a, blockedId: a } }),
    ).rejects.toThrow();
    await expect(
      db.conversation.update({
        where: { id },
        data: { status: 'REQUESTED', decidedAt: new Date() },
      }),
    ).rejects.toThrow();
    const row = await db.message.findFirstOrThrow({ where: { conversationId: id } });
    await expect(
      db.messageReport.create({
        data: { messageId: row.id, reporterId: b, senderId: a, snapshot: 'x', reason: 'ab' },
      }),
    ).rejects.toThrow();
    await expect(
      db.messageReport.create({
        data: {
          messageId: row.id,
          reporterId: b,
          senderId: a,
          snapshot: 'x',
          reason: 'geçerli neden',
          status: 'RESOLVED',
        },
      }),
    ).rejects.toThrow();
  });
});
