import { waitForFormReady } from './hydration';
import { loginAs } from './login';
import { startEmailWorker, stopEmailWorker } from './email-worker';
import { expect, test } from './fixture';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
test.afterAll(() => db.$disconnect());
test.describe.configure({ mode: 'serial' });

const login = loginAs;

test('randevu: mentor müsaitlik açar → öğrenci slot seçip talep eder → mentor onaylar', async ({
  browser,
}) => {
  test.setTimeout(120_000); // İki oturum, soğuk derleme ve Mailpit teslimi.
  const mentor = await db.user.findUniqueOrThrow({
    where: { email: 'alumni-mentor@test.mezunportal.local' },
  });
  const student = await db.user.findUniqueOrThrow({
    where: { email: 'student@test.mezunportal.local' },
  });
  await db.appointment.deleteMany({
    where: { mentorId: mentor.id, status: { in: ['REQUESTED', 'CONFIRMED'] } },
  });
  await db.availabilityRule.deleteMany({ where: { mentorId: mentor.id } });
  await db.mentorProfile.update({
    where: { userId: mentor.id },
    data: {
      isActive: true,
      pausedUntil: null,
      monthlyCapacity: 40,
      sessionMinutes: 30,
      meetingModes: ['ONLINE'],
      inPersonNote: null,
    },
  });
  await db.rateLimit.deleteMany({});

  const mentorContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const studentContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const worker = startEmailWorker();
  const m = await mentorContext.newPage();
  const s = await studentContext.newPage();
  try {
    // 1) Mentor haftalık müsaitliği gün listesinden açar.
    await login(m, 'alumniMentor');
    await m.goto('/hesap', { waitUntil: 'networkidle' });
    await m.getByRole('link', { name: /Müsaitliğim/ }).click();
    await expect(m).toHaveURL(/\/mentor\/ayarlar$/);
    await waitForFormReady(m.getByRole('switch', { name: 'Pazartesi günü müsait' }));
    for (const day of ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']) {
      await m.getByRole('switch', { name: `${day} günü müsait` }).check();
    }
    await m.getByRole('button', { name: 'Haftalık saatleri kaydet' }).click();
    await expect(m.getByText('Kaydedildi.')).toBeVisible();
    expect(await db.availabilityRule.count({ where: { mentorId: mentor.id } })).toBe(7);

    // 2) Öğrenci slot seçip talep eder.
    await login(s, 'student');
    await s.goto('/hesap');
    await expect(s.getByRole('link', { name: /Müsaitliğim/ })).toHaveCount(0);
    await expect(s.getByRole('link', { name: /Randevularım/ })).toHaveAttribute(
      'href',
      '/randevular',
    );
    await s.goto('/mentorlar');
    const card = s
      .locator('article')
      .filter({ has: s.getByRole('heading', { name: mentor.name, exact: true }) })
      .first();
    await expect(card.getByRole('link', { name: /^Randevu iste: / })).toHaveAttribute(
      'href',
      `/randevu-al/${mentor.id}`,
    );
    await card.getByRole('link', { name: 'Profili gör' }).click();
    await expect(s).toHaveURL(new RegExp(`/uye/${mentor.id}$`));
    await s.waitForLoadState('networkidle');
    await s
      .getByRole('region', { name: 'Mentorla görüş' })
      .getByRole('link', { name: 'Randevu iste', exact: true })
      .click();
    await expect(s).toHaveURL(new RegExp(`/randevu-al/${mentor.id}$`));
    await waitForFormReady(s.getByRole('radio', { name: /saatini seç/ }).first());
    await expect(
      s.getByText(
        `${mentor.name} tarafından uygun olduğu belirtilen saatlerden birini seç. ${mentor.name} onaylayınca randevu kesinleşir.`,
      ),
    ).toBeVisible();
    await expect(s.getByText('Saatler İstanbul saatidir.')).toBeVisible();
    await s
      .getByRole('radio', { name: /saatini seç/ })
      .first()
      .click();
    const note = s.getByLabel(/Mentora not/);
    await note.fill('İ'.repeat(501));
    await s.getByRole('button', { name: 'Randevu talep et' }).click();
    await expect(note).toHaveValue('İ'.repeat(501));
    await expect(note).toBeFocused();
    await expect(note).toHaveAccessibleDescription(/En fazla 500 karakter yaz/);
    await note.fill('İ'.normalize('NFD').repeat(251));
    await s.getByRole('button', { name: 'Randevu talep et' }).click();
    await expect(s.getByRole('heading', { name: 'Talebin gönderildi' })).toBeVisible();
    const row = await db.appointment.findFirstOrThrow({
      where: { mentorId: mentor.id, menteeId: student.id, status: 'REQUESTED' },
    });
    expect(row.status).toBe('REQUESTED');
    expect(row.menteeNote).toBe('İ'.repeat(251));
    await s.goto('/randevular');
    await expect(s.getByText('Yanıt bekliyor').first()).toBeVisible();
    // Öğrencinin telefon çubuğunda "Randevular" sekmesi yoktur; ekran "Daha fazla"dadır (kart 618).
    await expect(
      s
        .getByRole('navigation', { name: 'Ana gezinme' })
        .getByRole('button', { name: 'Daha fazla' }),
    ).toHaveAttribute('aria-current', 'true');

    // 3) Mentor gelen talebi açıp onaylar.
    await m.goto('/randevular');
    await m.waitForLoadState('networkidle');
    await expect(m.getByText('Yanıt bekliyor').first()).toBeVisible();
    await m.goto(`/randevular/${row.id}`);
    await waitForFormReady(m.getByRole('button', { name: 'Onayla' }));
    await expect(m.getByText('İ'.repeat(251))).toBeVisible();
    await m.getByRole('button', { name: 'Onayla' }).click();
    await expect(m.getByText('Onaylandı').first()).toBeVisible();
    expect((await db.appointment.findUniqueOrThrow({ where: { id: row.id } })).status).toBe(
      'CONFIRMED',
    );

    await expect(
      m.getByText(
        'Gelemeyeceksen randevuyu iptal et; öğrenciye haber gider. İstersen nedenini yazabilirsin.',
      ),
    ).toBeVisible();

    // 4) Öğrenci Giden sekmesinde onaylı randevuyu görür.
    await s.goto('/randevular');
    await s.waitForLoadState('networkidle');
    await expect(s.getByText('Onaylandı').first()).toBeVisible();
    await s.goto('/hesap/bildirimler');
    await expect(s.getByRole('switch', { name: /Randevular/ })).toBeEnabled();
    await expect(
      s.getByText('Randevu talepleri, onaylar, değişiklikler ve yaklaşan randevu hatırlatmaları.'),
    ).toBeVisible();

    // 5) Mentor gerekçeyle iptal eder; öğrenciye bildirim ve gerçek Mailpit e-postası ulaşır.
    const reason = `Deneme iptali ${row.id}`;
    const started = Date.now();
    await m.getByRole('button', { name: 'Randevuyu iptal et' }).click();
    await m.getByLabel('İptal nedeni (isteğe bağlı)').fill(reason);
    await m.getByRole('button', { name: 'Evet, iptal et' }).click();
    await expect(m.getByText('İptal edildi').first()).toBeVisible();
    expect(
      await db.inAppNotification.count({
        where: { userId: student.id, kind: 'appointmentCancelled', refId: row.id },
      }),
    ).toBe(1);
    await expect
      .poll(
        async () => {
          const response = await fetch('http://127.0.0.1:8025/api/v1/messages?limit=100');
          const list = await response.json();
          const matches = list.messages.filter(
            (item: { To: { Address: string }[]; Created: string; Subject: string }) =>
              item.To.some((to) => to.Address.toLowerCase() === student.email.toLowerCase()) &&
              Date.parse(item.Created) >= started - 5000 &&
              item.Subject === 'Randevu iptal edildi',
          );
          for (const item of matches) {
            const detail = await (
              await fetch(`http://127.0.0.1:8025/api/v1/message/${item.ID}`)
            ).json();
            if ((detail.Text as string).includes(reason)) return true;
          }
          return false;
        },
        { timeout: 45_000, message: 'Öğrenciye iptal e-postası Mailpit üzerinden ulaşmadı.' },
      )
      .toBe(true);
  } finally {
    await db.appointment.deleteMany({
      where: { mentorId: mentor.id, status: { in: ['REQUESTED', 'CONFIRMED'] } },
    });
    await stopEmailWorker(worker);
    await mentorContext.close();
    await studentContext.close();
  }
});

test('inceleyici: iki oturum aynı slot için yarışır; kaybeden SLOT_TAKEN görür ve liste yenilenir', async ({
  browser,
}) => {
  test.setTimeout(90000);
  const mentor = await db.user.findUniqueOrThrow({
    where: { email: 'alumni-mentor@test.mezunportal.local' },
  });
  const actorIds = (
    await db.user.findMany({
      where: {
        email: { in: ['student@test.mezunportal.local', 'senior-mentor@test.mezunportal.local'] },
      },
      select: { id: true },
    })
  ).map((row) => row.id);
  const beforeIds = (
    await db.appointment.findMany({ where: { mentorId: mentor.id }, select: { id: true } })
  ).map((row) => row.id);
  const profile = await db.mentorProfile.findUniqueOrThrow({ where: { userId: mentor.id } });
  const rules = await db.availabilityRule.findMany({ where: { mentorId: mentor.id } });
  const contexts = await Promise.all(
    [1, 2].map(() => browser.newContext({ viewport: { width: 390, height: 844 } })),
  );
  const pages = await Promise.all(contexts.map((context) => context.newPage()));
  try {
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
    await db.availabilityRule.deleteMany({ where: { mentorId: mentor.id } });
    await db.availabilityRule.createMany({
      data: Array.from({ length: 7 }, (_, i) => ({
        mentorId: mentor.id,
        weekday: i + 1,
        startMinute: 540,
        endMinute: 1020,
        mode: null,
      })),
    });
    await login(pages[0]!, 'student');
    await login(pages[1]!, 'seniorMentor');
    for (const page of pages) {
      await page.goto(`/randevu-al/${mentor.id}`);
      await waitForFormReady(page.getByRole('radio', { name: /saatini seç/ }).first());
    }
    const label = await pages[0]!
      .getByRole('radio', { name: /saatini seç/ })
      .first()
      .getAttribute('aria-label');
    for (const page of pages) await page.getByRole('radio', { name: label!, exact: true }).click();
    let arrived = 0,
      release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const refreshed: boolean[] = [false, false];
    for (const [index, page] of pages.entries()) {
      page.on('response', (response) => {
        if (
          response.url().includes('/randevu-al/') &&
          response.request().method() === 'GET' &&
          response.request().headers().rsc === '1'
        )
          refreshed[index] = true;
      });
      await page.route('**/randevu-al/*', async (route) => {
        if (route.request().method() === 'POST' && route.request().headers()['next-action']) {
          arrived++;
          if (arrived === 2) release();
          await gate;
        }
        await route.continue();
      });
    }
    await Promise.all(
      pages.map((page) => page.getByRole('button', { name: 'Randevu talep et' }).click()),
    );
    await expect
      .poll(
        async () =>
          await db.appointment.count({
            where: {
              mentorId: mentor.id,
              menteeId: { in: actorIds },
              status: 'REQUESTED',
              id: { notIn: beforeIds },
            },
          }),
      )
      .toBe(1);
    await expect
      .poll(async () =>
        (
          await Promise.all(
            pages.map((page) => page.getByRole('heading', { name: 'Talebin gönderildi' }).count()),
          )
        ).reduce((a, b) => a + b, 0),
      )
      .toBe(1);
    const loser = (await pages[0]!.getByRole('heading', { name: 'Talebin gönderildi' }).count())
      ? 1
      : 0;
    await expect(
      pages[loser]!.getByRole('alert').filter({ hasText: /az önce başkası tarafından alındı/ }),
    ).toHaveText(/az önce başkası tarafından alındı/);
    await expect(pages[loser]!.getByRole('radio', { name: label!, exact: true })).toHaveCount(0);
    await expect.poll(() => refreshed[loser]).toBe(true);
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
    await db.appointment.deleteMany({
      where: { mentorId: mentor.id, menteeId: { in: actorIds }, id: { notIn: beforeIds } },
    });
    await db.availabilityRule.deleteMany({ where: { mentorId: mentor.id } });
    if (rules.length)
      await db.availabilityRule.createMany({
        data: rules.map(({ mentorId, weekday, startMinute, endMinute, mode }) => ({
          mentorId,
          weekday,
          startMinute,
          endMinute,
          mode,
        })),
      });
    await db.mentorProfile.update({
      where: { userId: mentor.id },
      data: {
        isActive: profile.isActive,
        pausedUntil: profile.pausedUntil,
        monthlyCapacity: profile.monthlyCapacity,
        sessionMinutes: profile.sessionMinutes,
        meetingModes: profile.meetingModes,
      },
    });
  }
});

test('inceleyici: izin verilen uzun yer notu 360/390/1440 genişliğinde taşmaz', async ({
  page,
}) => {
  test.setTimeout(60000);
  const mentor = await db.user.findUniqueOrThrow({
    where: { email: 'alumni-mentor@test.mezunportal.local' },
  });
  const profile = await db.mentorProfile.findUniqueOrThrow({ where: { userId: mentor.id } });
  const rules = await db.availabilityRule.findMany({ where: { mentorId: mentor.id } });
  try {
    await db.mentorProfile.update({
      where: { userId: mentor.id },
      data: {
        isActive: true,
        pausedUntil: null,
        monthlyCapacity: 40,
        sessionMinutes: 30,
        meetingModes: ['ONLINE', 'IN_PERSON'],
        inPersonNote: 'Yer ' + 'L'.repeat(296),
      },
    });
    await db.availabilityRule.deleteMany({ where: { mentorId: mentor.id } });
    await db.availabilityRule.createMany({
      data: Array.from({ length: 7 }, (_, i) => ({
        mentorId: mentor.id,
        weekday: i + 1,
        startMinute: 540,
        endMinute: 1020,
        mode: null,
      })),
    });
    await login(page, 'student');
    await page.goto(`/randevu-al/${mentor.id}`);
    await waitForFormReady(page.getByRole('radio', { name: /saatini seç/ }).first());
    await page
      .getByRole('radio', { name: /saatini seç/ })
      .first()
      .click();
    await page.getByRole('radio', { name: 'Yüz yüze', exact: true }).click();
    await expect(page.getByText(/Buluşma yeri: Yer L/)).toBeVisible();
    for (const width of [360, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  } finally {
    await db.availabilityRule.deleteMany({ where: { mentorId: mentor.id } });
    if (rules.length)
      await db.availabilityRule.createMany({
        data: rules.map(({ mentorId, weekday, startMinute, endMinute, mode }) => ({
          mentorId,
          weekday,
          startMinute,
          endMinute,
          mode,
        })),
      });
    await db.mentorProfile.update({
      where: { userId: mentor.id },
      data: {
        isActive: profile.isActive,
        pausedUntil: profile.pausedUntil,
        monthlyCapacity: profile.monthlyCapacity,
        sessionMinutes: profile.sessionMinutes,
        meetingModes: profile.meetingModes,
        inPersonNote: profile.inPersonNote,
      },
    });
  }
});

// Kart 275 EK 2 (kart 387'de görünüm A'ya uyarlandı): /randevular 1920'de telefon genişliğinde kalmaz. İçerik kabuğun dolgusunu kullanır ve
// en çok 896 px (max-w-4xl) sola yaslı genişler; telefonda ekrana sığar, hiçbir genişlikte yatay taşma yoktur.
test("randevularım: içerik telefonda ekrana sığar, geniş ekranda 896 px'e kadar genişler; taşma yok", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await login(page, 'student');
  const widths: Record<number, number> = {};
  for (const width of [390, 768, 1279, 1280, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/randevular');
    await page.waitForLoadState('networkidle');
    const m = await page.evaluate(() => {
      const column = document.querySelector('main .max-w-4xl')!;
      return {
        column: Math.round(column.getBoundingClientRect().width),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(m.overflow, `sayfa taşması (${width} px)`).toBeLessThanOrEqual(0);
    widths[width] = m.column;
  }
  // Telefonda 16 px dolgu: 390 - 32 = 358.
  expect(widths[390], '390 px').toBeLessThanOrEqual(390 - 32);
  expect(widths[768], '768 px').toBeGreaterThan(512);
  expect(widths[1280], '1280 px').toBeGreaterThan(700);
  expect(widths[1920], '1920 px').toBe(896);
});
