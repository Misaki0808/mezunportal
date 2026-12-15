import type { PgBoss } from 'pg-boss';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createTestPrisma } from '@/test/db';
import {
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
  type Institution,
} from '@/test/fixtures';

import { FakeEmailTransport } from '../external/email/fake';
import { deleteAccount } from '../services/accountDeletion';
import {
  blockUser,
  deleteMessage,
  markConversationRead,
  respondMessageRequest,
  sendMessage,
  startConversation,
} from '../services/messaging';
import {
  decideNotification,
  setNotificationPreferences,
} from '../services/notification-preferences';
import { createEmailService, type QueuedEmail } from './email-core';
import { createEmailOutbox } from './email-outbox';
import { decorateEmail } from './email-presentation';
import { detachOldEmailLogs, emailLogRetentionCutoff } from '../services/email-log-cleanup';
import { dueReminders, MESSAGE_REMINDER_TEMPLATE } from '../services/message-reminder';
import { remindUnreadMessages } from './message-reminder-task';

const APP_URL = 'https://portal.example.invalid';
const queue = vi.hoisted(() => ({ enqueue: vi.fn() }));
vi.mock('./email', () => ({ enqueueEmail: queue.enqueue }));

const db = createTestPrisma();
/** Kuyruğa giren iş yükleri; teslim testte elle çağrılır (gerçek çıkış kutusu + gönderim anı denetimi). */
let jobs: QueuedEmail[] = [];
let transport = new FakeEmailTransport();
const boss = {
  send: async (_name: string, data: object) => {
    jobs.push(data as QueuedEmail);
    return 'job';
  },
} as unknown as PgBoss;
const service = createEmailService(
  createEmailOutbox(db, boss),
  { send: (message) => transport.send(message), close: () => {} },
  () => {},
  (message) => decideNotification(db, message),
);

const HOUR = 3_600_000;
const ago = (ms: number) => new Date(Date.now() - ms);

let inst: Institution;
beforeAll(async () => {
  inst = await createInstitution(db);
});
afterAll(() => db.$disconnect());
beforeEach(() => {
  jobs = [];
  transport = new FakeEmailTransport();
  queue.enqueue.mockImplementation((input: QueuedEmail) =>
    service.enqueueEmail(decorateEmail(input, APP_URL)),
  );
  vi.stubEnv('APP_ENV', 'test');
  vi.stubEnv('APP_URL', APP_URL);
  vi.stubEnv('DATABASE_URL', process.env.DATABASE_URL_TEST!);
});
afterEach(() => vi.unstubAllEnvs());

async function member(name = 'Deneme Üye') {
  const id = await createUser(db, { name });
  await addMembership(db, {
    userId: id,
    departmentId: inst.deptA1,
    role: 'STUDENT',
  });
  await grantRequiredConsents(db, id);
  return id;
}

/** İki üye arasında kabul edilmiş sohbet; `b`, `a`'nın `age` önce yazdığı mesajı henüz okumadı. */
async function unread(age = 2 * HOUR, body = 'Gizli mesaj metni', recipient?: string) {
  const a = await member('Gönderen Kişiadı');
  const b = recipient ?? (await member());
  const { conversationId } = await startConversation(
    db,
    a,
    { targetUserId: b, body: 'İlk istek' },
    ago(age + HOUR),
  );
  await respondMessageRequest(db, b, { conversationId, decision: 'ACCEPT' }, ago(age + HOUR));
  await markConversationRead(db, b, { conversationId, upTo: 1 });
  const { message } = await sendMessage(db, a, { conversationId, body }, ago(age));
  return { a, b, conversationId, message };
}

const logs = (userId: string) =>
  db.emailLog.findMany({
    where: { recipientUserId: userId, template: 'message.unreadReminder' },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
const jobsFor = (userId: string) => jobs.filter((job) => job.recipientUserId === userId);
const deliverFor = async (userId: string) => {
  for (const job of jobsFor(userId)) await service.deliver(job, 0, 2);
};
const emailOf = async (userId: string) =>
  (await db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } })).email;
const sentTo = async (userId: string) => {
  const address = await emailOf(userId);
  return transport.sent.filter((mail) => mail.to === address);
};
const erase = async (userId: string) =>
  deleteAccount(
    db,
    userId,
    { publishedContent: 'DELETE', confirmEmail: await emailOf(userId) },
    { removeStoredFiles: null },
  );
/** Kaydı geçmişe taşır: 24 saatlik sınır kayıttaki zamandan okunur. */
const age = (id: string, ms: number, sent = true) =>
  db.emailLog.update({
    where: { id },
    data: { createdAt: ago(ms), sentAt: sent ? ago(ms) : null },
  });

describe('okunmamış mesaj hatırlatması', () => {
  it('bir saati geçen okunmamış mesaja e-posta gider; içerik ve gönderen adı taşımaz', async () => {
    const { a, b } = await unread();
    await remindUnreadMessages(db);
    await deliverFor(b);

    const [mail] = await sentTo(b);
    expect(mail?.subject).toBe('Okunmamış mesajın var');
    expect(mail?.text).toContain('Okunmamış mesajın var.');
    expect(mail?.text).toContain(`${APP_URL}/mesajlar`);
    const whole = `${mail?.subject}\n${mail?.text}\n${mail?.html}`;
    expect(whole).not.toContain('Gizli mesaj metni');
    expect(whole).not.toContain('İlk istek');
    expect(whole).not.toContain('Gönderen Kişiadı');
    expect((await logs(b)).map((row) => row.status)).toEqual(['SENT']);
    // Yazan kişinin okunmamışı yoktur.
    expect(jobsFor(a)).toHaveLength(0);
  });

  it('bir saati doldurmamış ve okunmuş mesaja e-posta gitmez', async () => {
    // Saat baştan sabitlenir: koşu yavaşlasa (ya da makine uyusa) da 59 dakikalık mesaj 59 dakikalık kalır.
    const now = new Date();
    const fresh = await unread(HOUR - 60_000);
    const read = await unread();
    await markConversationRead(db, read.b, {
      conversationId: read.conversationId,
      upTo: 2,
    });
    await remindUnreadMessages(db, now);
    expect(jobsFor(fresh.b)).toHaveLength(0);
    expect(jobsFor(read.b)).toHaveLength(0);
  });

  it('yeni mesaj yoksa ertesi gün hatırlatılmaz; yeni mesaj gelince 24 saat dolunca gider', async () => {
    const { a, b, conversationId } = await unread(30 * HOUR);
    await remindUnreadMessages(db);
    await deliverFor(b);
    const [first] = await logs(b);

    await age(first!.id, 25 * HOUR);
    await remindUnreadMessages(db);
    expect(await logs(b)).toHaveLength(1);

    await sendMessage(db, a, { conversationId, body: 'Bir daha' }, ago(2 * HOUR));
    await age(first!.id, 23 * HOUR);
    await remindUnreadMessages(db);
    expect(await logs(b)).toHaveLength(1);

    await age(first!.id, 25 * HOUR);
    await remindUnreadMessages(db);
    expect(await logs(b)).toHaveLength(2);
    jobs = jobs.slice(-1);
    await deliverFor(b);
    expect(await sentTo(b)).toHaveLength(2);
  });

  it.each([
    ['henüz gönderilmemiş (kuyrukta)', false],
    ['taşıma hatasıyla düşmüş', true],
  ])('%s hatırlatma da 24 saat sınırına sayılır', async (_label, failed) => {
    const { a, b, conversationId } = await unread(5 * HOUR);
    await remindUnreadMessages(db);
    if (failed) {
      transport = new FakeEmailTransport(['permanent']);
      await expect(deliverFor(b)).rejects.toThrow();
    }
    const [first] = await logs(b);
    await age(first!.id, 3 * HOUR, false);
    await sendMessage(db, a, { conversationId, body: 'Bir daha' }, ago(2 * HOUR));
    await remindUnreadMessages(db);
    expect((await logs(b)).map((row) => row.status)).toEqual([failed ? 'FAILED' : 'QUEUED']);
  });

  it('gönderilemeyen hatırlatma da mesajı kapsar: yeni mesaj yoksa ertesi gün denenmez', async () => {
    const { b } = await unread(30 * HOUR);
    await remindUnreadMessages(db);
    transport = new FakeEmailTransport(['permanent']);
    await expect(deliverFor(b)).rejects.toThrow();
    const [first] = await logs(b);
    await age(first!.id, 25 * HOUR, false);
    await remindUnreadMessages(db);
    expect(await logs(b)).toHaveLength(1);
  });

  it('kuyruktayken yeni mesaj okunur, hatırlatılmış eskisi kalırsa gönderilmez', async () => {
    const { b } = await unread(30 * HOUR);
    await remindUnreadMessages(db);
    await deliverFor(b);
    const [first] = await logs(b);
    await age(first!.id, 25 * HOUR);

    const second = await unread(2 * HOUR, 'Başka sohbet', b);
    jobs = [];
    await remindUnreadMessages(db);
    expect(jobsFor(b)).toHaveLength(1);
    await markConversationRead(db, b, { conversationId: second.conversationId, upTo: 2 });
    await deliverFor(b);
    expect(await sentTo(b)).toHaveLength(1);
    expect((await logs(b))[1]?.errorCode).toBe('MESSAGE_REMINDER_STALE');
  });

  it('farklı anahtarlı iki teslim aynı anda başlarsa yalnız biri gönderilir', async () => {
    const { a, b, conversationId } = await unread(30 * HOUR);
    await remindUnreadMessages(db);
    const [first] = await logs(b);
    await age(first!.id, 25 * HOUR, false);
    await sendMessage(db, a, { conversationId, body: 'Bir daha' }, ago(10 * HOUR));
    await remindUnreadMessages(db);
    const [one, two] = jobsFor(b);

    // Taşıyıcı yavaş: sıralama olmasa ikinci teslim, birincinin kaydı yazılmadan karar verirdi.
    const send = transport.send.bind(transport);
    vi.spyOn(transport, 'send').mockImplementation(async (mail) => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      return send(mail);
    });
    await Promise.all([service.deliver(one!, 0, 2), service.deliver(two!, 0, 2)]);

    expect(await sentTo(b)).toHaveLength(1);
    expect((await logs(b)).map((row) => row.status).sort()).toEqual(['FAILED', 'SENT']);
  });

  it('tercihle gönderimden önce iptal edilen iş sayılmaz: tercih açılınca hatırlatma gider', async () => {
    const { b } = await unread(30 * HOUR);
    const toggle = (enabled: boolean) =>
      setNotificationPreferences(db, b, { items: [{ type: 'MESSAGE_REMINDER', enabled }] });
    await remindUnreadMessages(db);
    await toggle(false);
    await deliverFor(b);
    const [cancelled] = await logs(b);
    expect([cancelled!.status, cancelled!.attempts, cancelled!.sentAt]).toEqual([
      'FAILED',
      0,
      null,
    ]);

    await toggle(true);
    await age(cancelled!.id, 25 * HOUR, false);
    jobs = [];
    await remindUnreadMessages(db);
    await deliverFor(b);
    expect(await sentTo(b)).toHaveLength(1);
  });

  it('aday taraması alıcı sayısından bağımsız sayıda sorgu atar', async () => {
    const due = [await unread(), await unread(), await unread()];
    const reminded = await unread();
    await remindUnreadMessages(db);
    for (const { b } of due) await db.emailLog.deleteMany({ where: { recipientUserId: b } });
    const muted = await unread();
    await setNotificationPreferences(db, muted.b, {
      items: [{ type: 'MESSAGE_REMINDER', enabled: false }],
    });
    const banned = await unread();
    await db.user.update({ where: { id: banned.b }, data: { banned: true } });

    let operations = 0;
    const counted = db.$extends({
      query: {
        $allOperations({ args, query }) {
          operations += 1;
          return query(args);
        },
      },
    }) as unknown as typeof db;
    queue.enqueue.mockReset();
    queue.enqueue.mockResolvedValue({ emailLogId: null });
    await remindUnreadMessages(counted);

    const asked = queue.enqueue.mock.calls.map(([input]) => (input as QueuedEmail).recipientUserId);
    expect(asked).toEqual(expect.arrayContaining(due.map(({ b }) => b)));
    for (const { b } of [reminded, muted, banned]) expect(asked).not.toContain(b);
    expect(operations).toBe(1);
  });

  it('aynı anda koşan iki iş tek kayıt üretir', async () => {
    const { b } = await unread();
    await Promise.all([remindUnreadMessages(db), remindUnreadMessages(db)]);
    expect(await logs(b)).toHaveLength(1);
  });

  it('gecikmiş kuyrukta iki hatırlatmadan yalnız biri gönderilir: 24 saat sınırı gönderimde de tutar', async () => {
    const { a, b, conversationId } = await unread(30 * HOUR);
    await remindUnreadMessages(db);
    const [first] = await logs(b);
    await age(first!.id, 25 * HOUR, false);
    await sendMessage(db, a, { conversationId, body: 'Bir daha' }, ago(10 * HOUR));
    await remindUnreadMessages(db);
    expect(jobsFor(b)).toHaveLength(2);

    const [one, two] = jobsFor(b);
    await service.deliver(one!, 0, 2);
    // İlki 3 saat önce gitmiş sayılır ve ardından yeni mesaj var: ikinciyi yalnız 24 saat sınırı durdurur.
    await age(first!.id, 3 * HOUR);
    await sendMessage(db, a, { conversationId, body: 'Üçüncü' }, ago(2 * HOUR));
    await service.deliver(two!, 0, 2);
    expect(await sentTo(b)).toHaveLength(1);
    expect((await logs(b)).map((row) => [row.status, row.errorCode])).toEqual([
      ['SENT', null],
      ['FAILED', 'MESSAGE_REMINDER_STALE'],
    ]);
  });

  it('kuyrukta beklerken okunan mesaj gönderilmez ve sonraki hatırlatmayı engellemez', async () => {
    const { a, b, conversationId } = await unread();
    await remindUnreadMessages(db);
    await markConversationRead(db, b, { conversationId, upTo: 2 });
    await deliverFor(b);
    expect(await sentTo(b)).toHaveLength(0);
    expect((await logs(b)).map((row) => row.errorCode)).toEqual(['MESSAGE_REMINDER_STALE']);

    jobs = [];
    await sendMessage(db, a, { conversationId, body: 'Yeni' }, ago(2 * HOUR));
    await remindUnreadMessages(db);
    await deliverFor(b);
    expect(await sentTo(b)).toHaveLength(1);
  });

  it('tercih kapalıyken gitmez, açılınca gider; kuyruktayken kapatılan da gitmez', async () => {
    const { b } = await unread();
    const toggle = (enabled: boolean) =>
      setNotificationPreferences(db, b, { items: [{ type: 'MESSAGE_REMINDER', enabled }] });
    await toggle(false);
    await remindUnreadMessages(db);
    expect(await logs(b)).toHaveLength(0);

    await toggle(true);
    await remindUnreadMessages(db);
    expect(jobsFor(b)).toHaveLength(1);
    await toggle(false);
    await deliverFor(b);
    expect(await sentTo(b)).toHaveLength(0);
    expect((await logs(b))[0]?.errorCode).toBe('EMAIL_PREFERENCE_DISABLED');
  });

  it.each<[string, (facts: Awaited<ReturnType<typeof unread>>) => Promise<unknown>]>([
    ['alıcı göndereni engelledi', ({ a, b }) => blockUser(db, b, { userId: a })],
    ['gönderen alıcıyı engelledi', ({ a, b }) => blockUser(db, a, { userId: b })],
    ['mesaj silindi', ({ a, message }) => deleteMessage(db, a, { messageId: message.id })],
    ['gönderen hesabını sildi', ({ a }) => erase(a)],
    ['alıcı hesabını sildi', ({ b }) => erase(b)],
    ['gönderen askıda', ({ a }) => db.user.update({ where: { id: a }, data: { banned: true } })],
    ['alıcı askıda', ({ b }) => db.user.update({ where: { id: b }, data: { banned: true } })],
    [
      'alıcının doğrulanmış üyeliği bitti',
      ({ b }) => db.membership.updateMany({ where: { userId: b }, data: { endedAt: new Date() } }),
    ],
    [
      'sohbet reddedilmiş',
      ({ conversationId }) =>
        db.conversation.update({ where: { id: conversationId }, data: { status: 'DECLINED' } }),
    ],
  ])('%s: e-posta yok', async (_label, change) => {
    const facts = await unread();
    await change(facts);
    await remindUnreadMessages(db);
    expect(jobsFor(facts.b)).toHaveLength(0);
  });

  it('süresi dolmuş askı hatırlatmayı engellemez', async () => {
    const { b } = await unread();
    await db.user.update({ where: { id: b }, data: { banned: true, banExpires: ago(HOUR) } });
    await remindUnreadMessages(db);
    expect(jobsFor(b)).toHaveLength(1);
  });

  it('bekleyen istek sayılır; "Mesaj istekleri" kapalıysa sayılmaz', async () => {
    const a = await member();
    const open = await member();
    const muted = await member();
    await db.notificationPreference.create({
      data: { userId: muted, type: 'MESSAGE_REQUEST', enabled: false },
    });
    for (const target of [open, muted])
      await startConversation(db, a, { targetUserId: target, body: 'İstek' }, ago(2 * HOUR));
    await remindUnreadMessages(db);
    expect(jobsFor(open)).toHaveLength(1);
    expect(jobsFor(muted)).toHaveLength(0);
  });

  it('yeniden açılan istekte eski okunmamış mesaj yeni isteği erken hatırlatmaz', async () => {
    const a = await member();
    const b = await member();
    const { conversationId } = await startConversation(
      db,
      a,
      { targetUserId: b, body: 'Eski istek' },
      ago(40 * 24 * HOUR),
    );
    await respondMessageRequest(
      db,
      b,
      { conversationId, decision: 'DECLINE' },
      ago(39 * 24 * HOUR),
    );
    await startConversation(db, a, { targetUserId: b, body: 'Yeni istek' }, ago(60_000));
    await remindUnreadMessages(db);
    expect(jobsFor(b)).toHaveLength(0);
  });
});

describe('gönderim kaydının alıcı bağı koptuktan sonra (6 ay, kart 677)', () => {
  const DAY = 24 * HOUR;
  /** İlk hatırlatma gönderilir, sonra kaydı 6 aydan eskiye taşınır ve alıcı bağı günlük işle koparılır. */
  async function remindedLongAgo() {
    const facts = await unread();
    await remindUnreadMessages(db);
    await deliverFor(facts.b);
    const first = (await logs(facts.b))[0]!;
    await age(first.id, 213 * DAY);
    return { ...facts, first };
  }

  it('6 ay sonra gelen yeni mesaj yeniden hatırlatılır: anahtar eski ilk hatırlatmayla çakışmaz, tek iş açılır, e-posta gider', async () => {
    const { a, b, conversationId, first } = await remindedLongAgo();
    await markConversationRead(db, b, { conversationId, upTo: 2 });
    await sendMessage(db, a, { conversationId, body: 'Yeni okunmamış mesaj' }, ago(2 * HOUR));
    const now = new Date();
    expect(
      (await dueReminders(db, now, { after: '', take: 100 })).find((item) => item.userId === b)
        ?.latestLogId,
    ).toBe(first.id);

    expect(await detachOldEmailLogs(db, now)).toBeGreaterThanOrEqual(1);
    expect(
      (await db.emailLog.findUniqueOrThrow({ where: { id: first.id } })).recipientUserId,
    ).toBeNull();
    expect(
      (await dueReminders(db, now, { after: '', take: 100 })).find((item) => item.userId === b)
        ?.latestLogId,
    ).toBeNull();

    jobs = [];
    queue.enqueue.mockClear();
    await remindUnreadMessages(db, now);
    const asked = (queue.enqueue.mock.calls.map(([input]) => input) as QueuedEmail[]).find(
      (message) => message.recipientUserId === b,
    );
    expect(asked?.idempotencyKey).not.toBe(first.idempotencyKey);
    expect(jobsFor(b)).toHaveLength(1);
    await deliverFor(b);
    expect(await sentTo(b)).toHaveLength(2);
    expect(
      (await db.emailLog.findMany({ where: { recipientUserId: b } })).map((row) => row.status),
    ).toEqual(['SENT']);
  });

  it('bağı kopmuş geçmiş eski bir mesaj için tekrar hatırlatma üretmez ve her turda aday sayılmaz', async () => {
    const { b, conversationId } = await remindedLongAgo();
    // Kişinin okunmamış tek mesajı 6 aydan eski; ilk hatırlatma da o mesaj içindi.
    await db.message.updateMany({ where: { conversationId }, data: { createdAt: ago(215 * DAY) } });
    const now = new Date();
    await detachOldEmailLogs(db, now);
    expect(
      (await dueReminders(db, now, { after: '', take: 100 })).map((item) => item.userId),
    ).not.toContain(b);
    jobs = [];
    await remindUnreadMessages(db, now);
    expect(jobsFor(b)).toHaveLength(0);
  });

  it('ikinci hatırlatma da eskirse zincir yine kopar ama anahtar benzersiz kalır (art arda iki 6 ay)', async () => {
    const { a, b, conversationId, first } = await remindedLongAgo();
    await markConversationRead(db, b, { conversationId, upTo: 2 });
    await sendMessage(db, a, { conversationId, body: 'İkinci tur' }, ago(2 * HOUR));
    const now = new Date();
    await detachOldEmailLogs(db, now);
    jobs = [];
    await remindUnreadMessages(db, now);
    await deliverFor(b);
    const [second] = await logs(b);
    expect(second!.idempotencyKey).not.toBe(first.idempotencyKey);
    await age(second!.id, 213 * DAY);
    await markConversationRead(db, b, { conversationId, upTo: 3 });
    await sendMessage(db, a, { conversationId, body: 'Üçüncü tur' }, ago(2 * HOUR));
    await detachOldEmailLogs(db, now);
    jobs = [];
    await remindUnreadMessages(db, now);
    expect(jobsFor(b)).toHaveLength(1);
    expect(jobsFor(b)[0]!.idempotencyKey).not.toBe(second!.idempotencyKey);
    expect(jobsFor(b)[0]!.idempotencyKey).not.toBe(first.idempotencyKey);
  });

  it('kuyruğu 6 ay sınırından önce, teslimi sonra olan hatırlatma: sınırdan sonra gelen ama teslimden önceki mesaj tekrar hatırlatılmaz (inceleme 680, 2. tur)', async () => {
    const MINUTE = 60_000;
    const now = new Date();
    const cutoff = emailLogRetentionCutoff(now).getTime();
    const { a, b, conversationId } = await unread(Date.now() - (cutoff - 2 * HOUR));
    const first = await db.emailLog.create({
      data: {
        recipientUserId: b,
        idempotencyKey: `message-reminder:${b}:first`,
        template: MESSAGE_REMINDER_TEMPLATE,
        status: 'SENT',
        attempts: 1,
        createdAt: new Date(cutoff - 20 * MINUTE),
        sentAt: new Date(cutoff + 35 * MINUTE),
      },
    });
    // Kuyruk açıkken (sınırdan sonra, teslimden önce) gelen mesaj o hatırlatmayla zaten karşılandı.
    await sendMessage(
      db,
      a,
      { conversationId, body: 'Kuyruk açıktayken yazılan mesaj' },
      new Date(cutoff + 10 * MINUTE),
    );
    const due = async () =>
      (await dueReminders(db, now, { after: '', take: 100 })).find((item) => item.userId === b);

    expect(await due()).toBeUndefined();
    await detachOldEmailLogs(db, now);
    // Teslim zamanı henüz 6 ay dolmadı: kayıt bağlı kalır, geçmiş korunur.
    expect((await db.emailLog.findUniqueOrThrow({ where: { id: first.id } })).recipientUserId).toBe(
      b,
    );
    expect(await due()).toBeUndefined();
    jobs = [];
    await remindUnreadMessages(db, now);
    await deliverFor(b);
    expect(jobsFor(b)).toHaveLength(0);
    expect(await sentTo(b)).toHaveLength(0);

    // Ertesi gün teslim zamanı da 6 ayı geçer; kayıt ayrılır ve o mesaj yine tekrar hatırlatılmaz.
    const later = new Date(now.getTime() + DAY);
    await detachOldEmailLogs(db, later);
    expect(
      (await db.emailLog.findUniqueOrThrow({ where: { id: first.id } })).recipientUserId,
    ).toBeNull();
    expect(
      (await dueReminders(db, later, { after: '', take: 100 })).find((item) => item.userId === b),
    ).toBeUndefined();
    await remindUnreadMessages(db, later);
    expect(jobsFor(b)).toHaveLength(0);
  });

  it('gönderim anında son kayıt yoksa yalnız son 6 ayın mesajı sayılır', async () => {
    const { b, conversationId } = await remindedLongAgo();
    await db.message.updateMany({ where: { conversationId }, data: { createdAt: ago(215 * DAY) } });
    const now = new Date();
    await detachOldEmailLogs(db, now);
    const queued = {
      to: await emailOf(b),
      subject: 'Okunmamış mesajın var',
      text: 'Okunmamış mesajın var.',
      template: MESSAGE_REMINDER_TEMPLATE,
      idempotencyKey: `message-reminder:${b}:first-1`,
      recipientUserId: b,
    };
    expect(await decideNotification(db, queued, now)).toEqual({
      send: false,
      errorCode: 'MESSAGE_REMINDER_STALE',
    });
  });
});
