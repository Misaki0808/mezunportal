import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { expect, test, type Page } from './fixture';
import { PrismaClient } from '../../src/generated/prisma/client';
import { loginAs } from './login';
import { waitForHydratedControl, waitForHydratedForm } from './hydration';
import { watchPageErrors } from './page-errors';
import messages from '../../messages/tr.json' with { type: 'json' };

/**
 * Kullanım hissi (kart 207): ana eylemlerde geri bildirim anları 390 px'te ölçülür ve korunur.
 *  - bekleyen düğme: basınca ANINDA `aria-busy` (sunucu eylemi yavaşlatılarak ölçülür)
 *  - çift tıklama: tek istek
 *  - başarı: toast (yönlendirmede de görünür)
 *  - hata sonrası: girilen veri korunur, kararlı hata metni görünür, yakalanmamış hata yok
 *  - düzen zıplaması (CLS) eşiği
 * Sunucu eylemi = `next-action` başlıklı POST; yavaşlatma/kesme `page.route` ile yapılır.
 */
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
test.afterAll(() => db.$disconnect());
test.use({ viewport: { width: 390, height: 844 } });

const SERVER_ERROR = messages.errors.codes.SERVER_UNEXPECTED;
const SLOW_MS = 900;

const login = loginAs;

/** Sunucu eylemi POST'larını sayar, yavaşlatır ya da keser. */
async function watchActions(page: Page) {
  const state = { delay: 0, abort: false, posts: 0, uncaught: watchPageErrors(page) };
  await page.route('**/*', async (route) => {
    const request = route.request();
    if (request.method() === 'POST' && request.headers()['next-action']) {
      state.posts += 1;
      if (state.abort) return route.abort('failed');
      if (state.delay) await new Promise((resolve) => setTimeout(resolve, state.delay));
    }
    await route.continue();
  });
  return state;
}

test('sayfa hata ölçümü yalnız yerel Next geliştirme tanılamasını dışlar, gerçek hatayı korur', async ({
  page,
}) => {
  // Ürün betiği olmayan aynı kökenli sayfa: ölçüm kanalının kendisini gerçek pageerror olaylarıyla sınar.
  await page.route('**/__test_page_errors', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<main>Sentetik hata ölçümü</main>' }),
  );
  await page.goto('/__test_page_errors');
  const errors = watchPageErrors(page);
  const { host, origin } = new URL(page.url());
  const other = new URL(origin);
  other.port = String(Number(other.port) + 1);
  const cases = [
    {
      message: `Fetch API cannot load ${origin}/__nextjs_original-stack-frames due to access control checks.`,
      ignored: true,
    },
    {
      message: `/${host}/__nextjs_original-stack-frames due to access control checks.`,
      ignored: true,
    },
    { message: 'Gerçek uygulama hatası korunmalı', ignored: false },
    {
      message: `Fetch API cannot load ${origin}/api/profile due to access control checks.`,
      ignored: false,
    },
    {
      message: `Fetch API cannot load ${other.origin}/__nextjs_original-stack-frames due to access control checks.`,
      ignored: false,
    },
    { message: 'Failed to fetch', ignored: false, typeError: true },
  ];
  const genuine: string[] = [];
  for (const entry of cases) {
    const emitted = page.waitForEvent('pageerror');
    await page.evaluate(
      ({ message, typeError }) => {
        setTimeout(() => {
          if (typeError) throw new TypeError(message);
          throw new Error(message);
        }, 0);
      },
      { message: entry.message, typeError: entry.typeError ?? false },
    );
    const error = await emitted;
    // Karşılaştırma tarayıcının gerçekten ilettiği ham olayladır: WebKit URL içeren iletiyi kesebiliyor.
    if (!entry.ignored) genuine.push(error.message);
    expect(errors, entry.message).toEqual(genuine);
  }
  expect(genuine).toHaveLength(4);
});

/**
 * Bekleyen durumun ANINDA göründüğünü doğrular (eylem yavaşken; yoksa düğme "donmuş" hissi verir). Bekleyen düğmenin adı
 * değişebilir ("Katılıyorum" → "Kaydediliyor…"): ada değil `aria-busy` taşıyan GÖRÜNÜR düğmeye bakılır (kapalı katlanır
 * bölümlerdeki ya da kapalı çekmecelerdeki bekleyen düğmeler kullanıcıya görünmez, sayılmaz).
 */
async function expectPendingNow(page: Page) {
  await expect
    .soft(
      page.locator('button[aria-busy="true"]:visible').first(),
      'basınca anında bekleyen düğme (aria-busy)',
    )
    .toBeVisible({ timeout: 500 });
}

test.describe('kullanım hissi: geri bildirim anları (390)', () => {
  test('randevu iste: çift tıklama tek istek, ağ hatasında not korunur', async ({ page }) => {
    test.setTimeout(120_000);
    const mentor = await db.user.findUniqueOrThrow({
      where: { email: 'alumni-mentor@test.mezunportal.local' },
    });
    const student = await db.user.findUniqueOrThrow({
      where: { email: 'student@test.mezunportal.local' },
    });
    const original = await db.mentorProfile.findUniqueOrThrow({ where: { userId: mentor.id } });
    // Mentorun hazır müsaitlik kuralları (seed ya da önceki spec bırakır) çakışma kısıtına takılır: önce saklanır, sonunda geri yazılır.
    const savedRules = await db.availabilityRule.findMany({ where: { mentorId: mentor.id } });
    const ruleIds: string[] = [];
    const note = `Hisset ${randomUUID()}`;
    try {
      await db.availabilityRule.deleteMany({ where: { mentorId: mentor.id } });
      await db.mentorProfile.update({
        where: { userId: mentor.id },
        data: {
          isActive: true,
          pausedUntil: null,
          monthlyCapacity: 40,
          sessionMinutes: 30,
          meetingModes: ['ONLINE'],
        },
      });
      for (let weekday = 1; weekday <= 7; weekday++) {
        const rule = await db.availabilityRule.create({
          data: { mentorId: mentor.id, weekday, startMinute: 540, endMinute: 1020 },
        });
        ruleIds.push(rule.id);
      }
      await login(page, 'student');
      await page.goto(`/randevu-al/${mentor.id}`, { waitUntil: 'networkidle' });
      const state = await watchActions(page);
      await page
        .getByRole('radio', { name: /saatini seç/ })
        .first()
        .click();
      const field = page.getByLabel(/Mentora not/);
      await field.fill(note);
      state.abort = true;
      await page.getByRole('button', { name: 'İsteği gönder' }).click();
      await expect(page.getByText(SERVER_ERROR)).toBeVisible();
      await expect(field).toHaveValue(note);
      state.abort = false;
      state.delay = SLOW_MS;
      await page.getByRole('button', { name: 'İsteği gönder' }).dblclick();
      await expectPendingNow(page);
      await expect(page.getByRole('heading', { name: 'Talebin gönderildi' })).toBeVisible();
      await expect(
        page.getByRole('region', { name: 'Bildirimler' }).getByText('Talebin gönderildi'),
      ).toBeVisible();
      expect(state.posts).toBe(2);
      expect(state.uncaught).toEqual([]);
    } finally {
      await db.appointment.deleteMany({
        where: { mentorId: mentor.id, menteeId: student.id, menteeNote: note },
      });
      await db.availabilityRule.deleteMany({ where: { id: { in: ruleIds } } });
      if (savedRules.length) await db.availabilityRule.createMany({ data: savedRules });
      await db.mentorProfile.update({
        where: { userId: mentor.id },
        data: {
          isActive: original.isActive,
          pausedUntil: original.pausedUntil,
          monthlyCapacity: original.monthlyCapacity,
          sessionMinutes: original.sessionMinutes,
          meetingModes: original.meetingModes,
        },
      });
    }
  });

  test('iletişim iste: çift tıklama tek istek, ağ hatasında not korunur', async ({ page }) => {
    test.setTimeout(120_000);
    const target = await db.user.findUniqueOrThrow({
      where: { email: 'alumni-mentor@test.mezunportal.local' },
    });
    const student = await db.user.findUniqueOrThrow({
      where: { email: 'student@test.mezunportal.local' },
    });
    const original = await db.fieldVisibility.findUnique({
      where: { userId_field: { userId: target.id, field: 'EMAIL' } },
    });
    const note = `Hisset ${randomUUID()}`;
    try {
      await db.fieldVisibility.upsert({
        where: { userId_field: { userId: target.id, field: 'EMAIL' } },
        create: { userId: target.id, field: 'EMAIL', level: 'ON_APPROVED_REQUEST' },
        update: { level: 'ON_APPROVED_REQUEST' },
      });
      await login(page, 'student');
      await page.goto(`/iletisim-iste/${target.id}`, { waitUntil: 'networkidle' });
      await waitForHydratedForm(page, 'Talep gönder');
      const state = await watchActions(page);
      await page.getByRole('checkbox', { name: 'E-posta', exact: true }).check();
      const field = page.getByLabel('Kısa not');
      await field.fill(note);
      state.abort = true;
      await page.getByRole('button', { name: 'Talep gönder' }).click();
      await expect(page.getByText(SERVER_ERROR)).toBeVisible();
      await expect(field).toHaveValue(note);
      state.abort = false;
      state.delay = SLOW_MS;
      await page.getByRole('button', { name: 'Talep gönder' }).dblclick();
      await expectPendingNow(page);
      await expect(
        page.getByRole('region', { name: 'Bildirimler' }).getByText('Talebin gönderildi.'),
      ).toBeVisible();
      expect(state.posts).toBe(2);
      expect(state.uncaught).toEqual([]);
    } finally {
      await db.contactRequest.deleteMany({
        where: { requesterId: student.id, targetId: target.id, message: note },
      });
      if (original)
        await db.fieldVisibility.update({
          where: { id: original.id },
          data: { level: original.level },
        });
      else await db.fieldVisibility.deleteMany({ where: { userId: target.id, field: 'EMAIL' } });
    }
  });

  test('etkinliğe katıl: bekleyen düğme, tek istek, başarı bildirimi; hatada kod korunur', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const student = await db.user.findUniqueOrThrow({
      where: { email: 'student@test.mezunportal.local' },
    });
    await db.campusEventRegistration.deleteMany({ where: { userId: student.id } });
    try {
      await login(page, 'student');
      const state = await watchActions(page);
      await page.goto('/etkinlikler', { waitUntil: 'networkidle' });
      await page.goto(
        (await page.locator('a[href^="/etkinlikler/"]').first().getAttribute('href'))!,
        {
          waitUntil: 'networkidle',
        },
      );
      state.delay = SLOW_MS;
      const join = page.getByRole('button', { name: 'Katılıyorum' });
      await join.dblclick();
      await expectPendingNow(page);
      await expect.soft(page.getByText('Kaydın alındı.')).toBeVisible();
      expect.soft(state.posts, 'çift tıklama tek istek').toBe(1);
      // Hata sonrası: girilen kod korunur, kararlı hata metni görünür, yakalanmamış hata yok.
      state.delay = 0;
      state.abort = true;
      const code = page.getByLabel('Altı haneli katılım kodu');
      await code.fill('123456');
      await page.getByRole('button', { name: 'Katılımı doğrula' }).click();
      await expect.soft(page.getByText(SERVER_ERROR)).toBeVisible();
      await expect.soft(code).toHaveValue('123456');
      expect.soft(state.uncaught, 'yakalanmamış hata').toEqual([]);
    } finally {
      await db.campusEventRegistration.deleteMany({ where: { userId: student.id } });
    }
  });

  test('bildirim tercihi kaydet: bekleyen düğme, başarı bildirimi, hatada seçim korunur', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await login(page, 'student');
    const state = await watchActions(page);
    await page.goto('/hesap/bildirimler', { waitUntil: 'networkidle' });
    // İlk ETKİN anahtar (zorunlu bildirimler kapalı olabilir).
    const toggle = page.locator('input[role="switch"]:not(:disabled)').first();
    const initial = await toggle.isChecked();
    await toggle.click();
    state.delay = SLOW_MS;
    const save = page.getByRole('button', { name: messages.notifications.save });
    await save.click();
    await expectPendingNow(page);
    await expect.soft(page.getByText(messages.notifications.saved)).toBeVisible();
    // Hata: seçim değiştirilir, kayıt kesilir → seçim ekranda kalır, hata görünür.
    state.delay = 0;
    state.abort = true;
    await toggle.click();
    const changed = await toggle.isChecked();
    await save.click();
    await expect.soft(page.getByText(SERVER_ERROR)).toBeVisible();
    expect.soft(await toggle.isChecked(), 'hata sonrası seçim korunur').toBe(changed);
    expect.soft(state.uncaught, 'yakalanmamış hata').toEqual([]);
    // Eski haline döndür.
    state.abort = false;
    if ((await toggle.isChecked()) !== initial) await toggle.click();
    if ((await toggle.isChecked()) !== initial) await toggle.click();
    await save.click();
    await expect(page.getByText(messages.notifications.saved).first()).toBeVisible();
  });

  test('profil kaydet: bekleyen düğme, "Profilin güncellendi" bildirimi; hatada çekmece ve metin korunur', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const student = await db.user.findUniqueOrThrow({
      where: { email: 'student@test.mezunportal.local' },
    });
    const before = await db.profile.findUnique({
      where: { userId: student.id },
      select: { headline: true },
    });
    try {
      await login(page, 'student');
      const state = await watchActions(page);
      await page.goto('/profil', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: messages.profile.my.editShortcut }).first().click();
      const headline = page.getByLabel(messages.profile.fields.headline);
      await headline.fill(`Deneme ${randomUUID().slice(0, 6)}`);
      state.delay = SLOW_MS;
      const save = page.getByRole('button', { name: messages.profile.my.save, exact: true });
      await save.click();
      await expectPendingNow(page);
      await expect.soft(page.getByText('Profilin güncellendi.')).toBeVisible();
      // Hata: çekmece açık kalır, yazılan metin silinmez.
      await page.getByRole('button', { name: messages.profile.my.editShortcut }).first().click();
      state.delay = 0;
      state.abort = true;
      const typed = `Kesilen ${randomUUID().slice(0, 6)}`;
      await headline.fill(typed);
      await page.getByRole('button', { name: messages.profile.my.save, exact: true }).click();
      await expect.soft(page.getByText(SERVER_ERROR)).toBeVisible();
      await expect.soft(headline).toHaveValue(typed);
      expect.soft(state.uncaught, 'yakalanmamış hata').toEqual([]);
    } finally {
      await db.profile.updateMany({
        where: { userId: student.id },
        data: { headline: before?.headline ?? null },
      });
    }
  });

  test('yönetim onay: gerekçesiz onay sunucuya gitmez; hatada pencere ve gerekçe korunur; başarıda bildirim ve temizlik', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const pending = await db.campusEvent.findFirst({
      where: { title: { contains: 'inceleme bekliyor' } },
    });
    test.skip(!pending, 'Faz 2 deneme verisi (db:seed) gerekli');
    try {
      await login(page, 'systemAdmin');
      const state = await watchActions(page);
      await page.goto('/yonetim/etkinlikler', { waitUntil: 'networkidle' });
      const row = page.locator('li').filter({ hasText: pending!.title });
      await row.getByRole('button', { name: 'Onayla' }).click();
      const dialog = page.getByRole('dialog');
      // Gerekçesiz onay: pencerede açık sebep, sunucuya istek yok.
      await dialog.getByRole('button', { name: 'Onayla' }).click();
      await expect.soft(dialog.getByRole('alert')).toBeVisible();
      expect(state.posts, 'gerekçesiz onay sunucuya gitmez').toBe(0);
      const reason = dialog.getByLabel(/İşlem gerekçesi/);
      await reason.fill('Uygun bulundu');
      state.abort = true;
      await dialog.getByRole('button', { name: 'Onayla' }).click();
      await expect.soft(dialog.getByText(SERVER_ERROR)).toBeVisible();
      await expect.soft(reason, 'hata sonrası gerekçe korunur').toHaveValue('Uygun bulundu');
      state.abort = false;
      state.delay = SLOW_MS;
      await dialog.getByRole('button', { name: 'Onayla' }).dblclick();
      await expectPendingNow(page);
      await expect.soft(page.getByText('Etkinlik yayınlandı.')).toBeVisible();
      await expect.soft(dialog, 'başarıda pencere kapanır').toBeHidden();
      // Toast, router.refresh tamamlanmadan görünebilir. Eski satırı sonraki karar sanma.
      await expect(row.getByRole('button', { name: 'Onayla' })).toHaveCount(0);
      await page.waitForLoadState('networkidle');
      // Sonraki karar temiz açılır: eski gerekçe taşınmaz.
      const next = page
        .locator('li')
        .filter({ has: page.getByRole('button', { name: 'Onayla' }) })
        .first();
      if (await next.count()) {
        await next.getByRole('button', { name: 'Onayla' }).click();
        await expect
          .soft(
            page.getByRole('dialog').getByLabel(/İşlem gerekçesi/),
            'sonraki karar gerekçesiz açılır',
          )
          .toHaveValue('');
      }
      expect(state.posts, 'çift tıklama tek istek (hatalı denemeden sonra 1)').toBe(2);
    } finally {
      await db.campusEvent.update({ where: { id: pending!.id }, data: { status: 'PENDING' } });
    }
  });

  test('ilan ver: bekleyen düğme, yönlendirmede de görünen başarı bildirimi; hatada form korunur', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const title = `Hissi ${randomUUID().replaceAll('-', '').slice(0, 8)}`;
    try {
      await login(page, 'alumniMentor');
      const state = await watchActions(page);
      await page.goto('/ilanlar/yeni', { waitUntil: 'networkidle' });
      await waitForHydratedControl(page, 'Devam et');
      await page.getByRole('radio', { name: /Başka bir sitede/ }).check();
      await page.getByLabel('Pozisyon adı').fill(title);
      await page.getByLabel('Kurum adı').fill('Örnek Teknoloji');
      await page.getByRole('button', { name: 'Devam et' }).click();
      await page
        .getByLabel('Açıklama')
        .fill(
          'Öğrenciler için ekip çalışması ve yazılım geliştirme odaklı örnek bir staj fırsatıdır.',
        );
      await page.getByLabel('Konum', { exact: true }).fill('İstanbul');
      const deadline = new Date();
      deadline.setUTCDate(deadline.getUTCDate() + 20);
      await page.getByLabel('Son başvuru tarihi').fill(deadline.toISOString().slice(0, 10));
      await page
        .getByRole('checkbox', { name: /Yönetim Bilişim Sistemleri/ })
        .first()
        .check();
      await page.getByRole('checkbox', { name: 'Yazılım geliştirme' }).check();
      await page.getByLabel('İlanın asıl sayfası').fill('https://example.org/staj');
      await page.getByRole('button', { name: 'Devam et' }).click();
      // Hata: gönderim kesilir → ilan formu ekranda, veri korunur, hata görünür, yönlendirme yok.
      state.abort = true;
      await page.getByRole('button', { name: 'İncelemeye gönder' }).click();
      await expect.soft(page.getByText(SERVER_ERROR).first()).toBeVisible();
      expect.soft(page.url()).toContain('/ilanlar/yeni');
      expect.soft(state.uncaught, 'yakalanmamış hata').toEqual([]);
      // Başarı: yavaş eylem → bekleyen düğme, sonra yönlendirme + toast.
      state.abort = false;
      state.delay = SLOW_MS;
      const send = page.getByRole('button', { name: 'İncelemeye gönder' });
      await send.dblclick();
      await expectPendingNow(page);
      await page.waitForURL((url) => url.pathname === '/ilanlarim' && url.searchParams.has('ilan'));
      await expect.soft(page.getByText('İlanın incelemeye gönderildi.')).toBeVisible();
    } finally {
      const record = await db.jobPosting.findFirst({ where: { title }, select: { id: true } });
      if (record) {
        await db.pointEntry.deleteMany({
          where: { sourceType: 'JOB_POSTING', sourceId: record.id },
        });
        await db.jobPosting.deleteMany({ where: { id: record.id } });
      }
    }
  });
});

test.describe('düzen zıplaması (CLS, 390)', () => {
  const CLS_BUDGET = 0.1; // Google "iyi" eşiği
  async function clsOf(page: Page, path: string) {
    await page.goto(path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    return page.evaluate(() => (window as unknown as { __cls: number }).__cls);
  }

  test('ana ekranlar yüklenirken düzen zıplamaz', async ({ page }) => {
    test.setTimeout(240_000);
    await page.addInitScript(() => {
      (window as unknown as { __cls: number }).__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as {
          value: number;
          hadRecentInput: boolean;
        }[])
          if (!entry.hadRecentInput) (window as unknown as { __cls: number }).__cls += entry.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await login(page, 'student');
    const report: Record<string, number> = {};
    for (const path of [
      '/hesap',
      '/profil',
      '/ilanlar',
      '/sirketler',
      '/mulakat-tuyolari',
      '/basvuru-takvimi',
      '/ders-rehberi',
      '/etkinlikler',
      '/hesap/bildirimler',
    ]) {
      report[path] = Number((await clsOf(page, path)).toFixed(4));
      expect
        .soft(report[path], `${path}: CLS ${report[path]} (bütçe ${CLS_BUDGET})`)
        .toBeLessThan(CLS_BUDGET);
    }
    test.info().annotations.push({ type: 'CLS', description: JSON.stringify(report) });
    process.stdout.write(`CLS ${JSON.stringify(report)}\n`);
  });
});
