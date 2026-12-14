import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../../src/generated/prisma/client';

import { expect, test } from './fixture';
import { waitForFormReady } from './hydration';
import { loginAs } from './login';

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
test.afterAll(() => db.$disconnect());

const user = (email: string) => db.user.findUniqueOrThrow({ where: { email } });
const studentEmail = 'student@test.mezunportal.local';
const mentorEmail = 'alumni-mentor@test.mezunportal.local';
const openFor = (mentorId: string) => ({
  mentorId,
  status: { in: ['REQUESTED' as const, 'CONFIRMED' as const] },
});

test('mezun: ana sayfadan bekleyen isteği iki dokunuşla onaylar', async ({ page }) => {
  test.setTimeout(90_000);
  const [mentor, student] = await Promise.all([user(mentorEmail), user(studentEmail)]);
  await db.appointment.deleteMany({ where: openFor(mentor.id) });
  const startsAt = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000);
  const appointment = await db.appointment.create({
    data: {
      mentorId: mentor.id,
      menteeId: student.id,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 30 * 60 * 1000),
      mode: 'ONLINE',
      status: 'REQUESTED',
      menteeNote: 'Staj başvurusu öncesi özgeçmişimi konuşmak istiyorum.',
      expiresAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
    },
  });
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, 'alumniMentor');
    await page.goto('/', { waitUntil: 'networkidle' });
    const bottom = page.getByRole('navigation', { name: 'Ana gezinme' });
    const aboveNav = async (box: { y: number; height: number }) =>
      expect(box.y + box.height).toBeLessThanOrEqual((await bottom.boundingBox())!.y);

    // 1. dokunuş: kart satırı. Kaydırmadan görünür.
    const row = page
      .getByRole('region', { name: 'Yanıtını bekleyen 1 istek' })
      .locator(`a[href="/randevular/${appointment.id}"]`);
    await expect(row).toBeInViewport({ ratio: 1 });
    await aboveNav((await row.boundingBox())!);
    await row.click();
    await expect(page).toHaveURL(new RegExp(`/randevular/${appointment.id}$`));
    await expect(page.locator('article[data-hydrated="true"]')).toBeVisible();

    // 2. dokunuş: "Onayla" alt çubukta, kaydırmadan.
    const confirm = page.getByRole('button', { name: 'Onayla', exact: true });
    await expect(confirm).toBeInViewport({ ratio: 1 });
    await aboveNav((await confirm.boundingBox())!);
    await confirm.click();
    await expect(page.getByText('İşlem kaydedildi.')).toBeVisible();
    await expect
      .poll(
        async () => (await db.appointment.findUnique({ where: { id: appointment.id } }))?.status,
      )
      .toBe('CONFIRMED');

    // Eylem sonrası yenileme bitmeden sayfa değiştirilmez: yarıda kesilen yenileme tam sayfa gezintisine düşer (WebKit).
    await expect(confirm).toHaveCount(0);

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('region', { name: 'Sıradaki randevun' })).toBeVisible();
  } finally {
    await db.appointment.delete({ where: { id: appointment.id } });
  }
});

test('mezun: saati yoksa uyarılır, ana sayfadan üç dokunuşla saat açar', async ({ page }) => {
  test.setTimeout(90_000);
  const mentor = await user(mentorEmail);
  await db.appointment.deleteMany({ where: openFor(mentor.id) });
  const rules = await db.availabilityRule.findMany({ where: { mentorId: mentor.id } });
  await db.availabilityRule.deleteMany({ where: { mentorId: mentor.id } });
  // Ayar satırı da yok: kaydın mentoru listeye çıkaracağı bildirim bu yolda görünür.
  const profile = await db.mentorProfile.findUnique({ where: { userId: mentor.id } });
  await db.mentorProfile.deleteMany({ where: { userId: mentor.id } });
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, 'alumniMentor');
    await page.goto('/', { waitUntil: 'networkidle' });
    const card = page.getByRole('region', { name: 'Uygun saatin yok' });
    await expect(card).toContainText('Öğrenciler sana randevu isteyemiyor.');

    // 1: ayarların haftalık saatler bölümü.
    await card.getByRole('link', { name: 'Uygun saatlerini aç' }).click();
    await expect(page).toHaveURL(/\/mentor\/ayarlar#haftalik$/);
    const save = page.getByRole('button', { name: 'Haftalık saatleri kaydet' });
    await waitForFormReady(save);
    // 2: hazır saat, kaydırmadan.
    const preset = page.getByRole('button', { name: 'Hafta içi 18.00–20.00' });
    await expect(preset).toBeInViewport({ ratio: 1 });
    await preset.click();
    await expect(page.getByText('Saatler eklendi. Kaydetmeyi unutma.')).toBeVisible();
    // 3: sabit çubuktaki kaydet; sonucu söyleyen bildirim hemen üstünde, kaydırmadan.
    await expect(save).toBeInViewport({ ratio: 1 });
    const notice = page.getByText(/İstediğin an Mentorluk ayarlarından kapatabilirsin/);
    await expect(notice).toBeInViewport({ ratio: 1 });
    const [noticeBox, saveBox] = [(await notice.boundingBox())!, (await save.boundingBox())!];
    expect(noticeBox.y + noticeBox.height).toBeLessThanOrEqual(saveBox.y);
    expect(saveBox.y - (noticeBox.y + noticeBox.height)).toBeLessThan(24);
    await save.click();
    await expect(page.getByText('Kaydedildi.', { exact: true })).toBeVisible();
    expect(await db.availabilityRule.count({ where: { mentorId: mentor.id } })).toBe(5);
    await expect(notice).toHaveCount(0);
    expect(
      (await db.mentorProfile.findUnique({ where: { userId: mentor.id } }))?.companyRankingVisible,
    ).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByText('Öğrenciler sana randevu isteyemiyor.')).toHaveCount(0);
  } finally {
    await db.availabilityRule.deleteMany({ where: { mentorId: mentor.id } });
    if (rules.length) await db.availabilityRule.createMany({ data: rules });
    await db.mentorProfile.deleteMany({ where: { userId: mentor.id } });
    if (profile) await db.mentorProfile.create({ data: profile });
  }
});
