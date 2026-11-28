import { expect, test } from './fixture';
import { waitForFormReady, waitForHydratedControl } from './hydration';
import { loginAs } from './login';

/**
 * Kart 572: öğrenci mentor ayarı ve “Günlük hayat” deneyimi (yalnız okuyan sınamalar: ortak e2e veritabanında mentor kapatılmaz,
 * taslak yazılmaz; bırak/dön ve günlük sınır servis testlerindedir).
 */
test('öğrenci mentor ayarında bırak düğmesi var, mezun mentorda yok', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, 'seniorMentor');
  await page.goto('/mentor/ayarlar');
  await expect(page.getByRole('heading', { name: 'Öğrenci mentorsun' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mentorluğu bırak' })).toBeVisible();
  // Öğrenci mentorda “listede görün” anahtarı yerine bırak/dön bölümü vardır.
  await expect(page.getByRole('switch', { name: /Mentor listesinde görün/ })).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
    'sayfa yatay taşması (390 px)',
  ).toBeLessThanOrEqual(0);

  await loginAs(page, 'alumniMentor');
  await page.goto('/mentor/ayarlar');
  await expect(page.getByRole('switch', { name: /Mentor listesinde görün/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mentorluğu bırak' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Öğrenci mentorsun' })).toHaveCount(0);
});

test('Günlük hayat: teşvik metni görünür, staja özgü alanlar çıkar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, 'student');

  await page.goto('/deneyimler');
  await expect(page.getByText(/Her deneyim değerli/)).toBeVisible();

  await page.goto('/deneyim/yeni');
  await waitForFormReady(page.getByRole('button', { name: 'Taslağı kaydet', exact: true }));
  await expect(page.getByText(/Her deneyim değerli/)).toBeVisible();
  await expect(page.getByLabel(/Kurum ya da etkinlik adı/)).toBeVisible();
  await expect(page.getByLabel(/^Ücret/)).toBeVisible();

  await page.getByLabel(/Deneyim türü/).selectOption('DAILY_LIFE');
  await expect(page.getByLabel(/Kurum ya da etkinlik adı/)).toHaveCount(0);
  await expect(page.getByLabel(/^Ücret/)).toHaveCount(0);
  await expect(page.getByLabel(/^Yıl/)).toHaveCount(0);
  await expect(page.getByLabel(/Konu \(isteğe bağlı\)/)).toBeVisible();
  await expect(page.getByLabel(/Neler yaşadın, ne öğrendin/)).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
    'sayfa yatay taşması (390 px)',
  ).toBeLessThanOrEqual(0);
});

// Gerçek bırak/dön ve gönderim akışları yalnız bu koşunun yalıtılmış e2e DB'sinde yazılır.
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';
import { TEST_PERSONAS } from '../../prisma/seed-data';
import { academicYearStartOf } from '../../src/server/rules/classYear';
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
test.afterAll(() => db.$disconnect());

test('öğrenci mentor bırak/dön ve sınıf kaybı: dizin/URL korunur, ileri randevular kalır (390/1440)', async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const mentor = await db.user.findUniqueOrThrow({
    where: { email: TEST_PERSONAS.seniorMentor.email },
  });
  const mentee = await db.user.findUniqueOrThrow({ where: { email: TEST_PERSONAS.student.email } });
  const membership = await db.membership.findFirstOrThrow({
    where: { userId: mentor.id, role: 'STUDENT', endedAt: null },
  });
  const initial = await db.mentorProfile.findUniqueOrThrow({ where: { userId: mentor.id } });
  const context = await browser.newContext();
  const reader = await context.newPage();
  const created: string[] = [];
  try {
    for (const [index, status] of (['REQUESTED', 'CONFIRMED'] as const).entries()) {
      const startsAt = new Date(Date.UTC(2032, 5, index + 1, 2, 17));
      const row = await db.appointment.create({
        data: {
          mentorId: mentor.id,
          menteeId: mentee.id,
          startsAt,
          endsAt: new Date(startsAt.getTime() + 1800000),
          expiresAt: new Date(startsAt.getTime() - 86400000),
          mode: 'ONLINE',
          status,
          decidedAt: status === 'CONFIRMED' ? new Date() : null,
        },
      });
      created.push(row.id);
    }
    const preserved = await db.appointment.findMany({
      where: { id: { in: created } },
      select: { id: true, status: true },
      orderBy: { id: 'asc' },
    });
    await db.membership.update({
      where: { id: membership.id },
      data: { entryYear: academicYearStartOf(new Date()) - 2, classOffset: 0 },
    });
    await db.mentorProfile.update({ where: { userId: mentor.id }, data: { isActive: true } });
    await loginAs(page, 'seniorMentor');
    await loginAs(reader, 'student');
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await reader.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto('/mentor/ayarlar');
      await waitForHydratedControl(page, 'Mentorluğu bırak');
      await page.getByRole('button', { name: 'Mentorluğu bırak', exact: true }).click();
      await expect(
        page.getByRole('heading', { name: 'Mentorluğu bıraktın', exact: true }),
      ).toBeVisible();
      await page.waitForLoadState('networkidle');
      await reader.goto('/mentorlar?q=' + encodeURIComponent(mentor.name));
      await expect(reader.getByRole('article').filter({ hasText: mentor.name })).toHaveCount(0);
      expect((await reader.request.get('/randevu-al/' + mentor.id)).status()).toBe(404);
      await page.getByRole('button', { name: 'Mentorluğa dön', exact: true }).click();
      await expect(
        page.getByRole('heading', { name: 'Öğrenci mentorsun', exact: true }),
      ).toBeVisible();
      await page.waitForLoadState('networkidle');
      await reader.goto('/mentorlar?q=' + encodeURIComponent(mentor.name));
      await expect(
        reader.getByRole('article').filter({ hasText: mentor.name }).first(),
      ).toBeVisible();
      expect(
        await reader.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0);
    }
    // Açık profil yerinde kalır; uygunluk güncel üyelikten her istekte hesaplanır.
    await db.membership.update({
      where: { id: membership.id },
      data: { entryYear: academicYearStartOf(new Date()) },
    });
    for (const width of [390, 1440]) {
      await reader.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await reader.goto('/mentorlar?q=' + encodeURIComponent(mentor.name));
      await expect(reader.getByRole('article').filter({ hasText: mentor.name })).toHaveCount(0);
      expect((await reader.request.get('/randevu-al/' + mentor.id)).status()).toBe(404);
    }
    expect(
      (await db.mentorProfile.findUniqueOrThrow({ where: { userId: mentor.id } })).isActive,
    ).toBe(true);
    expect(
      await db.appointment.findMany({
        where: { id: { in: created } },
        select: { id: true, status: true },
        orderBy: { id: 'asc' },
      }),
    ).toEqual(preserved);
  } finally {
    await db.membership.update({
      where: { id: membership.id },
      data: { entryYear: membership.entryYear, classOffset: membership.classOffset },
    });
    await db.mentorProfile.update({
      where: { userId: mentor.id },
      data: { isActive: initial.isActive },
    });
    await db.appointment.deleteMany({ where: { id: { in: created } } });
    await context.close();
  }
});
test('Günlük hayat şirket/dönemsiz gönderilir; aynı gün dördüncü gönderim reddedilir (390/1440)', async ({
  page,
}) => {
  test.setTimeout(90000);
  const student = await db.user.findUniqueOrThrow({
    where: { email: TEST_PERSONAS.student.email },
  });
  const key = 'app:experience-submit:' + student.id;
  await db.rateLimit.deleteMany({ where: { key } });
  const ids: string[] = [];
  try {
    await loginAs(page, 'student');
    for (let i = 0; i < 4; i++) {
      const width = i < 2 ? 390 : 1440;
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto('/deneyim/yeni');
      await waitForFormReady(page.getByRole('button', { name: 'Taslağı kaydet', exact: true }));
      await page.getByLabel(/Deneyim türü/).selectOption('DAILY_LIFE');
      await expect(page.getByLabel(/^Yıl/)).toHaveCount(0);
      await expect(page.getByLabel(/^Ücret/)).toHaveCount(0);
      const story = 'E2E günlük hayat ' + i + ': Kütüphanede çalışma düzenimi geliştirdim.';
      if (i > 0) await page.getByLabel(/Konu \(isteğe bağlı\)/).fill('Çalışma düzeni');
      await page.getByLabel(/Neler yaşadın, ne öğrendin/).fill(story);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0);
      await page.getByRole('button', { name: 'Moderasyona gönder', exact: true }).first().click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Moderasyona gönder', exact: true })
        .click();
      if (i < 3)
        await expect(
          page.getByRole('heading', { name: 'Deneyimin incelemeye gönderildi.', exact: true }),
        ).toBeVisible();
      else
        await expect(
          page.getByText('Bugün için deneyim gönderme sınırına ulaştın, yarın tekrar dene.', {
            exact: true,
          }),
        ).toBeVisible();
      const row = await db.experience.findFirstOrThrow({
        where: { authorId: student.id, whatLearned: story },
      });
      ids.push(row.id);
      expect(row.status).toBe(i < 3 ? 'PENDING' : 'DRAFT');
      expect(row.termYear).toBeNull();
      expect(row.pay).toBeNull();
      if (i === 0) expect(row.organizationName).toBeNull();
      await page.waitForLoadState('networkidle');
    }
  } finally {
    await db.experience.deleteMany({ where: { id: { in: ids } } });
    await db.rateLimit.deleteMany({ where: { key } });
  }
});
