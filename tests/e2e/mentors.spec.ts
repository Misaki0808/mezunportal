import type { Locator } from '@playwright/test';
import { loginAs } from './login';
import { expect, test } from './fixture';
import { SCAN } from './contrast-scan';
import { TEST_PERSONA_EMAILS } from '../../src/server/auth/test-personas';

const login = loginAs;

test('mentor bul: liste, mobil filtre alt sayfası, çip, boş durum ve geçersiz adres', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, 'student');
  await page.goto('/mentorlar');
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('heading', { name: 'Mentor bul' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Mert Yıldız' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Elif Kaya' })).toBeVisible();
  // E-posta ve telefon kartta yok.
  expect(await page.locator('article').allInnerTexts()).not.toContainEqual(
    expect.stringMatching(/@|\+90/),
  );

  const quickFilters = page.getByRole('group', { name: 'Hızlı filtreler' });
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const overflows = await quickFilters.evaluate((group) => group.scrollWidth > group.clientWidth);
    expect(overflows, `${width} px tek satır hızlı filtreler`).toBe(true);
    await expect(quickFilters.getByLabel('Sektör')).toBeHidden();
    const arrow = page.getByRole('button', { name: 'Sonraki hızlı filtreler' });
    const arrowBox = (await arrow.boundingBox())!;
    expect(arrowBox.width).toBeGreaterThanOrEqual(44);
    expect(arrowBox.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    for (const chip of await quickFilters.getByRole('button').all()) {
      const box = await chip.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.y).toBe(arrowBox.y);
    }
    await arrow.click();
    const back = page.getByRole('button', { name: 'Önceki hızlı filtreler' });
    await expect(back).toBeVisible();
    await back.click();
    await expect.poll(() => quickFilters.evaluate((group) => group.scrollLeft)).toBe(0);
  }

  // Mobilde alt sayfa: geçersiz girdi alt sayfayı kapatmaz, hata alanın altında görünür.
  await page.getByRole('button', { name: 'Filtreler', exact: true }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByLabel('Sektör')).toBeVisible();
  await sheet.getByLabel('Şirket').fill('a');
  await sheet.getByRole('button', { name: 'Uygula' }).click();
  await expect(sheet.getByText('En az 2 karakter yaz.')).toBeVisible();
  await sheet.getByLabel('Şirket').fill('');
  await sheet.getByRole('checkbox', { name: 'Mezun', exact: true }).check();
  await sheet.getByRole('switch', { name: /Yalnız müsait olanlar/ }).check();
  await sheet.getByRole('button', { name: 'Uygula' }).click();
  await expect(page).toHaveURL(
    /mentorTypes=ALUMNI.*onlyAvailable=1|onlyAvailable=1.*mentorTypes=ALUMNI/,
  );
  await expect(page.getByRole('heading', { name: 'Mert Yıldız' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Elif Kaya' })).toHaveCount(0);
  await expect(page.getByText('1 sonuç')).toBeVisible();

  // Etkin filtreler etiket olarak görünür; etiket tek dokunuşla kalkar.
  const chips = page.getByRole('group', { name: 'Etkin filtreler' });
  await expect(chips.getByRole('button', { name: /filtresini kaldır/ })).toHaveCount(2);
  await chips.getByRole('button', { name: 'Mezun filtresini kaldır' }).click();
  await expect(page.getByRole('heading', { name: 'Elif Kaya' })).toBeVisible();

  // Boş durum yönlendirir; temizle listeyi geri getirir.
  await page.goto('/mentorlar?company=yokboylebirsirket');
  await page.waitForLoadState('networkidle');
  await expect(page.getByText('Bu filtrelerle mentor bulunamadı')).toBeVisible();
  await page.getByRole('button', { name: 'Filtreleri temizle' }).first().click();
  await expect(page.getByRole('heading', { name: 'Mert Yıldız' })).toBeVisible();

  // Geçersiz adres çökmez: sessizce varsayılan listeye düşer (hata ekranı yok).
  await page.goto('/mentorlar?page=abc');
  await expect(page.getByRole('heading', { name: 'Mert Yıldız' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  // Profil bağlantısı mentorun profiline gider.
  await page.goto('/mentorlar');
  await page.waitForLoadState('networkidle');
  await page.getByRole('link', { name: 'Profili gör' }).first().click();
  await expect(page).toHaveURL(/\/uye\/[A-Za-z0-9-]+$/);
});

test('mentor bul: 390×664 ilk ekranda randevu isteği alt çubuğun üzerinde', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await login(page, 'student');
  await page.goto('/mentorlar', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const first = page.locator('main article').first();
  await expect(first.getByRole('heading').first()).toBeInViewport({ ratio: 1 });
  const action = first.getByRole('link', { name: /^Randevu iste/ });
  await expect(action).toBeInViewport({ ratio: 1 });
  const actionBox = (await action.boundingBox())!;
  const nav = page.getByRole('navigation', { name: 'Ana gezinme' });
  expect(actionBox.y + actionBox.height).toBeLessThanOrEqual((await nav.boundingBox())!.y);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await action.click();
  await expect(page).toHaveURL(/\/randevu-al\/[^/?]+\?saat=[^&]+$/);
});

test('mentor bul: seçili ve klavyeyle odaklanan yonga dar şeritte tam görünür', async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await login(page, 'student');
  const rail = page.getByRole('group', { name: 'Hızlı filtreler' });
  const student = rail.getByRole('button', { name: 'Öğrenci mentor' });
  const fits = async (chip: Locator) =>
    chip.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      const strip = element.parentElement!.getBoundingClientRect();
      return bounds.left >= strip.left - 1 && bounds.right <= strip.right + 1;
    });

  await page.goto('/mentorlar?mentorTypes=STUDENT', { waitUntil: 'networkidle' });
  await expect(student).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => fits(student)).toBe(true);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.reload({ waitUntil: 'networkidle' });
  await expect.poll(() => fits(student)).toBe(true);

  const academic = rail.getByRole('button', { name: 'Akademisyen' });
  for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: 664 });
    await page.goto('/mentorlar', { waitUntil: 'networkidle' });
    const previous = width === 390 ? academic : rail.getByRole('button', { name: 'Mezun' });
    await previous.evaluate((element: HTMLButtonElement) => element.focus({ preventScroll: true }));
    await expect(previous).toBeFocused();
    const y = await page.evaluate(() => window.scrollY);
    for (const chip of width === 390 ? [student] : [academic, student]) {
      // Safari'nin varsayılanında Option+Tab düğmeleri de odak sırasına alır.
      await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
      await expect(chip).toBeFocused();
      await expect.poll(() => fits(chip)).toBe(true);
      expect(await page.evaluate(() => window.scrollY)).toBe(y);
    }
  }
});

test.describe('mentor bul: kısmen görünen hızlı yongaya dokunma', () => {
  test.use({ hasTouch: true });

  for (const width of [360, 375]) {
    test(`mentor bul: ${width} px kısmen görünen Akademisyen yongası seçilir`, async ({ page }) => {
      await page.setViewportSize({ width, height: 664 });
      await login(page, 'student');
      const rail = page.getByRole('group', { name: 'Hızlı filtreler' });
      const academic = rail.getByRole('button', { name: 'Akademisyen' });

      for (const input of ['mouse', 'touch'] as const) {
        await page.goto('/mentorlar', { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        await expect(academic).toHaveAttribute('aria-pressed', 'false');
        const point = await academic.evaluate((chip) => {
          const item = chip.getBoundingClientRect();
          const strip = chip.parentElement!.getBoundingClientRect();
          const left = Math.max(item.left, strip.left);
          const right = Math.min(item.right, strip.right);
          return {
            x: (left + right) / 2,
            y: item.top + item.height / 2,
            visible: right - left,
            width: item.width,
          };
        });
        expect(point.visible).toBeGreaterThan(0);
        expect(point.visible).toBeLessThan(point.width - 1);
        // Locator tıklaması yongayı önce tam görünüme kaydırır. Görünen bölümün ortasına bas.
        if (input === 'mouse') await page.mouse.click(point.x, point.y);
        else await page.touchscreen.tap(point.x, point.y);
        await expect(page, `${width} px, ${input}`).toHaveURL(/[?&]mentorTypes=ACADEMIC(?:&|$)/);
      }
    });
  }
});

test('inceleyici: uzun beceri/gerekçe taşmaz ve bekleyen filtre isteği tekrarlanmaz', async ({
  page,
}) => {
  test.setTimeout(60000);
  const { PrismaPg } = await import('@prisma/adapter-pg');
  const { PrismaClient } = await import('../../src/generated/prisma/client');
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
  });
  const { randomUUID } = await import('node:crypto');
  const student = await db.user.findUniqueOrThrow({
    where: { email: TEST_PERSONA_EMAILS.student },
  });
  const membership = await db.membership.findFirstOrThrow({
    where: { userId: student.id, endedAt: null },
  });
  const mentor = await db.user.create({
    data: {
      name: 'Uzun Mentor ' + randomUUID().slice(0, 8),
      email: `${randomUUID()}@example.invalid`,
      profile: { create: { headline: 'H'.repeat(120) } },
    },
  });
  await db.membership.create({
    data: {
      userId: mentor.id,
      departmentId: membership.departmentId,
      role: 'ALUMNI',
      verificationStatus: 'VERIFIED',
      verifiedAt: new Date(),
      verificationMethod: 'ADMIN',
      verifiedById: mentor.id,
    },
  });
  await db.mentorProfile.create({
    data: {
      userId: mentor.id,
      isActive: true,
      monthlyCapacity: 4,
      sessionMinutes: 30,
      meetingModes: ['ONLINE'],
      cvReviewEnabled: false,
    },
  });
  const label = 'W'.repeat(72) + randomUUID().slice(0, 8),
    tag = await db.tag.create({
      data: { kind: 'SKILL', slug: label.toLowerCase(), label, curated: false },
    });
  const profiles = await db.profile.findMany({
    where: { userId: { in: [student.id, mentor.id] } },
    select: { id: true },
  });
  await db.profileTag.createMany({
    data: profiles.map((profile) => ({ profileId: profile.id, tagId: tag.id })),
  });
  const position = await db.position.create({
    data: {
      userId: mentor.id,
      companyRaw: 'C'.repeat(200),
      titleRaw: 'T'.repeat(200),
      source: 'MANUAL',
      isCurrent: true,
      startYear: 2026,
    },
  });
  try {
    await login(page, 'student');
    for (const width of [360, 390, 1440]) {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
      await page.goto('/mentorlar');
      await page.waitForLoadState('networkidle');
      await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      for (const query of ['company=' + 'W'.repeat(100), 'title=' + 'T'.repeat(100)]) {
        await page.goto('/mentorlar?' + query);
        await page.waitForLoadState('networkidle');
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        const remove = page.getByRole('button', { name: /filtresini kaldır/ });
        const box = await remove.boundingBox();
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      }
    }
    await page.goto('/mentorlar?mentorTypes=ALUMNI');
    await page.waitForLoadState('networkidle');
    // Masaüstünde ek süzgeçler "Diğer filtreler" açılır panelindedir (yan panel kalktı).
    await page.getByText('Diğer filtreler', { exact: true }).click();
    await page.getByLabel('Şirket', { exact: true }).filter({ visible: true }).fill('R2Pending');
    let count = 0,
      release!: () => void,
      seen!: () => void;
    const blocked = new Promise<void>((r) => {
        release = r;
      }),
      observed = new Promise<void>((r) => {
        seen = r;
      });
    await page.route('**/mentorlar?*', async (route) => {
      if (route.request().headers()['rsc'] === '1') {
        count++;
        seen();
        await blocked;
      }
      await route.continue();
    });
    try {
      const apply = page.locator('main details').getByRole('button', { name: 'Uygula' });
      await apply.click();
      await observed;
      await expect
        .poll(() => apply.evaluate((node: HTMLButtonElement) => node.disabled))
        .toBe(true);
      await page.getByRole('button', { name: 'Filtreleri temizle', exact: true }).first().click();
      await page.getByRole('button', { name: 'Mezun filtresini kaldır' }).click();
      await page.waitForTimeout(200);
      expect(count).toBe(1);
    } finally {
      release();
    }
    await expect(page).toHaveURL(/company=R2Pending/);
    await page.unroute('**/mentorlar?*');
    await page.goto('/uye/' + mentor.id);
    await expect(page.getByRole('heading', { name: 'Mentorla görüş' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'İletişim iste', exact: true })).toBeVisible();
  } finally {
    await db.position.delete({ where: { id: position.id } });
    await db.profileTag.deleteMany({ where: { tagId: tag.id } });
    await db.tag.delete({ where: { id: tag.id } });
    await db.mentorProfile.delete({ where: { userId: mentor.id } });
    await db.membership.deleteMany({ where: { userId: mentor.id } });
    await db.profile.delete({ where: { userId: mentor.id } });
    await db.user.delete({ where: { id: mentor.id } });
    await db.$disconnect();
  }
});

// Seçili hızlı süzgeç yongaları (dolu zemin) iki temada ve iki genişlikte AA karşıtlığında: sabit beyaz yazı koyu temada 2,27:1 verdi.
for (const scheme of ['light', 'dark'] as const) {
  test(`mentor ve ilan listesi: seçili hızlı süzgeçler ve sınırlı seçiciler AA karşıtlığında (${scheme})`, async ({
    page,
  }) => {
    test.setTimeout(120000);
    await page.emulateMedia({ colorScheme: scheme });
    await login(page, 'student');
    for (const route of [
      '/mentorlar?onlyAvailable=1&mentorTypes=ALUMNI',
      '/ilanlar?kind=INTERNSHIP&remote=true',
    ]) {
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(route);
        await page.waitForLoadState('networkidle');
        await expect(page.locator('button[aria-pressed="true"]').first()).toBeVisible();
        const { issues } = await page.evaluate(SCAN);
        expect(issues, `${route} (${scheme}, ${width}px)`).toEqual([]);
      }
    }
  });
}

test('360 pikselde mentor aramasının yer tutucusu görünür alana sığar', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await login(page, 'student');
  await page.goto('/mentorlar', { waitUntil: 'networkidle' });
  const search = page.getByRole('searchbox', { name: 'Mentor ara' });
  await expect(search).toHaveAccessibleDescription('Ad, şirket veya unvan ara');
  await expect(search).toHaveAttribute('placeholder', 'Ad, şirket');

  const { textWidth, availableWidth } = await search.evaluate((node: HTMLInputElement) => {
    const placeholder = getComputedStyle(node, '::placeholder');
    const input = getComputedStyle(node);
    const text = document.createElement('span');
    text.style.position = 'absolute';
    text.style.whiteSpace = 'pre';
    text.style.fontFamily = placeholder.fontFamily;
    text.style.fontSize = placeholder.fontSize;
    text.style.fontWeight = placeholder.fontWeight;
    text.style.letterSpacing = placeholder.letterSpacing;
    text.textContent = node.placeholder;
    document.body.append(text);
    const textWidth = text.getBoundingClientRect().width;
    text.remove();
    return {
      textWidth,
      availableWidth:
        node.clientWidth - parseFloat(input.paddingLeft) - parseFloat(input.paddingRight),
    };
  });
  expect(textWidth).toBeLessThanOrEqual(availableWidth);
  console.info(
    `360 px mentor araması: yer tutucu ${Math.round(textWidth)} px, yazı alanı ${Math.round(availableWidth)} px.`,
  );
});

test('mentor aramasına sm ve üstünde tam yer tutucu gelir', async ({ page }) => {
  await loginAs(page, 'student');
  await page.setViewportSize({ width: 639, height: 844 });
  await page.goto('/mentorlar');
  const search = page.getByRole('searchbox', { name: 'Mentor ara' });
  await expect(search).toHaveAttribute('placeholder', 'Ad, şirket');
  await search.fill('örnek');
  await page.setViewportSize({ width: 640, height: 844 });
  await expect(search).toHaveAttribute('placeholder', 'Ad, şirket veya unvan');
  await expect(search).toHaveValue('örnek');
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(search).toHaveAttribute('placeholder', 'Ad, şirket veya unvan');
});
