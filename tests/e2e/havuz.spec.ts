import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';
import { expect, test } from './fixture';
import { loginAs } from './login';
import { waitForHydratedForm } from './hydration';

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
test.afterAll(() => db.$disconnect());

test('Havuz gönderisi bekler, başka üyeye gizlidir; yayından sonra cevap ve seçim yapılır', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const text = 'Kütüphane akşam saat kaçta kapanıyor?';
  const answerText = 'Akşam saatlerinde kütüphane duyurularına bakabilirsin.';
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, 'student');
  await page.goto('/havuz/sor');
  await waitForHydratedForm(page, 'Soruyu gönder');
  const formEvidence = process.env.HAVUZ_EVIDENCE_DIR;
  if (formEvidence) {
    mkdirSync(formEvidence, { recursive: true });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({
        path: join(formEvidence, `havuz-form-${width}.png`),
        fullPage: true,
      });
    }
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await page.getByRole('textbox', { name: /Sorun/ }).fill(text);
  await page.getByRole('button', { name: 'Soruyu gönder' }).click();
  await expect(page.getByRole('heading', { name: text })).toBeVisible();
  await expect(page.getByText('15 dakika içinde yayında')).toBeVisible();
  const question = await db.havuzQuestion.findFirstOrThrow({ where: { text } });
  const peerContext = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  try {
    const peer = await peerContext.newPage();
    await loginAs(peer, 'academic');
    const hidden = await peer.goto(`/havuz/${question.id}`);
    expect(hidden?.status()).toBe(404);
    expect(await peer.content()).not.toContain(text);
    const now = new Date();
    const old = new Date(now.getTime() - 16 * 60_000);
    await db.havuzQuestion.update({
      where: { id: question.id },
      data: { createdAt: old, visibleAt: now, publishedAt: now, status: 'PUBLISHED' },
    });
    await peer.goto('/havuz');
    await expect(peer.getByRole('link', { name: text })).toBeVisible();
    const evidence = process.env.HAVUZ_EVIDENCE_DIR;
    if (evidence) {
      mkdirSync(evidence, { recursive: true });
      for (const width of [390, 1440]) {
        await peer.setViewportSize({ width, height: 900 });
        await peer.screenshot({ path: join(evidence, `havuz-liste-${width}.png`), fullPage: true });
      }
    }
    await peer.goto(`/havuz/${question.id}`);
    await waitForHydratedForm(peer, 'Cevabı gönder');
    await peer.getByRole('textbox', { name: /Cevabın/ }).fill(answerText);
    await peer.getByRole('button', { name: 'Cevabı gönder' }).click();
    await expect(peer.getByText(answerText)).toBeVisible();
    await expect(peer.getByText('15 dakika içinde yayında')).toBeVisible();
    const answer = await db.havuzAnswer.findFirstOrThrow({
      where: { questionId: question.id, text: answerText },
    });
    await page.reload();
    await expect(page.getByText(answerText)).toHaveCount(0);
    const later = new Date();
    await db.havuzAnswer.update({
      where: { id: answer.id },
      data: {
        createdAt: new Date(later.getTime() - 16 * 60_000),
        visibleAt: later,
        publishedAt: later,
        status: 'PUBLISHED',
      },
    });
    await page.reload();
    await expect(page.getByText(answerText)).toBeVisible();
    const selectBest = page.getByRole('button', { name: /^En iyi cevap seç:/ });
    await expect(selectBest.locator('xpath=ancestor::div[@data-hydrated][1]')).toHaveAttribute(
      'data-hydrated',
      'true',
    );
    await selectBest.click();
    await expect(page.getByText('En iyi cevap', { exact: true })).toBeVisible();
    if (evidence)
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.screenshot({ path: join(evidence, `havuz-detay-${width}.png`), fullPage: true });
      }
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  } finally {
    await peerContext.close();
  }
});

test('SSS arşivinde eski soran ve cevaplayan HTML ve RSC yanıtına girmez', async ({ page }) => {
  test.setTimeout(120_000);
  await loginAs(page, 'student');
  const student = await db.user.findUniqueOrThrow({
    where: { email: 'student@test.mezunportal.local' },
    select: {
      memberships: {
        where: { endedAt: null, verificationStatus: 'VERIFIED' },
        select: { departmentId: true },
        take: 1,
      },
    },
  });
  const departmentId = student.memberships[0]!.departmentId;
  const author = await db.user.create({
    data: { name: 'ARSIVSORAN575', email: 'arsiv-soran-575@test.mezunportal.local' },
  });
  const mentor = await db.user.create({
    data: { name: 'ARSIVCEVAPLAYAN575', email: 'arsiv-cevaplayan-575@test.mezunportal.local' },
  });
  const request = await db.faqRequest.create({
    data: {
      askerId: author.id,
      departmentIdAtWrite: departmentId,
      question: 'Arşivdeki sentetik soru nedir?',
      status: 'PUBLISHED',
      decidedAt: new Date(),
    },
  });
  await db.faqAnswer.create({
    data: {
      requestId: request.id,
      mentorId: mentor.id,
      body: 'Arşivdeki sentetik cevap budur.',
      isSelected: true,
    },
  });
  const old = await db.faqItem.create({
    data: {
      sourceRequestId: request.id,
      departmentIdAtWrite: departmentId,
      question: 'Arşivdeki sentetik soru nedir?',
      answer: 'Arşivdeki sentetik cevap budur.',
    },
  });
  const published = new Date();
  await db.havuzQuestion.create({
    data: {
      id: old.id,
      departmentIdAtWrite: departmentId,
      text: old.question,
      status: 'PUBLISHED',
      visibleAt: published,
      publishedAt: published,
      isArchive: true,
    },
  });
  await db.havuzAnswer.create({
    data: {
      id: old.id,
      questionId: old.id,
      departmentIdAtWrite: departmentId,
      text: old.answer,
      status: 'PUBLISHED',
      visibleAt: published,
      publishedAt: published,
      isArchive: true,
      isSelected: true,
    },
  });
  const html = await page.request.get(`/havuz/${old.id}`);
  const rsc = await page.request.get(`/havuz/${old.id}`, { headers: { RSC: '1' } });
  expect(html.status()).toBe(200);
  expect(rsc.status()).toBe(200);
  for (const body of [await html.text(), await rsc.text()]) {
    for (const secret of ['ARSIVSORAN575', 'ARSIVCEVAPLAYAN575', author.id, mentor.id])
      expect(body).not.toContain(secret);
  }
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/havuz');
  const archiveLink = page.getByRole('link', { name: old.question, exact: true });
  await expect(archiveLink).toBeVisible();
  expect((await archiveLink.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await archiveLink.click();
  await expect(page.getByText('SSS arşivi').first()).toBeVisible();
  const redirect = await page.request.get(`/sss/${old.id}`, { maxRedirects: 0 });
  expect(redirect.status()).toBe(308);
  expect(new URL(redirect.headers().location!, page.url()).pathname).toBe(`/havuz/${old.id}`);
  const indexRedirect = await page.request.get('/sss', { maxRedirects: 0 });
  expect(indexRedirect.status()).toBe(308);
  expect(new URL(indexRedirect.headers().location!, page.url()).pathname).toBe('/havuz');
});

test('toplu çağrı sözcüklü soru yalnız bölüm yöneticisi onayından sonra görünür', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const text = 'MEYDANDA öğrenci kulübü standı var mı?';
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, 'student');
  await page.goto('/havuz/sor');
  await waitForHydratedForm(page, 'Soruyu gönder');
  await page.getByRole('textbox', { name: /Sorun/ }).fill(text);
  await page.getByRole('button', { name: 'Soruyu gönder' }).click();
  await expect(page.getByText('Gönderin incelemeye alındı')).toBeVisible();
  const question = await db.havuzQuestion.findFirstOrThrow({ where: { text } });
  const now = new Date();
  await db.havuzQuestion.update({
    where: { id: question.id },
    data: { createdAt: new Date(now.getTime() - 16 * 60_000), visibleAt: now },
  });
  const adminContext = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  try {
    const admin = await adminContext.newPage();
    await loginAs(admin, 'departmentAdmin');
    await admin.goto('/yonetim/havuz');
    const row = admin.locator('li').filter({ hasText: text });
    await expect(row).toBeVisible();
    const evidence = process.env.HAVUZ_EVIDENCE_DIR;
    if (evidence)
      for (const width of [390, 1440]) {
        await admin.setViewportSize({ width, height: 900 });
        await admin.screenshot({
          path: join(evidence, `havuz-yonetim-${width}.png`),
          fullPage: true,
        });
      }
    await expect(row.locator('xpath=ancestor::section[@data-hydrated][1]')).toHaveAttribute(
      'data-hydrated',
      'true',
    );
    await row.getByRole('button', { name: /^Yayımla:/ }).click();
    await expect(row).toHaveCount(0);
    await expect
      .poll(
        async () =>
          (await db.havuzQuestion.findUniqueOrThrow({ where: { id: question.id } })).status,
      )
      .toBe('PUBLISHED');
    await page.reload();
    await expect(page.getByRole('heading', { name: text })).toBeVisible();
    await expect(page.getByText('Gönderin incelemeye alındı')).toHaveCount(0);
  } finally {
    await adminContext.close();
  }
});

test('cevaplar 50’şer sayfalanır, kendi bekleyen cevap her sayfada görünür', async ({ page }) => {
  test.setTimeout(120_000);
  const student = await db.user.findUniqueOrThrow({
    where: { email: 'student@test.mezunportal.local' },
    include: { memberships: { where: { endedAt: null, verificationStatus: 'VERIFIED' }, take: 1 } },
  });
  const academic = await db.user.findUniqueOrThrow({
    where: { email: 'academic@test.mezunportal.local' },
  });
  const departmentId = student.memberships[0]!.departmentId;
  const old = new Date(Date.now() - 60 * 60_000);
  const visible = new Date(old.getTime() + 20 * 60_000);
  const question = await db.havuzQuestion.create({
    data: {
      authorId: student.id,
      authorRole: 'STUDENT',
      departmentIdAtWrite: departmentId,
      text: 'Sayfalı cevaplar nasıl gösterilir?',
      status: 'PUBLISHED',
      createdAt: old,
      visibleAt: visible,
      publishedAt: visible,
    },
  });
  try {
    await db.havuzAnswer.createMany({
      data: Array.from({ length: 51 }, (_, index) => ({
        questionId: question.id,
        authorId: academic.id,
        authorRole: 'ACADEMIC' as const,
        departmentIdAtWrite: departmentId,
        text: `Sayfalı cevap ${String(index).padStart(2, '0')}`,
        status: 'PUBLISHED' as const,
        createdAt: new Date(old.getTime() + index * 1000),
        visibleAt: visible,
        publishedAt: visible,
      })),
    });
    await db.havuzAnswer.create({
      data: {
        questionId: question.id,
        authorId: student.id,
        authorRole: 'STUDENT',
        departmentIdAtWrite: departmentId,
        text: 'Bu benim bekleyen cevabım.',
        status: 'WAITING',
        visibleAt: new Date(Date.now() + 16 * 60_000),
      },
    });
    await loginAs(page, 'student');
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/havuz/${question.id}`);
      await expect(page.getByText('Sayfalı cevap 00')).toBeVisible();
      await expect(page.getByText('Sayfalı cevap 50')).toHaveCount(0);
      await expect(page.getByText('Bu benim bekleyen cevabım.')).toHaveCount(1);
      await expect(page.getByRole('heading', { name: 'Senin cevapların' })).toBeVisible();
      const more = page.getByRole('link', { name: 'Daha fazla cevap' });
      await more.scrollIntoViewIfNeeded();
      await expect(more).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      if (process.env.HAVUZ_EVIDENCE_DIR) {
        mkdirSync(process.env.HAVUZ_EVIDENCE_DIR, { recursive: true });
        await page.screenshot({
          path: join(process.env.HAVUZ_EVIDENCE_DIR, `havuz-cevaplar-${width}.png`),
        });
      }
      await more.click();
      await expect(page.getByText('Sayfalı cevap 50')).toBeVisible();
      await expect(page.getByText('Sayfalı cevap 00')).toHaveCount(0);
      await expect(page.getByText('Bu benim bekleyen cevabım.')).toHaveCount(1);
      await expect(page.getByRole('link', { name: 'İlk cevaplara dön' })).toBeVisible();
    }
  } finally {
    await db.havuzQuestion.deleteMany({ where: { id: question.id } });
  }
});
