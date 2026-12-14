import { loginAs } from './login';
import { expect, test, type Page } from './fixture';
import { waitForHydratedForm } from './hydration';
import { watchPageErrors } from './page-errors';

const login = (page: Page) => loginAs(page, 'academic');

test('beş geçersiz filtre bağlantısı çökmeden varsayılan listeyi açar', async ({
  page,
  browserName,
}) => {
  await login(page);
  const errors = watchPageErrors(page);
  const abortedCounterMessages = new Set<string>();
  if (browserName === 'webkit') {
    const origin = new URL(page.url()).origin;
    for (const path of ['/api/bildirimler/okunmamis', '/api/mesajlar/okunmamis']) {
      const url = new URL(path, origin);
      abortedCounterMessages.add(`Fetch API cannot load ${url.href} due to access control checks.`);
      abortedCounterMessages.add(`/${url.host}${url.pathname} due to access control checks.`);
    }
  }
  for (const query of [
    '?page=NaN',
    '?page=-1',
    '?page=999999999',
    '?types=ROCKET',
    '?termYear=oops',
  ]) {
    const beforeNavigation = errors.length;
    await page.goto(`/deneyimler${query}`);
    if (abortedCounterMessages.size > 0) {
      // WebKit, tam belge gezinmesinde iptal edilen iki aynı kökenli sayaç GET’ini CORS hatası olarak bildirir.
      // Yalnız gezinme sırasında gelen bu iki URL'nin tam iletisini ayıkla; bütün diğer sayfa hatalarını koru.
      const navigationErrors = errors.splice(beforeNavigation);
      errors.push(...navigationErrors.filter((error) => !abortedCounterMessages.has(error)));
    }
    // Geçersiz parametre sessizce varsayılana düşer: hata ekranı yok, liste açılır (aralık dışı sayfa adresi düzeltir).
    await expect(page.getByRole('heading', { name: 'Deneyimlere bak' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Filtre bağlantısı geçersiz' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'This page couldn’t load' })).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('uzun şirket etiketi 360 ve 390 pikselde kısalır, kaldırma erişilebilir kalır', async ({
  page,
}) => {
  await login(page);
  const company = 'W'.repeat(100);
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`/deneyimler?company=${company}`);
    const label = page.getByTitle(company);
    const remove = page.getByRole('button', { name: `${company} etiketini kaldır` });
    await expect(label).toBeVisible();
    await expect(remove).toBeVisible();
    const metrics = await page.evaluate(() => ({
      viewport: innerWidth,
      scroll: document.documentElement.scrollWidth,
    }));
    expect(metrics.scroll).toBe(metrics.viewport);
    const box = await remove.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    expect(await label.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
    // Filtre uygulanmışken "Filtreler (1)" uzar; arama girdisi 360 px'te 105 px'e düşüyordu: en az 10 rem (160 px) kalır,
    // sığmayan düğme alt satıra iner ama ekrandan taşmaz.
    const search = await page.getByRole('searchbox').boundingBox();
    expect(search!.width, `arama girdisi (${width} px)`).toBeGreaterThanOrEqual(160);
    const filters = await page
      .getByRole('button', { name: /^Filtreler/ })
      .first()
      .boundingBox();
    expect(filters!.x + filters!.width, `Filtreler düğmesi (${width} px)`).toBeLessThanOrEqual(
      width,
    );
  }
  await removeChip(page, company);
});
async function removeChip(page: Page, company: string) {
  await page.getByRole('button', { name: `${company} etiketini kaldır` }).click();
  await expect(page).toHaveURL(/\/deneyimler$/);
}

test('arama yüklenirken düğme kilitlidir', async ({ page }) => {
  await login(page);
  await page.goto('/deneyimler');
  await waitForHydratedForm(page, 'Ara');
  let release!: () => void;
  let seen!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  const observed = new Promise<void>((resolve) => {
    seen = resolve;
  });
  await page.route('**/deneyimler?*', async (route) => {
    // Ön yükleme isteği, gönderilen aramanın bekleyen durumunun kanıtı değildir.
    if (
      route.request().headers()['rsc'] === '1' &&
      new URL(route.request().url()).searchParams.get('q') === 'Teknoloji'
    ) {
      seen();
      await blocked;
    }
    await route.continue();
  });
  try {
    await page.getByLabel('Deneyim ara').fill('Teknoloji');
    const submit = page.locator('form button[type=submit]');
    await submit.click();
    await observed;
    await expect.poll(() => submit.evaluate((node: HTMLButtonElement) => node.disabled)).toBe(true);
    await expect(submit).toHaveAttribute('aria-busy', 'true');
  } finally {
    release();
  }
  await expect(page).toHaveURL(/q=Teknoloji/);
});

test('arama adresi boş alan taşımaz: ilanlar, deneyimler, şirketler ve filtre alt sayfası', async ({
  page,
}) => {
  await loginAs(page, 'student');
  await page.setViewportSize({ width: 390, height: 844 });
  const query = () => Object.fromEntries(new URL(page.url()).searchParams);
  for (const path of ['/ilanlar?tur=disaridan', '/deneyimler', '/sirketler']) {
    await page.goto(path);
    await waitForHydratedForm(page, 'Ara');
    await page.getByRole('searchbox').fill('ornek');
    await page.getByRole('button', { name: 'Ara', exact: true }).click();
    await page.waitForURL(/q=ornek/);
    // `/ilanlar` aynı formda 5 süzgeç alanı taşır (`departmentId=&organization=&…`): boşlar adrese girmez.
    expect(query(), path).toEqual(
      path.startsWith('/ilanlar') ? { tur: 'disaridan', q: 'ornek' } : { q: 'ornek' },
    );
  }

  // Kartta tür yongası hemen uygulanır; az kullanılanlar alt sayfadan gelir, boş alanlar adrese girmez.
  await page.goto('/ilanlar?tur=disaridan');
  await waitForHydratedForm(page, 'Ara');
  await page.getByRole('button', { name: 'Staj', exact: true }).click();
  await page.waitForURL(/kind=INTERNSHIP/);
  expect(query()).toEqual({ tur: 'disaridan', kind: 'INTERNSHIP' });
  await waitForHydratedForm(page, 'Ara');
  await page.getByRole('button', { name: 'Diğer filtreler' }).click();
  const sheet = page.locator('dialog[open]');
  await sheet.locator('select[name="withinDays"]').selectOption('14');
  await sheet.getByRole('button', { name: 'Filtreleri uygula' }).click();
  await page.waitForURL(/withinDays=14/);
  expect(query()).toEqual({ tur: 'disaridan', kind: 'INTERNSHIP', withinDays: '14' });

  // Süzgeç uygulanmışken arama da yalnız dolu alanları taşır: önceki süzgeçler ve yeni arama.
  await waitForHydratedForm(page, 'Ara');
  await page.getByRole('searchbox').fill('stajyer');
  await page.getByRole('button', { name: 'Ara', exact: true }).click();
  await page.waitForURL(/q=stajyer/);
  expect(query()).toEqual({ tur: 'disaridan', kind: 'INTERNSHIP', withinDays: '14', q: 'stajyer' });

  // Etiket yalnız kendi filtresini kaldırır; "temizle" sekmeyi koruyup hepsini siler.
  await page.getByRole('link', { name: 'Kalan süre: Son 14 gün filtresini kaldır' }).click();
  await page.waitForURL((url) => !url.searchParams.has('withinDays'));
  expect(query()).toEqual({ tur: 'disaridan', kind: 'INTERNSHIP', q: 'stajyer' });
  await page.getByRole('link', { name: 'Filtreleri temizle' }).first().click();
  await page.waitForURL((url) => !url.searchParams.has('kind'));
  expect(query()).toEqual({ tur: 'disaridan' });
  await expect(page.getByRole('group', { name: 'Etkin filtreler' })).toHaveCount(0);
});

test('320 pikselde arama girdisi okunur kalır, süzgeç düğmesi alt satıra iner; başlık düğmeleri hizalı sarar', async ({
  page,
}) => {
  await loginAs(page, 'student');
  const boxOf = async (locator: ReturnType<Page['locator']>) => (await locator.boundingBox())!;
  const horizontalOverflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/deneyimler');
  const search = await boxOf(page.getByRole('searchbox'));
  const filters = await boxOf(page.getByRole('button', { name: /^Filtreler/ }).first());
  // 87 px'e düşüyordu ve yerli temizle (×) düğmesi "ornek"i kesiyordu: en az 7,5 rem (120 px) kalır, düğme alt satıra iner.
  expect(search.width, 'arama girdisi (320 px)').toBeGreaterThanOrEqual(120);
  expect(filters.y, 'Filtreler alt satırda (320 px)').toBeGreaterThanOrEqual(
    search.y + search.height,
  );
  const mine = await boxOf(page.getByRole('link', { name: 'Deneyimlerim', exact: true }));
  const companies = await boxOf(page.getByRole('link', { name: 'Şirketlere bak', exact: true }));
  // Kabuk dolgusu 16 px: 288 px'e iki düğme (139 + 8 + 139 px) yan yana sığar (1,6 px pay), sığmazsa `PageHeader` eylemleri sarar.
  // İki durumda da düğmeler taşmaz, çakışmaz ve soldan hizalı başlar; sarmanın kendisi aşağıda büyük yazıyla kesinleştirilir.
  const sameRow = Math.abs(companies.y - mine.y) < 2;
  if (sameRow) {
    expect(companies.x, 'yan yana: aralık (320 px)').toBeGreaterThanOrEqual(
      mine.x + mine.width + 7.5,
    );
  } else {
    expect(companies.y, 'başlık düğmeleri sarar (320 px)').toBeGreaterThan(mine.y);
    expect(companies.x, 'başlık düğmeleri soldan hizalı (320 px)').toBeCloseTo(mine.x, 0);
  }
  expect(companies.x + companies.width, 'sağ kenar ekranın içinde (320 px)').toBeLessThanOrEqual(
    320,
  );
  expect(await horizontalOverflow()).toBe(0);

  // Metin %125 büyütülünce (gerçek kullanıcı ayarı) satıra sığmaz: ikinci düğme alt satıra iner (`ml-2` hatası: 8 px içeriden başlıyordu)
  // ve aynı soldan hizalı, ekranın içinde başlar.
  await page.addStyleTag({ content: 'html { font-size: 125% !important; }' });
  const bigMine = await boxOf(page.getByRole('link', { name: 'Deneyimlerim', exact: true }));
  const bigCompanies = await boxOf(page.getByRole('link', { name: 'Şirketlere bak', exact: true }));
  expect(bigCompanies.y, 'büyük yazıda başlık düğmeleri sarar').toBeGreaterThan(bigMine.y);
  expect(bigCompanies.x, 'büyük yazıda soldan hizalı').toBeCloseTo(bigMine.x, 0);
  expect(bigCompanies.x + bigCompanies.width, 'büyük yazıda ekranın içinde').toBeLessThanOrEqual(
    320,
  );
  await page.addStyleTag({ content: 'html { font-size: 100% !important; }' });

  // 360 px'te satır TEK kalır (alt sınır 160 px olsaydı ilk ekrandaki sonuçlar aşağı kayardı) ve başlık düğmeleri yan yana durur.
  await page.setViewportSize({ width: 360, height: 740 });
  const wide = await boxOf(page.getByRole('searchbox'));
  const wideFilters = await boxOf(page.getByRole('button', { name: /^Filtreler/ }).first());
  expect(wideFilters.y, 'Filtreler aynı satırda (360 px)').toBeLessThan(wide.y + wide.height);
  expect(
    Math.abs(
      (await boxOf(page.getByRole('link', { name: 'Şirketlere bak', exact: true }))).y -
        (await boxOf(page.getByRole('link', { name: 'Deneyimlerim', exact: true }))).y,
    ),
  ).toBeLessThan(2);
  expect(await horizontalOverflow()).toBe(0);
});

test('360 pikselde deneyim yongaları en çok iki satır ve ilk sonuç görünür', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await loginAs(page, 'student');
  await page.goto('/deneyimler', { waitUntil: 'networkidle' });
  const quick = page.getByRole('group', { name: 'Filtreler', exact: true });
  const rows = await quick
    .getByRole('button')
    .evaluateAll(
      (buttons) =>
        new Set(buttons.map((button) => Math.round(button.getBoundingClientRect().top))).size,
    );
  expect(rows).toBeGreaterThan(0);
  expect(rows).toBeLessThanOrEqual(2);
  await expect(quick.getByRole('button', { name: 'Yurt dışında eğitim' })).toHaveCount(0);

  const first = page.locator('h2[id^="result-title-"]').first();
  await expect(first).toBeInViewport({ ratio: 1 });
  const title = (await first.boundingBox())!;
  const nav = (await page.locator('[data-bottom-nav]').boundingBox())!;
  expect(title.y + title.height).toBeLessThanOrEqual(nav.y);
  console.info(
    `360 px deneyimler: ${rows} satır, ilk başlığın altı ${Math.round(title.y + title.height)} px, alt gezinme ${Math.round(nav.y)} px.`,
  );

  await page.getByRole('button', { name: 'Filtreler', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Filtreler' });
  const types = sheet.getByRole('group', { name: 'Deneyim türü' });
  const staj = types.getByRole('checkbox', { name: 'Staj', exact: true });
  const hackathon = types.getByRole('checkbox', { name: 'Hackathon', exact: true });
  const competition = types.getByRole('checkbox', { name: 'Yarışma', exact: true });
  for (const option of [staj, hackathon, competition]) {
    await option.check();
    expect(
      await option.evaluate((element) => element.closest('label')!.offsetHeight),
    ).toBeGreaterThanOrEqual(44);
  }
  const queryTypes = () => new URL(page.url()).searchParams.getAll('types').sort();
  await sheet.getByRole('button', { name: 'Uygula', exact: true }).click();
  await expect.poll(queryTypes).toEqual(['COMPETITION', 'HACKATHON', 'INTERNSHIP']);
  await expect(quick.getByRole('button', { name: 'Staj', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Filtreler (3)', exact: true }).click();
  for (const option of [staj, hackathon, competition]) await expect(option).toBeChecked();
  await sheet.getByRole('button', { name: 'Vazgeç', exact: true }).click();

  await quick.getByRole('button', { name: 'Staj', exact: true }).click();
  await expect.poll(queryTypes).toEqual(['COMPETITION', 'HACKATHON']);
  await page.getByRole('button', { name: 'Filtreler (2)', exact: true }).click();
  await expect(staj).not.toBeChecked();
  await expect(hackathon).toBeChecked();
  await expect(competition).toBeChecked();
});

test('klavyeyle mezun ve mentor aramasında odak canlı sonuç sayısına gelir', async ({ page }) => {
  await loginAs(page, 'student');
  for (const [route, label, count] of [
    ['/mezunlar', 'Mezun ara', /\d+ mezun/],
    ['/mentorlar', 'Mentor ara', /\d+ sonuç/],
  ] as const) {
    await page.goto(route);
    await waitForHydratedForm(page, 'Ara');
    const search = page.getByRole('searchbox', { name: label });
    const result = page.locator('main p[aria-live="polite"]').filter({ hasText: count });
    await expect(result).not.toBeFocused();
    await search.fill('ornek');
    await search.press('Enter');
    await page.waitForURL((url) => url.searchParams.get('q') === 'ornek');
    await expect(result).toBeFocused();
    await expect(result).toHaveAttribute('aria-atomic', 'true');

    await search.focus();
    await search.press('Enter');
    await expect(result).toBeFocused();
  }
});
