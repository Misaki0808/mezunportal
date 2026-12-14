import { waitForFormReady } from './hydration';
import { loginAs } from './login';
import { expect, test } from './fixture';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
test.afterAll(() => db.$disconnect());
test.describe.configure({ mode: 'serial' });

const login = loginAs;

test('deneyim: yaz → moderasyon → yayın → okuyucu anonim yazarı görmez', async ({
  page,
  browser,
}) => {
  test.setTimeout(60_000); // Üç oturumlu akış paralel derlemede 30 saniyeyi aşabilir.
  const student = await db.user.findUniqueOrThrow({
    where: { email: 'student@test.mezunportal.local' },
  });
  await db.experience.deleteMany({ where: { authorId: student.id } });
  // Günlük gönderim sınırı (kişi başı 3, İstanbul takvim günü): aynı veritabanında yinelenen koşular birbirini kilitlemesin.
  await db.rateLimit.deleteMany({ where: { key: { startsWith: 'app:experience-submit:' } } });
  const adminContext = await browser.newContext();
  const readerContext = await browser.newContext();
  const admin = await adminContext.newPage();
  const reader = await readerContext.newPage();
  try {
    await login(page, 'student');
    await page.goto('/deneyim/yeni');
    await waitForFormReady(page.getByRole('button', { name: 'Taslağı kaydet', exact: true }));
    await page.getByLabel(/Kurum ya da etkinlik adı/).fill('E2E Teknoloji A.Ş.');
    await page.getByLabel(/^Yıl/).fill('2025');
    await page.getByLabel(/^Dönem/).selectOption('SUMMER');
    await page.getByLabel(/Süre/).fill('8');
    await page.getByLabel(/^Ücret/).selectOption('PAID');
    await page.getByLabel(/Nasıl başvurdun/).selectOption('LINKEDIN_POST');
    await page.getByLabel(/Neler öğrendin/).fill('Takım içinde çalışmayı öğrendim.');
    await page.getByLabel(/Sonrakilere tavsiyen/).fill('Erken başvur.');
    await page.getByLabel('Anonim paylaş').check();
    await page.getByRole('button', { name: 'Moderasyona gönder' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Moderasyona gönder' }).click();
    await expect(
      page.getByRole('heading', { name: 'Deneyimin incelemeye gönderildi.' }),
    ).toBeVisible();
    const row = await db.experience.findFirstOrThrow({ where: { authorId: student.id } });
    expect(row).toMatchObject({ status: 'PENDING', isAnonymous: true });

    await login(admin, 'departmentAdmin');
    await admin.goto('/yonetim/deneyimler');
    await expect(admin.getByText('E2E Teknoloji A.Ş.', { exact: true }).first()).toBeVisible();
    await expect(admin.getByText('Yazar bilgisi moderasyonda gösterilmez.')).toBeVisible();
    await admin.getByRole('button', { name: 'Yayınla' }).first().click();
    await admin.getByRole('dialog').getByRole('button', { name: 'Yayınla' }).click();
    await expect(admin.getByText('Deneyim yayınlandı.')).toBeVisible();
    expect((await db.experience.findUniqueOrThrow({ where: { id: row.id } })).status).toBe(
      'PUBLISHED',
    );

    await page.goto('/deneyimlerim');
    await expect(page.getByText('Yayında', { exact: true }).first()).toBeVisible();

    await login(reader, 'alumniMentor');
    // APIResponse, sayfa başka bir yere geçse de gövdesini korur; goto yanıtının
    // gövdesini sonraki gezinme sırasında okumak Playwright'ta yarış oluşturur.
    const document = await reader.request.get(`/deneyim/${row.id}`);
    expect(document.ok()).toBe(true);
    expect(new URL(document.url()).pathname).toBe(`/deneyim/${row.id}`);
    const source = await document.text();
    const responses: Promise<{ body?: string; failed?: true }>[] = [];
    reader.on('response', (response) => {
      const type = response.headers()['content-type'] ?? '';
      const status = response.status();
      if (
        (type.includes('text/') || type.includes('json')) &&
        status >= 200 &&
        status < 300 &&
        status !== 204
      ) {
        responses.push(
          response.text().then(
            (body) => ({ body }),
            () => ({ failed: true as const }),
          ),
        );
      }
    });
    await reader.goto(`/deneyim/${row.id}`, { waitUntil: 'networkidle' });
    const flight = await reader.evaluate(async (id) => {
      const response = await fetch(`/deneyim/${id}`, { headers: { RSC: '1' } });
      return response.text();
    }, row.id);
    await expect(reader.getByRole('heading', { name: 'E2E Teknoloji A.Ş.' })).toBeVisible();
    await expect(reader.getByText('Anonim paylaşıldı')).toBeVisible();
    const html = await reader.content();
    const captured = await Promise.all(responses);
    expect(captured.some((response) => response.failed)).toBe(false);
    for (const body of [html, source, flight, ...captured.map((response) => response.body ?? '')]) {
      expect(body).not.toContain(student.name);
      expect(body).not.toContain(student.email);
      expect(body).not.toContain(student.id);
    }
    expect(
      await reader.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  } finally {
    await adminContext.close();
    await readerContext.close();
  }
});

// Kart 275: adım göstergesi ekran genişliğine (md) bağlıyken yatay liste (en dar hâli ≈ 629 px) 472 px'lik form sütunundan taşıyordu;
// sayfa yatay kayması yalnız kabın sol kenarı + 629 px görüntü alanını aştığı genişliklerde (768, 769, 1024, 1025) göründü.
test('deneyim yazma: adım göstergesi 360–1280 arası ne sayfayı ne kendi kabını taşırır', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await login(page, 'student');
  for (const width of [360, 390, 600, 767, 768, 769, 800, 1023, 1024, 1025, 1280]) {
    await page.setViewportSize({ width, height: 1024 });
    await page.goto('/deneyim/yeni');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('navigation', { name: 'Adımlar' })).toBeVisible();
    const m = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label="Adımlar"]')!;
      const list = nav.querySelector('ol')!;
      const summary = nav.querySelector('p')!;
      const listShown = getComputedStyle(list).display !== 'none';
      return {
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        listShown,
        listOverflow: listShown ? list.scrollWidth - list.clientWidth : 0,
        summaryShown: summary.getBoundingClientRect().width > 0,
      };
    });
    expect(m.pageOverflow, `sayfa taşması (${width} px)`).toBeLessThanOrEqual(0);
    expect(m.listOverflow, `liste kabından taşması (${width} px)`).toBeLessThanOrEqual(0);
    // Tam olarak biri görünür: özet ya da liste.
    expect(m.listShown !== m.summaryShown, `özet/liste (${width} px)`).toBe(true);
  }
});

test('deneyimlerim yanıtı gelince gözatılan sekme konumu korunur', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await loginAs(page, 'student');
  await page.goto('/deneyimlerim', { waitUntil: 'networkidle' });
  const responded = Promise.withResolvers<void>();
  const requested = Promise.withResolvers<void>();
  await page.route('**/deneyimlerim*', async (route) => {
    if (route.request().headers()['next-action']) {
      requested.resolve();
      await responded.promise;
    }
    await route.continue();
  });

  const strip = page.getByRole('tablist');
  const draft = strip.getByRole('tab', { name: 'Taslak', exact: true });
  const panel = page.getByRole('tabpanel', { name: 'Taslak' });
  const body = panel.locator('[aria-busy]').first();
  const scrollLeft = () => strip.evaluate((element) => Math.round(element.scrollLeft));
  try {
    await draft.click();
    await requested.promise;
    await expect(body).toHaveAttribute('aria-busy', 'true');
    await page.getByRole('button', { name: 'Sonraki sekmeler' }).click();
    await expect.poll(scrollLeft).toBeGreaterThan(200);
    const browsed = await scrollLeft();

    responded.resolve();
    await expect(body).toHaveAttribute('aria-busy', 'false');
    const afterResponse = await strip.evaluate(async (element) => {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      return Math.round(element.scrollLeft);
    });
    expect(afterResponse).toBe(browsed);
    await expect(draft).toHaveAttribute('aria-selected', 'true');
    console.info(
      `360 px deneyim sekmeleri: gözatma ${browsed} px, yanıttan sonra ${afterResponse} px.`,
    );
  } finally {
    responded.resolve();
  }
});
