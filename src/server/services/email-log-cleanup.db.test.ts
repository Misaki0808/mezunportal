import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';

import { createTestPrisma } from '@/test/db';
import { createUser } from '@/test/fixtures';

import { detachOldEmailLogs } from './email-log-cleanup';

const raw = createTestPrisma();
afterAll(() => raw.$disconnect());
// İş tüm tabloya bakar; paylaşılan test veritabanında komşu dosyaların e-posta kayıtlarına dokunmasın diye yalnız bu dosyanın şablonuna daraltılır.
const TEMPLATE = `test.${randomUUID()}`;
const db = raw.$extends({
  query: {
    emailLog: {
      findMany({ args, query }) {
        args.where = { AND: [args.where ?? {}, { template: TEMPLATE }] };
        return query(args);
      },
      updateMany({ args, query }) {
        args.where = { AND: [args.where ?? {}, { template: TEMPLATE }] };
        return query(args);
      },
    },
  },
}) as unknown as typeof raw;

const NOW = new Date('2031-09-15T09:00:00Z');
const at = (iso: string) => new Date(iso);

async function log(
  userId: string | null,
  createdAt: Date,
  status: 'QUEUED' | 'SENT' | 'FAILED' = 'SENT',
  sentAt: Date | null = status === 'SENT' ? createdAt : null,
) {
  return db.emailLog.create({
    data: {
      idempotencyKey: `test:${randomUUID()}`,
      template: TEMPLATE,
      recipientUserId: userId,
      status,
      sentAt,
      createdAt,
    },
  });
}
const owner = (id: string) =>
  db.emailLog.findUniqueOrThrow({ where: { id }, select: { recipientUserId: true } });

describe('gönderim kaydı alıcı bağı: 6 ay', () => {
  it('6 ay + 1 gün önceki kayıt hesaptan ayrılır; 6 ay − 1 gün önceki dokunulmaz; ikinci koşu değişiklik yapmaz', async () => {
    const userId = await createUser(db);
    const old = await log(userId, at('2031-03-14T09:00:00Z')); // 6 ay + 1 gün
    const fresh = await log(userId, at('2031-03-16T09:00:00Z')); // 6 ay − 1 gün
    const recent = await log(userId, at('2031-09-14T09:00:00Z'));
    const already = await log(null, at('2030-01-01T00:00:00Z'));

    expect(await detachOldEmailLogs(db, NOW)).toBeGreaterThanOrEqual(1);
    expect((await owner(old.id)).recipientUserId).toBeNull();
    expect((await owner(fresh.id)).recipientUserId).toBe(userId);
    expect((await owner(recent.id)).recipientUserId).toBe(userId);
    expect((await owner(already.id)).recipientUserId).toBeNull();

    // İkinci koşu aynı kayıtlara dokunmaz: ayrılan satır süzgeçten düşer.
    const before = await db.emailLog.findUniqueOrThrow({ where: { id: old.id } });
    const second = await detachOldEmailLogs(db, NOW);
    const after = await db.emailLog.findUniqueOrThrow({ where: { id: old.id } });
    expect(after.updatedAt).toEqual(before.updatedAt);
    expect((await owner(fresh.id)).recipientUserId).toBe(userId);
    expect(second).toBe(0);
  });

  it('tam 6 ay sınırında kayıt kalır (sınır "6 aydan eski" demektir)', async () => {
    const userId = await createUser(db);
    const boundary = await log(userId, at('2031-03-15T09:00:00Z'));
    await detachOldEmailLogs(db, NOW);
    expect((await owner(boundary.id)).recipientUserId).toBe(userId);
    await detachOldEmailLogs(db, new Date('2031-09-15T09:00:01Z'));
    expect((await owner(boundary.id)).recipientUserId).toBeNull();
  });

  it('satır silinmez: şablon, durum, zaman ve tekrar anahtarı kalır; aynı anahtarla ikinci kayıt açılamaz', async () => {
    const userId = await createUser(db);
    const sent = await log(userId, at('2031-01-10T09:00:00Z'), 'SENT');
    await detachOldEmailLogs(db, NOW);
    const row = await db.emailLog.findUniqueOrThrow({ where: { id: sent.id } });
    expect(row).toMatchObject({
      idempotencyKey: sent.idempotencyKey,
      template: TEMPLATE,
      status: 'SENT',
      recipientUserId: null,
    });
    expect(row.sentAt).toEqual(at('2031-01-10T09:00:00Z'));
    // Eski kaydın anahtarı hâlâ doludur: aynı e-posta ikinci kez kuyruğa alınamaz (görüşme geri bildirimi taraması bu kayda bakar).
    await expect(
      db.emailLog.create({
        data: { idempotencyKey: sent.idempotencyKey, template: TEMPLATE },
      }),
    ).rejects.toThrow();
  });

  it('her durum aynı ölçütle ayrılır: sentAt boş kalan kuyruktaki ve başarısız kayıt da createdAt ile', async () => {
    const userId = await createUser(db);
    const queued = await log(userId, at('2030-12-01T00:00:00Z'), 'QUEUED');
    const failed = await log(userId, at('2030-12-02T00:00:00Z'), 'FAILED');
    await detachOldEmailLogs(db, NOW);
    expect((await owner(queued.id)).recipientUserId).toBeNull();
    expect((await owner(failed.id)).recipientUserId).toBeNull();
  });

  it('ölçüt COALESCE(sentAt, createdAt): kuyruğu sınırdan önce, teslimi sınırdan sonra olan kayıt teslimden 6 ay sonra ayrılır', async () => {
    const userId = await createUser(db);
    const cutoff = at('2031-03-15T09:00:00Z'); // NOW − 6 ay
    const lateDelivery = await log(
      userId,
      new Date(cutoff.getTime() - 20 * 60_000),
      'SENT',
      new Date(cutoff.getTime() + 35 * 60_000),
    );
    const sentBefore = await log(
      userId,
      new Date(cutoff.getTime() - 3 * 3_600_000),
      'SENT',
      new Date(cutoff.getTime() - 2 * 3_600_000),
    );
    await detachOldEmailLogs(db, NOW);
    expect((await owner(lateDelivery.id)).recipientUserId).toBe(userId);
    expect((await owner(sentBefore.id)).recipientUserId).toBeNull();
    // Teslim zamanı da sınırı geçince (ertesi gün) aynı kayıt ayrılır.
    await detachOldEmailLogs(db, new Date(NOW.getTime() + 24 * 3_600_000));
    expect((await owner(lateDelivery.id)).recipientUserId).toBeNull();
  });

  it('toplu ve sınırlıdır: tur başına en çok batchSize × maxBatches satır, kalanı sonraki koşuda', async () => {
    const userId = await createUser(db);
    const rows: { id: string }[] = [];
    for (let day = 1; day <= 5; day += 1)
      rows.push(await log(userId, at(`2030-06-0${day}T00:00:00Z`)));
    const left = async () =>
      db.emailLog.count({ where: { id: { in: rows.map((r) => r.id) }, recipientUserId: userId } });
    expect(
      await detachOldEmailLogs(db, NOW, { batchSize: 2, maxBatches: 2 }),
    ).toBeGreaterThanOrEqual(4);
    expect(await left()).toBe(1);
    await detachOldEmailLogs(db, NOW, { batchSize: 2, maxBatches: 2 });
    expect(await left()).toBe(0);
  });

  it('ay sonu taşmaz: 31 Ağustos için sınır 28 Şubat olur (3 Mart değil)', async () => {
    const userId = await createUser(db);
    const keep = await log(userId, at('2031-03-01T00:00:00Z'));
    const drop = await log(userId, at('2031-02-27T00:00:00Z'));
    await detachOldEmailLogs(db, new Date('2031-08-31T09:00:00Z'));
    expect((await owner(drop.id)).recipientUserId).toBeNull();
    expect((await owner(keep.id)).recipientUserId).toBe(userId);
  });
});
