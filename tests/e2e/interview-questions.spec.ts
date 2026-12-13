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

test('eski mülakat adresi filtreleri koruyarak 308 ile yeni adrese gider', async ({ request }) => {
  for (const query of ['', '?q=veri+analizi&companyId=ornek&sectorId=sektor&page=2']) {
    const response = await request.get(`/mulakat-sorulari${query}`, { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    const destination = new URL(response.headers().location!, process.env.APP_URL);
    expect(destination.origin).toBe(new URL(process.env.APP_URL!).origin);
    expect(destination.pathname).toBe('/mulakat-tuyolari');
    expect([...destination.searchParams]).toEqual([...new URLSearchParams(query)]);
  }
});

test('tek yazarlı tüyo, şirket sekmesi ve HTML/RSC gövdesi', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  const [student, author, moderator] = await Promise.all(
    [TEST_PERSONAS.student, TEST_PERSONAS.alumniMentor, TEST_PERSONAS.systemAdmin].map((persona) =>
      db.user.findUniqueOrThrow({ where: { email: persona.email } }),
    ),
  );
  const membership = await db.membership.findFirstOrThrow({
    where: { userId: student!.id, verificationStatus: 'VERIFIED', endedAt: null },
  });
  const key = randomUUID().slice(0, 8);
  const company = await db.company.create({
    data: {
      name: 'Örnek Veri Atölyesi',
      normalizedName: `veri atölyesi ${key}`,
      aliases: [],
    },
    select: { id: true, name: true },
  });
  // Tarayıcı ağ API'si Flight metninin kodlamasını farklı yorumlayabilir. Gövde bekçileri ASCII kullanır.
  const tip = 'SQL sorgunu bir tablo ile anlat.';
  const authorName = 'Kaan Demir';
  const privateTip = 'SQL taslak verisini sonra tamamla.';
  const image = 'https://images.example.invalid/tuyo-yazari-portre';
  try {
    await db.user.update({ where: { id: author!.id }, data: { image, name: authorName } });
    const source = {
      authorId: author!.id,
      departmentIdAtWrite: membership.departmentId,
      companyId: company.id,
      organizationName: company.name,
      type: 'INTERNSHIP' as const,
      whatLearned: 'Öğrendim',
      advice: 'Çalışın',
      isAnonymous: false,
    };
    const published = await db.experience.create({
      data: {
        ...source,
        termYear: 2025,
        termSeason: 'SUMMER',
        durationWeeks: 8,
        pay: 'PAID',
        applicationChannel: 'REFERRAL',
        status: 'PUBLISHED',
        moderatedAt: new Date(),
        moderatedById: moderator!.id,
        publishedAt: new Date(),
        interviewQuestions: [tip, `Yazara ulaşmak için ${authorName} ile konuş.`, image],
      },
    });
    await db.experience.create({ data: { ...source, interviewQuestions: [privateTip] } });
    await loginAs(page, 'student');
    await page.goto('/mulakat-tuyolari');
    await expect(page.getByRole('heading', { level: 1, name: 'Mülakat tüyoları' })).toBeVisible();
    await page.getByLabel('Şirket', { exact: true }).selectOption(company.id);
    await page.getByLabel('Tüyolarda ara').fill('SQL');
    await page.getByRole('button', { name: 'Tüyoları göster' }).click();
    await expect(page.getByText(tip)).toBeVisible();
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.screenshot({ path: testInfo.outputPath(`tuyolar-${width}.png`), fullPage: true });
    }
    const assertPrivate = (body: string) => {
      expect(body.includes(tip)).toBe(true);
      for (const marker of [published.id, author!.id, authorName, author!.email, image, privateTip])
        expect(body.includes(marker)).toBe(false);
    };
    for (const [headers, contentType] of [
      [{}, 'text/html'],
      [{ RSC: '1' }, 'text/x-component'],
    ] as const) {
      const response = await page.request.get(`/mulakat-tuyolari?companyId=${company.id}`, {
        headers,
      });
      expect(response.ok()).toBe(true);
      expect(response.headers()['content-type']).toContain(contentType);
      assertPrivate(await response.text());
    }

    await page.setViewportSize({ width: 390, height: 844 });
    const companyPage = await page.goto(`/sirketler/${company.id}`, { waitUntil: 'networkidle' });
    expect((await companyPage!.text()).includes(tip)).toBe(false);
    await expect(page.getByText(authorName, { exact: true })).toBeVisible();
    const [tipsResponse] = await Promise.all([
      page.waitForResponse((response) => {
        const request = response.request();
        return Boolean(
          request.headers()['next-action'] && request.postData()?.includes(company.id),
        );
      }),
      page.getByRole('tab', { name: 'Mülakat tüyoları' }).click(),
    ]);
    expect(tipsResponse.ok()).toBe(true);
    expect(tipsResponse.headers()['content-type']).toContain('text/x-component');
    await expect(page.getByText(tip)).toBeVisible();
    assertPrivate(await tipsResponse.text());
    await expect(page.getByText(authorName, { exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  } finally {
    await db.user.update({
      where: { id: author!.id },
      data: { image: author!.image, name: author!.name },
    });
    await db.experience.deleteMany({ where: { companyId: company.id } });
    await db.company.deleteMany({ where: { id: company.id } });
  }
});
