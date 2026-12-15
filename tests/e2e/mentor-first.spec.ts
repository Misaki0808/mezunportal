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
const clearOpen = (menteeId: string) =>
  db.appointment.deleteMany({
    where: { menteeId, status: { in: ['REQUESTED', 'CONFIRMED'] } },
  });

test('öğrenci: ana sayfadan tek dokunuşla randevu formu; ortadaki "Mentor bul" dizine götürür', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await clearOpen((await user(studentEmail)).id);
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, 'student');
  await page.goto('/', { waitUntil: 'networkidle' });

  const bottom = page.getByRole('navigation', { name: 'Ana gezinme' });
  const request = page
    .getByRole('region', { name: 'Bir mentorla konuş' })
    .getByRole('link', { name: /^Randevu iste: / })
    .first();
  // Kaydırmadan görünür ve alt çubuğun üstündedir.
  await expect(request).toBeInViewport({ ratio: 1 });
  const nav = (await bottom.boundingBox())!;
  const button = (await request.boundingBox())!;
  expect(button.y + button.height).toBeLessThan(nav.y);
  // Çubuk uzarsa ilk ekrandaki liste kartları altında kalır.
  expect(nav.height).toBeLessThanOrEqual(64);

  const target = (await request.getAttribute('href'))!;
  expect(target).toMatch(/^\/randevu-al\//);
  await request.click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === target);
  await waitForFormReady(page.getByRole('radio', { name: /saatini seç/ }).first());
  // Satırda yazan saat formda seçili gelir; kalan tek dokunuş gönderimdir.
  await expect(page.getByRole('radio', { name: /saatini seç/, checked: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'İsteği gönder' })).toBeInViewport({ ratio: 1 });

  const find = bottom.getByRole('link', { name: 'Mentor bul' });
  await expect(find).toHaveAttribute('aria-current', 'page');
  await find.click();
  await expect(page).toHaveURL(/\/mentorlar$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('mezun: ortadaki "Randevular" bekleyen talep sayısını taşır ve gelen listesini açar', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const [mentor, student] = await Promise.all([user(mentorEmail), user(studentEmail)]);
  await db.appointment.deleteMany({
    where: { mentorId: mentor.id, status: { in: ['REQUESTED', 'CONFIRMED'] } },
  });
  await clearOpen(student.id);
  const startsAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  const appointment = await db.appointment.create({
    data: {
      mentorId: mentor.id,
      menteeId: student.id,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 30 * 60 * 1000),
      mode: 'ONLINE',
      status: 'REQUESTED',
      expiresAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
    },
  });
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, 'alumniMentor');
    await page.goto('/', { waitUntil: 'networkidle' });
    const appointments = page
      .getByRole('navigation', { name: 'Ana gezinme' })
      .getByRole('link', { name: 'Randevular, 1 talep yanıt bekliyor' });
    await appointments.click();
    await expect(page).toHaveURL(/\/randevular$/);
    await expect(page.getByRole('tab', { name: 'Gelen' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator(`a[href="/randevular/${appointment.id}"]`)).toBeVisible();
  } finally {
    await db.appointment.delete({ where: { id: appointment.id } });
  }
});
