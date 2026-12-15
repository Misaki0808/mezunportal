import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';
import { seedUserId } from '../../prisma/seed-accounts';
import { expect, test, type Page } from './fixture';
import { waitForFormReady } from './hydration';
import { loginAs } from './login';

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

test('679 · kapanış bildirimi kayıtlı kapalı ilana gider ve kayıt kaldırılabilir', async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  const posting = await db.jobPosting.findFirstOrThrow({
    where: { status: 'PUBLISHED', applyMethod: 'URL' },
    orderBy: { id: 'asc' },
    select: { id: true, title: true, organizationName: true },
  });
  const userId = seedUserId('student');
  const refId = `closed:${posting.id}`;
  const kind = 'jobPostingInterest';
  const key = `${kind}:${refId}:${userId}`;
  const savedWhere = { userId, jobPostingId: posting.id };
  const endedAt = new Date();
  await page.setViewportSize({ width: 360, height: 780 });
  await loginAs(page, 'student');
  try {
    await db.savedJobPosting.create({ data: savedWhere });
    await db.jobPosting.update({
      where: { id: posting.id },
      data: { status: 'CLOSED', endedAt },
    });
    await db.inAppNotification.create({ data: { userId, kind, refId, key } });
    await page.goto('/bildirimler');
    await page.getByRole('link', { name: /İlgilendiğin 1 ilan kapandı/ }).click();
    await expect(page).toHaveURL(`/ilanlar?kaydedilen=1&ilan=${posting.id}`);
    const card = page.getByRole('article').filter({
      has: page.getByRole('heading', { name: posting.title!, exact: true }),
    });
    await expect(card).toBeFocused();
    await expect(card.getByText('Kapandı', { exact: true })).toBeVisible();
    await expect(card.getByText(posting.organizationName!, { exact: true })).toBeVisible();
    await expect(card.locator('time')).toBeVisible();
    await expect(card.getByRole('link')).toHaveCount(0);
    const remove = card.getByRole('button', { name: `${posting.title} ilanını kaldır` });
    await expect(card.getByRole('button')).toHaveCount(1);
    await waitForFormReady(remove);
    await capture(page, info.project.name, 'kaydedilen-kapandi');
    await remove.click();
    await expect(card).toHaveCount(0);
    await expect(page.getByText('Henüz kaydettiğin ilan yok')).toBeVisible();
    expect(await db.savedJobPosting.count({ where: savedWhere })).toBe(0);
  } finally {
    await db.inAppNotification.deleteMany({ where: { key } });
    await db.savedJobPosting.deleteMany({ where: savedWhere });
    await db.jobPosting.update({
      where: { id: posting.id },
      data: { status: 'PUBLISHED', endedAt: null },
    });
  }
});
test.afterAll(() => db.$disconnect());

async function capture(page: Page, project: string, label: string) {
  const directory = process.env.SAVED_POSTING_EVIDENCE_DIR;
  if (!directory) return;
  const original = page.viewportSize()!;
  try {
    for (const { width, height } of [
      { width: 390, height: 844 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize({ width, height });
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme });
        await page.screenshot({
          path: join(directory, project, `${label}-${width}-${colorScheme}.png`),
          scale: 'css',
        });
      }
    }
  } finally {
    await page.setViewportSize(original);
    await page.emulateMedia({ colorScheme: 'light' });
  }
}

test('679 · ilanı listeden tek tıkla kaydet, Kaydettiklerim’i gör, ayrıntıdan kaldır', async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  const posting = await db.jobPosting.findFirstOrThrow({
    where: { status: 'PUBLISHED', applyMethod: 'URL' },
    orderBy: { id: 'asc' },
    select: { id: true, title: true },
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, 'student');
  const params = new URLSearchParams({ tur: 'disaridan', q: posting.title! });
  const listing = `/ilanlar?${params}`;
  await page.goto(listing);
  const savedTab = page.getByRole('link', { name: 'Kaydettiklerim' });
  const viewerId = seedUserId('student');
  await expect(savedTab).toBeInViewport({ ratio: 1 });
  expect((await savedTab.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await savedTab.click();
  await expect(page.getByText('Henüz kaydettiğin ilan yok')).toBeVisible();
  await capture(page, info.project.name, 'kaydedilen-bos');

  await page.goto(listing);
  const card = page.getByRole('article').filter({
    has: page.getByRole('heading', { name: posting.title!, exact: true }),
  });
  const save = card.getByRole('button', { name: `${posting.title} ilanını kaydet` });
  await waitForFormReady(save);
  await expect(save).toBeInViewport({ ratio: 1 });
  expect((await save.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(save).toHaveAttribute('aria-pressed', 'false');
  await capture(page, info.project.name, 'kart');
  const savedCount = () =>
    db.savedJobPosting.count({
      where: { userId: viewerId, jobPostingId: posting.id },
    });
  await page.setViewportSize({ width: 360, height: 780 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.setViewportSize({ width: 390, height: 844 });
  await save.click();
  await expect(save).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(savedCount).toBe(1);

  await savedTab.click();
  await expect(page.getByRole('heading', { name: 'Kaydettiklerim', level: 1 })).toBeVisible();
  await expect(card.getByText('Kaydedildi', { exact: true })).toBeVisible();
  await capture(page, info.project.name, 'kaydedilen-dolu');
  await card.getByRole('heading', { name: posting.title!, exact: true }).getByRole('link').click();
  const remove = page.getByRole('button', { name: `${posting.title} ilanını kaydet` });
  await waitForFormReady(remove);
  await expect(remove).toHaveAttribute('aria-pressed', 'true');
  await capture(page, info.project.name, 'ayrinti');
  await remove.click();
  await expect(remove).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(savedCount).toBe(0);
  await page.getByRole('link', { name: 'İlanlara dön' }).click();
  await expect(page).toHaveURL(/\/ilanlar\?kaydedilen=1$/);
  await expect(page.getByText('Henüz kaydettiğin ilan yok')).toBeVisible();

  // İşin olay oluşturması DB testinde doğrulanır. Burada gerçek kutu ve tercih ekranı çizilir.
  const kind = 'jobPostingInterest';
  await db.inAppNotification.deleteMany({ where: { userId: viewerId, kind } });
  try {
    await db.inAppNotification.createMany({
      data: [`deadline:${posting.id}`, 'closed:onceki-ilan'].map((refId) => ({
        userId: viewerId,
        kind,
        refId,
        key: `${kind}:${refId}:${viewerId}`,
      })),
    });
    await page.goto('/bildirimler');
    const group = page.getByRole('link', {
      name: /İlgilendiğin 1 ilanın son başvurusuna 2 gün kaldı\. İlgilendiğin 1 ilan kapandı\./,
    });
    await expect(group).toHaveCount(1);
    await expect(group).toBeVisible();
    await capture(page, info.project.name, 'bildirim');
    await page.goto('/hesap/bildirimler');
    await expect(page.getByRole('switch', { name: 'Kaydettiğin ilanlar' })).toBeChecked();
  } finally {
    await db.inAppNotification.deleteMany({ where: { userId: viewerId, kind } });
  }
});
