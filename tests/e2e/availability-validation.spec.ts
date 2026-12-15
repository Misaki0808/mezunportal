import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';
import { TEST_PERSONAS } from '../../prisma/seed-data';
import { expect, test } from './fixture';
import { waitForFormReady } from './hydration';
import { loginAs } from './login';
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
test.afterAll(() => db.$disconnect());
test('geceyi aşan tek aralık reddi ve iki güne bölerek kaydetme', async ({ page }) => {
  test.setTimeout(60000);
  const mentor = await db.user.findUniqueOrThrow({
    where: { email: TEST_PERSONAS.alumniMentor.email },
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, 'alumniMentor');
  await page.goto('/mentor/ayarlar');
  // Hidratasyondan önce açılan gün anahtarı ve yazılan saatler React durumuna işlenmez (hidratasyonda tohum değerine döner).
  const wednesday = page.getByRole('switch', { name: 'Çarşamba günü müsait' });
  await waitForFormReady(wednesday);
  await wednesday.check();
  const wed = page.getByRole('group', { name: 'Çarşamba, 1. aralık' });
  await wed.getByLabel('Başlangıç').fill('23:00');
  await wed.getByLabel('Bitiş').fill('01:00');
  await page.getByRole('button', { name: 'Haftalık saatleri kaydet' }).click();
  const end = wed.getByLabel('Bitiş');
  await expect(wed.getByText(/Gece yarısını geçen saatler için iki aralık ekle/)).toBeVisible();
  await expect(end).toBeFocused();
  await expect(end).toHaveAttribute('aria-invalid', 'true');
  await expect(end).toHaveAccessibleDescription(/23:00–00:00 ve ertesi gün 00:00–01:00/);
  await expect(wed.getByLabel('Başlangıç')).not.toHaveAttribute('aria-invalid', 'true');
  const startBox = await wed.getByLabel('Başlangıç').boundingBox();
  const endBox = await end.boundingBox();
  expect(startBox).not.toBeNull();
  expect(endBox).not.toBeNull();
  expect(Math.abs(startBox!.x - endBox!.x)).toBeLessThanOrEqual(1);
  expect(endBox!.y).toBeGreaterThan(startBox!.y + startBox!.height);
  await wed.scrollIntoViewIfNeeded();
  if (process.env.AVAILABILITY_EVIDENCE) {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await wed.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: `${process.env.AVAILABILITY_EVIDENCE}/musaitlik-${width}.png`,
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  }
  await wed.getByLabel('Bitiş').fill('00:00');
  await page.getByRole('switch', { name: 'Perşembe günü müsait' }).check();
  const thu = page.getByRole('group', { name: 'Perşembe, 1. aralık' });
  await thu.getByLabel('Başlangıç').fill('00:00');
  await thu.getByLabel('Bitiş').fill('01:00');
  await page.getByRole('button', { name: 'Haftalık saatleri kaydet' }).click();
  await expect(page.getByText('Kaydedildi.')).toBeVisible();
  const rules = await db.availabilityRule.findMany({
    where: { mentorId: mentor.id, weekday: { in: [3, 4] } },
    select: { weekday: true, startMinute: true, endMinute: true },
  });
  expect(rules).toEqual(
    expect.arrayContaining([
      { weekday: 3, startMinute: 1380, endMinute: 1440 },
      { weekday: 4, startMinute: 0, endMinute: 60 },
    ]),
  );
});

test('390×664: kaydetme iletisi dokunulan düğmenin yanında, kaydırmadan görünür', async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 390, height: 664 });
  await loginAs(page, 'alumniMentor');
  await page.goto('/mentor/ayarlar');
  const general = page.getByRole('button', { name: 'Genel ayarları kaydet', exact: true });
  await waitForFormReady(general);
  const message = page.getByText('Kaydedildi.', { exact: true });
  // Ekranda olmak yetmez: sabit eylem çubuğu ya da alt gezinme üstünü örtmemeli.
  const uncovered = () =>
    message.evaluate((node) => {
      const box = node.getBoundingClientRect();
      return [box.top + 3, box.bottom - 3].every((y) =>
        node.contains(document.elementFromPoint(box.left + box.width / 2, y)),
      );
    });
  for (const name of ['Genel ayarları kaydet', 'Ara verme durumunu kaydet']) {
    const button = page.getByRole('button', { name, exact: true });
    // Düğme eylem çubuğunun hemen üstündeyken dokunulur: ileti altında açılır ve kaydırılmazsa çubuğun arkasında kalır.
    await button.evaluate((node) => {
      const bar = document.querySelector('[data-action-bar-frame]')!.getBoundingClientRect();
      window.scrollBy(0, node.getBoundingClientRect().bottom - bar.top + 4);
    });
    await button.click();
    await expect(message).toBeInViewport({ ratio: 1 });
    await expect.poll(uncovered).toBe(true);
    await expect(button).toBeInViewport({ ratio: 1 });
  }
  await page.getByRole('button', { name: 'Haftalık saatleri kaydet', exact: true }).click();
  await expect(page.locator('[data-action-bar]').getByText('Kaydedildi.')).toBeVisible();
  await expect.poll(uncovered).toBe(true);
  await expect(message).toHaveCount(1);
});
