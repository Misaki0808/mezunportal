import { mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { test, expect } from './fixture';
import { loginAs } from './login';
import { waitForHydratedForm } from './hydration';
import { startEmailWorker, stopEmailWorker } from './email-worker';

const evidence = '/Users/efe_baydemir/Okul/Bitirme Projem/pm-handoff/kanit/584';

test('firma başvurusu ve yönetici kararı, üye erişiminden ayrı çalışır', async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const worker = startEmailWorker();
  const adminContext = await browser.newContext({ baseURL });
  try {
    await mkdir(evidence, { recursive: true });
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
    await page.getByLabel('Firma adı').fill(company);
    await page.getByLabel('Firmadaki görevin').fill('İnsan kaynakları');
    await page.getByLabel('Başvurulan bölüm').selectOption({ index: 1 });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: `${evidence}/basvuru-${width}.png`, fullPage: true });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    await page.getByRole('button', { name: 'Başvuruyu gönder' }).click();
    await expect(page.getByRole('heading', { name: 'Başvurun inceleniyor' })).toBeVisible();
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: `${evidence}/bekliyor-${width}.png`, fullPage: true });
    }
    await page.goto('/firma/mentorlar');
    await expect(page.getByText(/yetkin|yetki/i).first()).toBeVisible();
    const admin = await adminContext.newPage();
    await loginAs(admin, 'systemAdmin', { returnTo: '/yonetim/firma-basvurulari' });
    const card = admin
      .getByRole('listitem')
      .filter({ has: admin.getByRole('heading', { name: company }) });
    await expect(card).toBeVisible();
    for (const width of [390, 1440]) {
      await admin.setViewportSize({ width, height: 900 });
      await admin.screenshot({ path: `${evidence}/yonetim-${width}.png`, fullPage: true });
      expect(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    await card.getByLabel('Karar gerekçesi').fill('Kurumsal başvuru doğrulandı');
    await card.getByRole('button', { name: 'Onayla' }).click();
    await expect(card).toHaveCount(0);
    await page.goto('/firma');
    await expect(page.getByRole('heading', { name: 'Firma paneli' })).toBeVisible();
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: `${evidence}/panel-${width}.png`, fullPage: true });
      await page.goto('/firma/mentorlar');
      await expect(page.getByRole('heading', { name: 'Mentor sıralaması' })).toBeVisible();
      await page.screenshot({ path: `${evidence}/mentorlar-${width}.png`, fullPage: true });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.goto('/firma');
    }
    await page.goto('/profil');
    await expect(page.getByText(/yetkin|yetki/i).first()).toBeVisible();
  } finally {
    await adminContext.close();
    await stopEmailWorker(worker);
  }
});
