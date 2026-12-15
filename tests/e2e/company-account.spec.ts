import { randomUUID } from 'node:crypto';
import { test, expect as baseExpect } from './fixture';
import { loginAs } from './login';
import { capturePostingEvidence, measureCompanyTheme } from './posting-evidence';
import { waitForHydratedForm } from './hydration';
import { startEmailWorker, stopEmailWorker } from './email-worker';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';
import { CURRENT_CONSENT_VERSIONS } from '../../src/contracts/privacy';

const expect = baseExpect.configure({ timeout: 20_000 });

test('firma başvurusu ve yönetici kararı, üye erişiminden ayrı çalışır', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  test.setTimeout(300_000);
  const worker = startEmailWorker();
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
  });
  const adminContext = await browser.newContext({ baseURL });
  const expectMessagingDenied = async (status: 'PENDING' | 'VERIFIED') => {
    await test.step(`${status}: firma mesaj gezinmesi, URL ve sayaç kapalı`, async () => {
      await expect(page.getByRole('link', { name: 'Mesajlar', exact: true })).toHaveCount(0);
      const response = await page.request.get('/api/mesajlar/okunmamis');
      expect(response.status()).toBe(403);
      expect(await response.json()).toEqual({ errorCode: 'AUTH_NOT_VERIFIED' });
      await page.goto('/mesajlar');
      await expect(
        page.getByRole('heading', { name: 'Üyeliğini doğrulaman gerekiyor', exact: true }),
      ).toBeVisible();
      await expect(page.locator('form')).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Mesajlar', exact: true })).toHaveCount(0);
    });
  };
  try {
    const email = `firma-${randomUUID()}@ornek-kurum.example`;
    const company = `Firma ${randomUUID()}`;
    const started = Date.now();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/giris?donus=%2Ffirma%2Fbasvuru');
    await waitForHydratedForm(page, 'Giriş bağlantısı gönder');
    await page.getByLabel('E-posta adresi').fill(email);
    await page.getByRole('button', { name: 'Giriş bağlantısı gönder' }).click();
    await expect(page).toHaveURL(/\/giris\/epostani-kontrol-et$/);
    let link: string | undefined;
    await expect
      .poll(
        async () => {
          const response = await fetch('http://127.0.0.1:8025/api/v1/messages?limit=100');
          const list = await response.json();
          const message = list.messages.find(
            (item: { To: { Address: string }[]; Created: string }) =>
              item.To.some((recipient) => recipient.Address.toLowerCase() === email) &&
              Date.parse(item.Created) >= started - 5000,
          );
          if (message) {
            const detail = await (
              await fetch(`http://127.0.0.1:8025/api/v1/message/${message.ID}`)
            ).json();
            link = (detail.Text as string)
              .match(/https?:\/\/[^\s<>]+/g)
              ?.find((url) => url.includes('/magic-link/verify'));
          }
          return Boolean(link);
        },
        { timeout: 30_000 },
      )
      .toBe(true);
    if (!link) throw new Error('Test bağlantısı bulunamadı.');
    const url = new URL(link);
    expect(['127.0.0.1', 'localhost']).toContain(url.hostname);
    expect(url.port).toBe(new URL(baseURL!).port);
    const verify = await context.request.get(link, { maxRedirects: 0 });
    expect(verify.status()).toBeGreaterThanOrEqual(300);
    expect(verify.status()).toBeLessThan(400);
    await page.goto('/firma/basvuru');
    if (new URL(page.url()).pathname === '/onay') {
      await waitForHydratedForm(page, 'Seçimlerimi kaydet');
      const boxes = page.getByRole('checkbox', { name: 'Okudum ve onaylıyorum.', exact: true });
      await boxes.nth(0).check();
      await boxes.nth(1).check();
      await page.getByRole('button', { name: 'Seçimlerimi kaydet' }).click();
      await expect(page).toHaveURL(/\/firma\/basvuru$/);
    }
    await waitForHydratedForm(page, 'Başvuruyu gönder');
    await expect(page.getByLabel('Firmadaki görevin')).toBeVisible();
    await page.getByLabel('Firma adı').fill(company);
    await page.getByLabel('Firmadaki görevin').fill('İnsan kaynakları');
    await page.getByLabel('Başvurulan bölüm').selectOption({ index: 1 });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: testInfo.outputPath(`basvuru-${width}.png`), fullPage: true });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    await page.getByRole('button', { name: 'Başvuruyu gönder' }).click();
    await expect(page.getByRole('heading', { name: 'Başvurun inceleniyor' })).toBeVisible();
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: testInfo.outputPath(`bekliyor-${width}.png`), fullPage: true });
    }
    await expectMessagingDenied('PENDING');
    await page.goto('/firma/mentorlar');
    await expect(page.getByText(/yetkin|yetki/i).first()).toBeVisible();
    const admin = await adminContext.newPage();
    await loginAs(admin, 'systemAdmin', { returnTo: '/yonetim/firma-basvurulari' });
    const card = admin
      .getByRole('listitem')
      .filter({ has: admin.getByRole('heading', { name: company }) });
    const adminConsent = admin.getByRole('checkbox', {
      name: 'Okudum ve onaylıyorum.',
      exact: true,
    });
    await expect(card.or(adminConsent.first())).toBeVisible();
    if (await adminConsent.first().isVisible()) {
      await waitForHydratedForm(admin, 'Seçimlerimi kaydet');
      await adminConsent.nth(0).check();
      await adminConsent.nth(1).check();
      await admin.getByRole('button', { name: 'Seçimlerimi kaydet' }).click();
    }
    await expect(card).toBeVisible();
    const maskedEmail = 'f***@o***.example';
    await expect(card.getByText(maskedEmail)).toBeVisible();
    for (const [headers, contentType] of [
      [{}, 'text/html'],
      [{ RSC: '1' }, 'text/x-component'],
    ] as const) {
      const response = await admin.request.get('/yonetim/firma-basvurulari', { headers });
      expect(response.ok()).toBe(true);
      expect(response.headers()['content-type']).toContain(contentType);
      const body = await response.text();
      expect(body.includes(maskedEmail)).toBe(true);
      expect(body.includes(email)).toBe(false);
    }
    for (const width of [390, 1440]) {
      await admin.setViewportSize({ width, height: 900 });
      await admin.screenshot({ path: testInfo.outputPath(`yonetim-${width}.png`), fullPage: true });
      expect(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    await card.getByLabel('Karar gerekçesi').fill('Kurumsal başvuru doğrulandı');
    await card.getByRole('button', { name: 'Onayla' }).click();
    await expect(card).toHaveCount(0);
    const firm = await db.user.findUniqueOrThrow({
      where: { email },
      select: { companyAccount: { select: { departmentId: true, reviewedById: true } } },
    });
    const departmentId = firm.companyAccount!.departmentId;
    const author = await db.user.create({
      data: {
        name: 'Zümrüt Kocabey',
        email: `yazar-${randomUUID()}@test.example`,
        emailVerified: true,
      },
    });
    await db.membership.create({
      data: {
        userId: author.id,
        departmentId,
        role: 'STUDENT',
        verificationStatus: 'VERIFIED',
        verificationMethod: 'STUDENT_EMAIL',
        verifiedAt: new Date(),
        entryYear: 2023,
      },
    });
    const seekerRef = randomUUID();
    await db.profile.create({
      data: { userId: author.id, seekingInternship: true, seekerRef, headline: 'Staj adayı' },
    });
    await db.consent.createMany({
      data: (['JOB_SEEKER_VISIBILITY', 'JOB_SEEKER_COMPANY_VISIBILITY'] as const).map(
        (documentType) => ({
          userId: author.id,
          documentType,
          version: CURRENT_CONSENT_VERSIONS[documentType],
          granted: true,
        }),
      ),
    });
    const experienceIds: string[] = [];
    const organizationName = `Sentetik deneyim kurumu ${randomUUID()}`;
    for (const isAnonymous of [false, true]) {
      const experience = await db.experience.create({
        data: {
          authorId: author.id,
          departmentIdAtWrite: departmentId,
          type: 'CERTIFICATE',
          organizationName,
          whatLearned: 'Ekip çalışması öğrendim.',
          advice: 'Önceden hazırlan.',
          termYear: 2025,
          termSeason: 'SUMMER',
          status: 'PUBLISHED',
          publishedAt: new Date(),
          moderatedAt: new Date(),
          moderatedById: firm.companyAccount!.reviewedById,
          isAnonymous,
        },
      });
      experienceIds.push(experience.id);
    }
    await page.goto('/firma');
    await expect(page.getByRole('heading', { name: 'Firma paneli' })).toBeVisible();
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: testInfo.outputPath(`panel-${width}.png`), fullPage: true });
      await page.goto('/firma/mentorlar');
      await expect(page.getByRole('heading', { name: 'Mentor sıralaması' })).toBeVisible();
      await page.screenshot({
        path: testInfo.outputPath(`mentorlar-${width}.png`),
        fullPage: true,
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.goto('/firma');
    }
    const experienceResponse = await page.goto('/firma/deneyimler');
    const experienceBody = await experienceResponse!.text();
    expect(experienceBody).not.toContain(author.id);
    expect(experienceBody).not.toContain(author.name);
    expect(experienceBody).not.toContain(author.email);
    await expect(page.getByRole('heading', { name: organizationName, exact: true })).toHaveCount(2);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const response = await page.goto('/firma/adaylar');
      const body = await response!.text();
      expect(body).not.toContain(author.id);
      expect(body).not.toContain(author.name);
      expect(body).not.toContain(author.email);
      await expect(page.getByRole('heading', { name: 'Adaylar' })).toBeVisible();
      await expect(page.getByText('Staj adayı')).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`adaylar-${width}.png`), fullPage: true });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    await page.goto(`/firma/adaylar/${seekerRef}/iletisim`);
    await waitForHydratedForm(page, 'İstek gönder');
    await page.getByLabel('E-posta', { exact: true }).check();
    await page.getByRole('button', { name: 'İstek gönder' }).click();
    await expect(page.getByText('İsteğin gönderildi.').first()).toBeVisible();
    const request = await db.contactRequest.findFirstOrThrow({
      where: { targetId: author.id, requesterCompanyId: { not: null } },
    });
    expect(request.source).toBe('SEEKER_PROFILE');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/firma/ilanlarim/yeni');
    await waitForHydratedForm(page, 'İlan ver');
    const back = page.getByRole('main').getByRole('link', { name: 'İlanlarım' });
    expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const publish = page.locator('[data-action-bar]').getByRole('button', { name: 'İlan ver' });
    await expect(publish).toBeInViewport({ ratio: 1 });
    const publishBounds = (await publish.boundingBox())!;
    expect(publishBounds.height).toBeGreaterThanOrEqual(44);
    expect(844 - (publishBounds.y + publishBounds.height)).toBeLessThanOrEqual(24);
    await capturePostingEvidence(page, testInfo, 'firma-ilan-formu');
    const contrast = await measureCompanyTheme(page, testInfo);
    for (const sample of contrast ?? []) {
      expect(sample.ratio, `${sample.colorScheme} · ${sample.area}`).toBeGreaterThanOrEqual(4.5);
    }
    await page.getByLabel('Pozisyon adı').fill('Sentetik staj pozisyonu');
    await page.getByLabel('Konum').fill('İstanbul');
    await page
      .getByLabel('Açıklama')
      .fill('Bu ilan uygulama sınaması için yeterince uzun bir açıklamadır.');
    await page.getByLabel('HTTPS başvuru bağlantısı').fill('https://example.com/basvuru');
    await page
      .getByLabel('Son başvuru tarihi')
      .fill(new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10));
    await page.getByRole('button', { name: 'İlan ver' }).click();
    await expect(page).toHaveURL(/\/firma\/ilanlarim$/);
    await expect(page.getByText('Sentetik staj pozisyonu')).toBeVisible();
    await expectMessagingDenied('VERIFIED');
    const posting = await db.jobPosting.findFirstOrThrow({
      where: { status: 'PUBLISHED' },
      select: { id: true },
    });
    const unverified = 'Üyeliğini doğrulaman gerekiyor';
    const forbidden = 'Bu sayfa senin rolün için değil';
    for (const [path, heading] of [
      ['/havuz/sor', unverified],
      [`/havuz/${randomUUID()}`, unverified],
      ['/deneyim/yeni', forbidden],
      [`/deneyim/${experienceIds[0]}/duzenle`, unverified],
      ['/ilanlar/yeni', unverified],
      [`/ilanlar/${posting.id}/duzenle`, unverified],
      [`/ilanlar/${posting.id}/iletisim`, unverified],
      ['/referans/yeni', unverified],
      [`/randevu-al/${author.id}`, unverified],
      ['/profil', forbidden],
      ['/profil/fotograf', forbidden],
      ['/profil/cv', forbidden],
      ['/profil/dersler', unverified],
      ['/hesap/e-posta', forbidden],
      ['/dogrulama/belge', forbidden],
    ]) {
      await test.step(path, async () => {
        await page.goto(path);
        await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
        await expect(page.locator('form')).toHaveCount(0);
      });
    }
  } finally {
    await adminContext.close();
    await db.$disconnect();
    await stopEmailWorker(worker);
  }
});
