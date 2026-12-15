import { loginAs } from './login';
import type { BrowserContext } from '@playwright/test';
import { expect, test, type Page } from './fixture';

// Kart 383: tema düğmesi. Üç durum (Sistem / Açık / Koyu), çerezde kalıcı, ilk açılışta yanıp sönme yok.
// Kart 662: çerezsiz ziyaretçiye site KOYU açılır (cihaz açık olsa da); Açık ve Sistem yalnız kişi seçerse çerezde kalır.
// Fixture bağlamı `system` çerezi ile açılır (fixture.ts); varsayılanı sınayan testler önce o çerezi siler.
const DARK = 'rgb(14, 26, 56)';
const LIGHT = 'rgb(244, 245, 250)';

const attr = (page: Page) =>
  page.evaluate(() => document.documentElement.getAttribute('data-theme'));
const bodyBg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
// Elle değişimde renkler 180 ms'lik kısa geçişle değişir: ölçüm geçiş bitene kadar yoklanır (anlık okuma ara rengi görür).
const expectBg = (page: Page, color: string) => expect.poll(() => bodyBg(page)).toBe(color);
const themeCookie = async (page: Page) =>
  (await page.context().cookies()).find((cookie) => cookie.name === 'theme');
const withoutThemeCookie = (context: BrowserContext) => context.clearCookies({ name: 'theme' });

test.describe('betik kapalıyken sunucu çerezden doğru temayı yazar (yanıp sönme yok)', () => {
  test.use({ javaScriptEnabled: false });

  for (const [cookie, system, expected, written] of [
    ['dark', 'light', DARK, 'dark'],
    ['light', 'dark', LIGHT, 'light'],
    ['system', 'dark', DARK, 'system'],
    ['system', 'light', LIGHT, 'system'],
    // Çerez yok ya da bozuk: varsayılan koyu, cihaz açık olsa da (kart 662).
    [undefined, 'light', DARK, 'dark'],
    [undefined, 'dark', DARK, 'dark'],
    ['bozuk-deger', 'light', DARK, 'dark'],
    ['bozuk-deger', 'dark', DARK, 'dark'],
  ] as const) {
    test(`çerez ${cookie ?? 'yok'}, sistem ${system}`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({ colorScheme: system, javaScriptEnabled: false });
      if (cookie) await context.addCookies([{ name: 'theme', value: cookie, url: baseURL! }]);
      const page = await context.newPage();
      await page.goto('/giris');
      expect(await bodyBg(page)).toBe(expected);
      expect(await attr(page)).toBe(written);
      await context.close();
    });
  }
});

test.describe('ilk boyamada tema değişmez', () => {
  test.use({ colorScheme: 'light' });

  const watchFrames = (page: Page) =>
    page.addInitScript(() => {
      const w = window as unknown as { __durumlar: string[]; __kareler: number };
      w.__durumlar = [];
      w.__kareler = 0;
      const loop = () => {
        const root = document.documentElement;
        if (root && document.body) {
          w.__kareler += 1;
          const state = `${root.getAttribute('data-theme')}|${getComputedStyle(document.body).backgroundColor}`;
          if (w.__durumlar[w.__durumlar.length - 1] !== state) w.__durumlar.push(state);
        }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
  const framesSeen = async (page: Page) => {
    await page.goto('/giris', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    return page.evaluate(() => {
      const w = window as unknown as { __durumlar: string[]; __kareler: number };
      return { states: w.__durumlar, frames: w.__kareler };
    });
  };

  test('koyu çerez açık sistemde ilk karede koyudur, sonra da değişmez', async ({
    context,
    page,
    baseURL,
  }) => {
    await context.addCookies([{ name: 'theme', value: 'dark', url: baseURL! }]);
    await watchFrames(page);
    const seen = await framesSeen(page);
    expect(seen.frames).toBeGreaterThan(5);
    expect(seen.states).toEqual([`dark|${DARK}`]);
  });

  test('çerezsiz ziyaret açık cihazda da ilk karede koyudur: açıktan koyuya yanıp sönme yok', async ({
    context,
    page,
  }) => {
    await withoutThemeCookie(context);
    await watchFrames(page);
    const seen = await framesSeen(page);
    expect(seen.frames).toBeGreaterThan(5);
    expect(seen.states).toEqual([`dark|${DARK}`]);
  });
});

test.describe('düğme ve hesap seçimi (390 px, giriş yapmış öğrenci, çerezsiz başlangıç)', () => {
  test.use({ colorScheme: 'light', viewport: { width: 390, height: 844 } });
  test.beforeEach(({ context }) => withoutThemeCookie(context));

  test('çerezsiz açılış koyu; üst çubuk düğmesi Koyu ↔ Açık; yenilemede ve sayfalar arasında kalıcı; çerez 1 yıl', async ({
    page,
  }) => {
    await loginAs(page, 'student');
    await page.goto('/hesap');
    await page.waitForLoadState('networkidle');
    // Cihaz açık, çerez yok: varsayılan koyudur; yalnız bakmak çerez yazmaz.
    expect(await attr(page)).toBe('dark');
    await expectBg(page, DARK);
    expect(await themeCookie(page)).toBeUndefined();
    const toggle = page.getByRole('button', { name: 'Açık temaya geç' });
    const box = await toggle.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Koyu temaya geç' })).toBeVisible();
    expect(await attr(page)).toBe('light');
    await expectBg(page, LIGHT);
    const cookie = await themeCookie(page);
    expect(cookie).toMatchObject({ value: 'light', httpOnly: false, sameSite: 'Lax' });
    expect(cookie!.expires).toBeGreaterThan(Date.now() / 1000 + 360 * 24 * 3600);

    // Seçilen Açık çerezde kalır ve saygı görür: yenileme ve başka sayfalar açık kalır.
    await page.reload({ waitUntil: 'networkidle' });
    expect(await attr(page)).toBe('light');
    await expectBg(page, LIGHT);
    for (const route of ['/mentorlar', '/ilanlar', '/randevular']) {
      await page.goto(route, { waitUntil: 'networkidle' });
      expect(await attr(page), route).toBe('light');
    }
    await page.getByRole('button', { name: 'Koyu temaya geç' }).click();
    await expect.poll(() => attr(page)).toBe('dark');
    await expectBg(page, DARK);
    expect((await themeCookie(page))?.value).toBe('dark');
  });

  test('/hesap altında Sistem / Açık / Koyu üçlü seçimi; çerezsizken Koyu seçili, seçili olan aria-pressed ve ekranla uyumlu', async ({
    page,
  }) => {
    await loginAs(page, 'student');
    await page.goto('/hesap');
    await page.waitForLoadState('networkidle');
    const group = page.getByRole('group', { name: 'GÖRÜNÜM' });
    const option = (name: string) => group.getByRole('button', { name, exact: true });
    await expect(option('Koyu')).toHaveAttribute('aria-pressed', 'true');
    await expect(option('Sistem')).toHaveAttribute('aria-pressed', 'false');
    await expect(option('Açık')).toHaveAttribute('aria-pressed', 'false');
    await expectBg(page, DARK);
    await option('Açık').click();
    await expect(option('Açık')).toHaveAttribute('aria-pressed', 'true');
    await expect(option('Koyu')).toHaveAttribute('aria-pressed', 'false');
    await expectBg(page, LIGHT);
    // Üst çubuk düğmesi ile seçim aynı kaynaktan beslenir.
    await expect(page.getByRole('button', { name: 'Koyu temaya geç' })).toBeVisible();
    await page.reload({ waitUntil: 'networkidle' });
    await expect(option('Açık')).toHaveAttribute('aria-pressed', 'true');
    await option('Koyu').click();
    await expect(option('Koyu')).toHaveAttribute('aria-pressed', 'true');
    await expectBg(page, DARK);
    expect((await themeCookie(page))?.value).toBe('dark');
    for (const name of ['Sistem', 'Açık', 'Koyu']) {
      const box = await option(name).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    // Sisteme dönünce cihaz ayarı (burada açık) geçerlidir; çerez 'system'.
    await option('Sistem').click();
    await expect(option('Sistem')).toHaveAttribute('aria-pressed', 'true');
    expect((await themeCookie(page))?.value).toBe('system');
    expect(await attr(page)).toBe('system');
    await expectBg(page, LIGHT);
    await page.emulateMedia({ colorScheme: 'dark' });
    await expectBg(page, DARK);
    await page.reload({ waitUntil: 'networkidle' });
    await expect(option('Sistem')).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('geniş ekran (1440 px)', () => {
  test.use({ colorScheme: 'light', viewport: { width: 1440, height: 900 } });
  test.beforeEach(({ context }) => withoutThemeCookie(context));

  test('bilgisayar üst çubuğundaki düğme çalışır; telefon üst çubuğundaki gizli kopya erişilebilirlik ağacında yok', async ({
    page,
  }) => {
    await loginAs(page, 'student');
    await page.goto('/mentorlar', { waitUntil: 'networkidle' });
    expect(await attr(page)).toBe('dark');
    await expectBg(page, DARK);
    const toggles = page.getByRole('button', { name: 'Açık temaya geç' });
    await expect(toggles).toHaveCount(1);
    // Lacivert yan menüde düğme yok: bilgisayar üst çubuğunda.
    await expect(
      page.getByRole('navigation', { name: 'Yan menü' }).getByRole('button'),
    ).toHaveCount(0);
    await toggles.click();
    await expect.poll(() => attr(page)).toBe('light');
    await expectBg(page, LIGHT);
  });
});

test.describe('giriş yapmamış sayfalar (390 px)', () => {
  test.use({ colorScheme: 'light', viewport: { width: 390, height: 844 } });
  test.beforeEach(({ context }) => withoutThemeCookie(context));

  test('tanıtım ve giriş sayfaları koyu açılır; düğme var ve çalışır', async ({ page }) => {
    for (const route of ['/', '/giris']) {
      await page.goto(route, { waitUntil: 'networkidle' });
      expect(await attr(page), route).toBe('dark');
      await page.getByRole('button', { name: 'Açık temaya geç' }).click();
      await expect.poll(() => attr(page), route).toBe('light');
      await page.getByRole('button', { name: 'Koyu temaya geç' }).click();
      await expect.poll(() => attr(page), route).toBe('dark');
    }
  });
});
