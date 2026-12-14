import { waitForFormReady } from './hydration';
import { loginAs } from './login';
import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { expect, test } from './fixture';
import { PrismaClient } from '../../src/generated/prisma/client';
import { TEST_PERSONAS } from '../../prisma/seed-data';
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
test.afterAll(() => db.$disconnect());

test('şirketi takma adla bulur; anonim deneyim ve güvenli boş dönem görünür', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  const marker = randomUUID().slice(0, 8);
  const name = `Örnek Kariyer Teknoloji ${marker}`;
  const alias = `arama${marker}`;
  const student = await db.user.findUniqueOrThrow({
    where: { email: TEST_PERSONAS.student.email },
  });
  const moderator = await db.user.findUniqueOrThrow({
    where: { email: TEST_PERSONAS.systemAdmin.email },
  });
  const member = await db.membership.findFirstOrThrow({
    where: { userId: student.id, role: 'STUDENT', verificationStatus: 'VERIFIED', endedAt: null },
  });
  const company = await db.company.create({
    data: { name, normalizedName: name.toLowerCase(), aliases: [alias] },
    select: { id: true },
  });
  try {
    await db.experience.create({
      data: {
        authorId: student.id,
        departmentIdAtWrite: member.departmentId,
        companyId: company.id,
        organizationName: name,
        type: 'INTERNSHIP',
        durationWeeks: 8,
        pay: 'PAID',
        applicationChannel: 'REFERRAL',
        status: 'PUBLISHED',
        publishedAt: new Date(),
        moderatedById: moderator.id,
        moderatedAt: new Date(),
        isAnonymous: true,
        termYear: 2025,
        termSeason: 'SUMMER',
        whatLearned: 'Takım çalışmasını öğrendim.',
        advice: 'Sorular sormaktan çekinme.',
      },
      select: { id: true },
    });
    await loginAs(page, 'student');
    await page.goto('/sirketler');
    await page.getByLabel('Şirket adı veya takma adı').fill(alias);
    await page.getByRole('button', { name: 'Ara', exact: true }).click();
    await page.getByRole('link', { name: new RegExp(name) }).click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.getByRole('tab', { name: 'Deneyimler' })).toBeInViewport();
    await expect(page.getByText('Anonim', { exact: true })).toBeVisible();
    expect(await page.content()).not.toContain(student.id);
    const applications = page.getByRole('tab', { name: 'Başvuru' });
    expect(
      await applications.evaluate((tab) => {
        const rect = tab.getBoundingClientRect();
        const container = tab.closest('[role=tablist]')!.getBoundingClientRect();
        return (
          rect.left >= container.left && rect.right <= container.right && rect.right <= innerWidth
        );
      }),
    ).toBe(true);
    await waitForFormReady(applications);
    await applications.click();
    await expect(
      page.getByRole('heading', { name: 'Başvuru dönemleri', exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Henüz yeterli veri yok')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.goto(`/sirketler/${company.id}`);
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.getByRole('tab', { name: 'Deneyimler' })).toBeInViewport();
  } finally {
    await db.experience.deleteMany({ where: { companyId: company.id } });
    await db.company.deleteMany({ where: { id: company.id } });
  }
});

test('dar şirkette sekmeler tam görünür ve kaydırma seçimi değiştirmez', async ({ page }) => {
  const company = await db.company.findFirstOrThrow({
    where: { name: 'Örnek Yazılım A.Ş.' },
    select: { id: true },
  });
  await loginAs(page, 'student');
  for (const width of [360, 390, 610]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`/sirketler/${company.id}`, { waitUntil: 'networkidle' });
    const strip = page.getByRole('tablist');
    const experiences = strip.getByRole('tab', { name: 'Deneyimler', exact: true });
    const mentors = strip.getByRole('tab', { name: 'Mentorlar', exact: true });
    const interviews = strip.getByRole('tab', { name: 'Mülakat tüyoları', exact: true });
    const fullyVisible = (element: Element) => {
      const rail = element.closest('[role=tablist]')!.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      return box.left >= rail.left - 1 && box.right <= rail.right + 1;
    };

    await expect(experiences).toHaveAttribute('aria-selected', 'true');
    expect(await mentors.evaluate(fullyVisible)).toBe(true);
    expect(
      await strip.evaluate((element) => {
        const rail = element.getBoundingClientRect();
        return Array.from(element.querySelectorAll('[role=tab]')).every((tab) => {
          const box = tab.getBoundingClientRect();
          const visible = Math.min(box.right, rail.right) - Math.max(box.left, rail.left);
          return visible <= 1 || visible >= box.width - 1;
        });
      }),
    ).toBe(true);
    const next = page.locator('[data-tabs-scroll=end]');
    await expect(next).toBeVisible();
    await expect(strip.locator('..').locator('[data-tabs-fade=end]')).toBeVisible();
    await next.click();
    await expect.poll(() => interviews.evaluate(fullyVisible)).toBe(true);
    await expect(experiences).toHaveAttribute('aria-selected', 'true');

    await interviews.click();
    await expect(interviews).toBeFocused();
    await expect(interviews).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel', { name: 'Mülakat tüyoları' })).toBeVisible();
    const top = await page.evaluate(() => window.scrollY);
    await page.keyboard.press('Home');
    await expect(experiences).toBeFocused();
    await expect(experiences).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => experiences.evaluate(fullyVisible)).toBe(true);
    expect(await page.evaluate(() => window.scrollY)).toBe(top);
  }
});

test('dar şirket paneli hidrasyonda yer değiştirmez ve Tab doğrudan panele gider', async ({
  page,
  browser,
  baseURL,
}) => {
  const company = await db.company.findFirstOrThrow({
    where: { name: 'Örnek Yazılım A.Ş.' },
    select: { id: true },
  });
  const viewport = { width: 360, height: 780 };
  await page.setViewportSize(viewport);
  await loginAs(page, 'student');
  const context = await browser.newContext({
    baseURL,
    viewport,
    storageState: await page.context().storageState(),
  });

  try {
    // Next.js'in sunucudan akan HTML'i yerleştiren satır içi betiği çalışır; React hidrasyonu başlamaz.
    await context.route('**/_next/static/**/*.js*', (route) => route.abort());
    const server = await context.newPage();
    const path = `/sirketler/${company.id}`;
    await server.goto(path, { waitUntil: 'networkidle' });
    const staticPanel = server.getByRole('tabpanel', { name: 'Deneyimler' });
    await expect(staticPanel).toBeVisible();
    await expect(server.locator('[data-tabs-root]')).not.toHaveAttribute('data-hydrated', 'true');
    const first = (await staticPanel.boundingBox())!.y;

    await page.goto(path, { waitUntil: 'networkidle' });
    const next = page.getByRole('button', { name: 'Sonraki sekmeler' });
    await expect(next).toBeVisible();
    await expect(next).toHaveAttribute('tabindex', '-1');
    await expect(page.getByRole('button', { name: 'Önceki sekmeler' })).toHaveAttribute(
      'tabindex',
      '-1',
    );
    const panel = page.getByRole('tabpanel', { name: 'Deneyimler' });
    const hydrated = (await panel.boundingBox())!.y;
    expect(Math.abs(hydrated - first)).toBeLessThanOrEqual(1);

    await page.getByRole('tab', { name: 'Deneyimler', exact: true }).focus();
    await page.keyboard.press('Tab');
    await expect(panel).toBeFocused();
    console.info(`360 px şirket paneli: ilk çizim ${first} px, hidrasyon sonrası ${hydrated} px.`);
  } finally {
    await context.close();
  }
});
