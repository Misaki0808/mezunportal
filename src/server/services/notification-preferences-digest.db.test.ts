import { afterAll, expect, it } from 'vitest';
import { changedNotificationPreferences } from '@/contracts/notifications';
import { createTestPrisma } from '@/test/db';
import {
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
} from '@/test/fixtures';
import { buildMonthlyDigest } from './monthly-digest';
import { getNotificationPreferences, setNotificationPreferences } from './notification-preferences';

const db = createTestPrisma();
afterAll(() => db.$disconnect());

/** Kaydı olmayan öğrenci; eşleşen yayımlanmış bir ilanı var (aylık özette görünür). */
async function studentWithMatch() {
  const now = new Date('2030-06-21T09:00:00Z');
  const inst = await createInstitution(db);
  const userId = await createUser(db);
  const authorId = await createUser(db);
  await addMembership(db, {
    userId,
    departmentId: inst.deptA1,
    role: 'STUDENT',
    entryYear: 2027,
    status: 'VERIFIED',
  });
  await addMembership(db, {
    userId: authorId,
    departmentId: inst.deptA1,
    role: 'ALUMNI',
    graduationYear: 2026,
    status: 'VERIFIED',
  });
  await grantRequiredConsents(db, userId);
  const tag = await db.tag.create({
    data: { kind: 'INTEREST', slug: `pref-${userId}`, curated: true },
  });
  await db.profile.create({ data: { userId, tags: { create: { tagId: tag.id } } } });
  const publishedAt = new Date('2030-06-20T09:00:00Z');
  const posting = await db.jobPosting.create({
    data: {
      authorId,
      departmentIdAtWrite: inst.deptA1,
      status: 'PUBLISHED',
      location: 'İstanbul',
      title: 'Yazılım stajı',
      organizationName: 'Örnek Kurum',
      description: 'Yazılım geliştirme ekibinde uygulamalı staj fırsatı.',
      applyMethod: 'URL',
      applyUrl: 'https://example.org/basvur',
      deadlineOn: new Date('2030-07-01T00:00:00Z'),
      submittedAt: publishedAt,
      moderatedAt: publishedAt,
      publishedAt,
      moderatedById: authorId,
      targets: { create: [{ departmentId: inst.deptA1 }] },
      tags: { create: [{ tagId: tag.id }] },
    },
  });
  await db.jobMatch.create({ data: { userId, postingId: posting.id, createdAt: publishedAt } });
  return { userId, now };
}

/** Ekranın yaptığı: kayıtlı hâli oku, bir anahtarı çevir, yalnız farkı kaydet. */
async function saveLikeTheScreen(userId: string, type: 'CONTACT_REQUEST' | 'JOB_MATCH') {
  const saved = (await getNotificationPreferences(db, userId)).items;
  const edited = saved.map((item) =>
    item.type === type ? { ...item, enabled: !item.enabled } : item,
  );
  await setNotificationPreferences(db, userId, {
    items: changedNotificationPreferences(edited, saved),
  });
}

it('kaydı olmayan öğrenci yalnız iletişim talebini değiştirince ilan tercihi kaydı oluşmaz, aylık özetin ilanı aynı kalır', async () => {
  const { userId, now } = await studentWithMatch();
  expect(await db.notificationPreference.count({ where: { userId } })).toBe(0);
  const before = await buildMonthlyDigest(db, userId, now);
  expect(before?.jobs).toHaveLength(1);

  await saveLikeTheScreen(userId, 'CONTACT_REQUEST');

  const rows = await db.notificationPreference.findMany({
    where: { userId },
    select: { type: true, enabled: true },
  });
  expect(rows).toEqual([{ type: 'CONTACT_REQUEST', enabled: false }]);
  expect(await db.notificationPreference.count({ where: { userId, type: 'JOB_MATCH' } })).toBe(0);
  const after = await buildMonthlyDigest(db, userId, now);
  expect(after?.jobs).toEqual(before?.jobs);
  // Ekrandaki hâl de değişmez: ilan eşleşmesi hâlâ varsayılanıyla (kapalı) görünür.
  expect(
    (await getNotificationPreferences(db, userId)).items.find((item) => item.type === 'JOB_MATCH')
      ?.enabled,
  ).toBe(false);
});

it('ilan eşleşmesini açıkça kapatıp açan kişinin seçimi korunur: kayıt yalnız o anahtardadır', async () => {
  const { userId, now } = await studentWithMatch();
  await saveLikeTheScreen(userId, 'JOB_MATCH'); // açar
  expect(
    await db.notificationPreference.findUniqueOrThrow({
      where: { userId_type: { userId, type: 'JOB_MATCH' } },
      select: { enabled: true },
    }),
  ).toEqual({ enabled: true });
  await saveLikeTheScreen(userId, 'JOB_MATCH'); // kapatır: bilinçli kapalı, özetten ilan düşer
  expect(
    await db.notificationPreference.findUniqueOrThrow({
      where: { userId_type: { userId, type: 'JOB_MATCH' } },
      select: { enabled: true },
    }),
  ).toEqual({ enabled: false });
  expect((await buildMonthlyDigest(db, userId, now))?.jobs ?? []).toEqual([]);
});
