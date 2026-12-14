import { expect, test } from './fixture';
import { loginAs } from './login';

for (const width of [320, 390]) {
  test(`büyük yazıda ${width} px ana sayfa ve gezinme taşmaz`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await loginAs(page, 'student');
    await page.goto('/');
    await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    const talk = page.getByRole('region', { name: 'Bir mentorla konuş' });
    await expect(talk).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Kısayollar' })).toBeVisible();
    const header = page.getByRole('banner');
    for (const control of [
      header.getByRole('link', { name: 'MezunPortal' }),
      header.getByRole('button', { name: /temaya geç/ }),
      header.getByRole('link', { name: /Bildirim/ }),
      header.getByRole('link', { name: 'Hesap ayarları' }),
    ]) {
      await expect(control).toBeVisible();
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    const labels = await page.locator('[data-bottom-nav] li').evaluateAll((items) =>
      items.map((item) => {
        const control = item.querySelector('a,button')!;
        const label = control.querySelector(':scope > span:last-child')!;
        const bounds = control.getBoundingClientRect();
        const text = label.getBoundingClientRect();
        return {
          left: text.left - bounds.left,
          right: bounds.right - text.right,
          width: label.clientWidth,
          scroll: label.scrollWidth,
          height: text.height,
          lineHeight: parseFloat(getComputedStyle(label).lineHeight),
          fontSize: parseFloat(getComputedStyle(label).fontSize),
        };
      }),
    );
    expect(labels).toHaveLength(5);
    for (const label of labels) {
      expect.soft(label.left).toBeGreaterThanOrEqual(-1);
      expect.soft(label.right).toBeGreaterThanOrEqual(-1);
      expect.soft(label.scroll).toBeLessThanOrEqual(label.width + 1);
      expect.soft(label.height).toBeLessThanOrEqual(label.lineHeight + 1);
      expect.soft(label.fontSize).toBeGreaterThanOrEqual(12);
    }
    const bottom = await page.evaluate(() => ({
      navigation: document.querySelector('[data-bottom-nav]')!.getBoundingClientRect().height,
      padding: parseFloat(getComputedStyle(document.querySelector('main')!).paddingBottom),
    }));
    expect(bottom.navigation).toBeLessThanOrEqual(bottom.padding);
    await page.locator('[data-bottom-nav]').evaluate((nav) => {
      (nav as HTMLElement).style.paddingBottom = '80px';
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const navigation = document
            .querySelector('[data-bottom-nav]')!
            .getBoundingClientRect().height;
          const padding = parseFloat(
            getComputedStyle(document.querySelector('main')!).paddingBottom,
          );
          return Math.ceil(navigation) - padding;
        }),
      )
      .toBeLessThanOrEqual(0);
    // Mentor kartındaki her denetim ekrana sığar; kart dar şeride ezilmez.
    expect((await talk.boundingBox())!.width).toBeGreaterThanOrEqual(width - 64);
    for (const control of await talk.getByRole('link').all()) {
      const bounds = (await control.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    }
  });
}

test('büyük yazıda mezun ana sayfasının gelen kutusu kartı ezilmez', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, 'alumniMentor');
  await page.goto('/');
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  const inbox = page.locator('section[aria-labelledby="home-inbox"]');
  await expect(inbox).toBeVisible();
  expect((await inbox.boundingBox())!.width).toBeGreaterThanOrEqual(390 - 64);
  for (const control of await inbox.getByRole('link').all()) {
    const bounds = (await control.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

// Dar yerleşim eşiği yazı boyutuyla büyümez (kart 536 / #257 P2): 768 px'te büyük yazı büyük kalır, 390 px'te mevcut davranış sürer.
for (const scenario of [
  { width: 768, compact: false },
  { width: 390, compact: true },
]) {
  test(`büyük yazıda ${scenario.width} px alt gezinme etiketleri ${scenario.compact ? '12 px sabit, tek satır' : 'büyür, tek satır'}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: scenario.width, height: 844 });
    await loginAs(page, 'student');
    await page.goto('/ilanlar', { waitUntil: 'networkidle' });
    await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    const labels = await page.locator('[data-bottom-nav] li').evaluateAll((items) =>
      items.map((item) => {
        const label = item.querySelector('a,button')!.querySelector(':scope > span:last-child')!;
        return {
          text: label.textContent ?? '',
          fontSize: parseFloat(getComputedStyle(label).fontSize),
          lines: Math.round(
            label.getBoundingClientRect().height / parseFloat(getComputedStyle(label).lineHeight),
          ),
          clipped: label.scrollWidth > label.clientWidth + 1,
        };
      }),
    );
    expect(labels).toHaveLength(5);
    for (const label of labels) {
      expect.soft(label.lines, `${label.text}: tek satır`).toBe(1);
      expect.soft(label.clipped, `${label.text}: kesilmiyor`).toBe(false);
      if (scenario.compact) expect.soft(label.fontSize, `${label.text}: 12 px`).toBe(12);
      else
        expect
          .soft(label.fontSize, `${label.text}: büyük yazı küçültülmez`)
          .toBeGreaterThanOrEqual(20);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'yatay taşma yok',
    ).toBe(true);
  });
}

test('büyük yazıda deneyim formu bölüm metinleri sayfayı taşırmaz', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, 'student');
  await page.goto('/deneyim/yeni');
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  await expect(page.getByRole('heading', { name: 'Deneyim yaz' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
