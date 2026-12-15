import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';
import { seedUserId } from '../../prisma/seed-accounts';
import { expect, test, type Page } from './fixture';
import { loginAs } from './login';

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
const studentId = seedUserId('student');
const mentorId = seedUserId('alumniMentor');
const block = { blockerId: mentorId, blockedId: studentId };
test.afterAll(() => db.$disconnect());

async function capture(page: Page, state: string, project: string) {
  const folder = process.env.REQUEST_BLOCK_EVIDENCE_DIR;
  if (!folder) return;
  mkdirSync(join(folder, project), { recursive: true });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 664 : 900 });
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      await page.screenshot({
        path: join(folder, project, `${state}-${width}-${colorScheme}.png`),
      });
    }
  }
  await page.setViewportSize({ width: 390, height: 664 });
}

test('profil istekleri engelde kalkar, engel kalkınca geri gelir', async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 664 });
  await loginAs(page, 'student');
  await db.messageBlock.deleteMany({ where: block });
  const profile = `/uye/${mentorId}`;
  const message = page.getByRole('link', { name: /kişisine mesaj gönder/i });
  const contact = page.getByRole('link', { name: 'İletişim iste', exact: true });
  const appointment = page.getByRole('link', { name: 'Randevu iste', exact: true });
  const cvReview = page.getByRole('button', { name: 'CV incelemesi iste', exact: true });
  await page.goto(profile);
  await expect(message).toBeInViewport({ ratio: 1 });
  const [messageRect, navRect] = await Promise.all([
    message.boundingBox(),
    page.locator('[data-bottom-nav]').boundingBox(),
  ]);
  expect(messageRect!.y + messageRect!.height).toBeLessThanOrEqual(navRect!.y);
  await expect(contact).toBeVisible();
  await expect(appointment).toBeVisible();
  await expect(cvReview).toBeVisible();
  await expect(page.getByText(/iletişim isteğiyle e-posta veya telefon paylaşımı/)).toBeVisible();
  await capture(page, 'engel-yok', info.project.name);

  await db.messageBlock.create({ data: block });
  try {
    await page.reload();
    for (const control of [message, contact, appointment, cvReview])
      await expect(control).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Mert Yıldız' })).toBeVisible();
    await capture(page, 'engel-var', info.project.name);

    const booking = await page.goto(`/randevu-al/${mentorId}`);
    expect(booking?.status()).toBe(404);
  } finally {
    await db.messageBlock.deleteMany({ where: block });
  }
  await page.goto(profile);
  for (const control of [message, contact, appointment, cvReview])
    await expect(control).toBeVisible();
});
