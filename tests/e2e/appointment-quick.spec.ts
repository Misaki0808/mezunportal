import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';
import { expect, test } from './fixture';
import { waitForFormReady } from './hydration';
import { loginAs } from './login';

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
test.afterAll(() => db.$disconnect());

test('mentor kartından görüşme isteği üç dokunuşta gider (390)', async ({ page }) => {
  test.setTimeout(90_000);
  const mentor = await db.user.findUniqueOrThrow({
    where: { email: 'alumni-mentor@test.mezunportal.local' },
  });
  const student = await db.user.findUniqueOrThrow({
    where: { email: 'student@test.mezunportal.local' },
  });
  const profile = await db.mentorProfile.findUniqueOrThrow({ where: { userId: mentor.id } });
  const rules = await db.availabilityRule.findMany({ where: { mentorId: mentor.id } });
  // Yalnız bu testin açtığı bekleyen istek: aynı çiftin seed'deki tamamlanmış görüşmesi geri bildirim testlerine lazım.
  const pair = { mentorId: mentor.id, menteeId: student.id, status: 'REQUESTED' as const };
  try {
    await db.appointment.deleteMany({ where: pair });
    await db.rateLimit.deleteMany({});
    // İki biçim sunulur: biçim seçimi fazladan dokunuş istememeli.
    await db.mentorProfile.update({
      where: { userId: mentor.id },
      data: {
        isActive: true,
        pausedUntil: null,
        monthlyCapacity: 40,
        sessionMinutes: 30,
        meetingModes: ['ONLINE', 'IN_PERSON'],
        inPersonNote: 'Merkez kütüphane girişi',
      },
    });
    await db.availabilityRule.deleteMany({ where: { mentorId: mentor.id } });
    await db.availabilityRule.createMany({
      data: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
        mentorId: mentor.id,
        weekday,
        startMinute: 600,
        endMinute: 720,
      })),
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, 'student');
    await page.goto('/mentorlar', { waitUntil: 'networkidle' });
    const card = page
      .locator('article')
      .filter({ has: page.getByRole('heading', { name: mentor.name, exact: true }) })
      .first();
    // Dokunuş 1: karttan forma.
    await card.getByRole('link', { name: /^Randevu iste: / }).click();
    await expect(page).toHaveURL(new RegExp(`/randevu-al/${mentor.id}$`));
    const time = page.getByRole('radio', { name: /saatini seç/ }).first();
    await waitForFormReady(time);
    // Gün hazır seçili: saatler kaydırmadan görünür.
    await expect(time).toBeInViewport();
    const send = page.getByRole('button', { name: 'İsteği gönder' });
    await expect(send).toBeInViewport();
    // Konu yongaları 360'ta da tek satırda durur, dokunma hedefi korunur, sayfa yatay kaymaz.
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const boxes = await Promise.all(
        ['CV', 'Mülakat', 'Staj', 'Kariyer yolu'].map(async (name) =>
          page.getByRole('button', { name, exact: true }).boundingBox(),
        ),
      );
      expect(new Set(boxes.map((box) => box!.y)).size).toBe(1);
      for (const box of boxes) expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    // Gün ve saat grupları klavyeyle: tek Tab durağı; ok, Home, End odağı ve seçimi taşır; Enter göndermez.
    const days = page.getByRole('radiogroup', { name: 'Gün seç' }).getByRole('radio');
    await days.first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(days.nth(1)).toBeChecked();
    await expect(days.nth(1)).toBeFocused();
    await page.keyboard.press('End');
    await expect(days.last()).toBeChecked();
    await expect(days.last()).toBeInViewport();
    await page.keyboard.press('Home');
    await expect(days.first()).toBeChecked();
    await expect(days.first()).toBeInViewport();
    const times = page.getByRole('radio', { name: /saatini seç/ });
    await times.first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(times.nth(1)).toBeChecked();
    await expect(times.nth(1)).toBeFocused();
    await page.keyboard.press('End');
    await expect(times.last()).toBeChecked();
    await page.keyboard.press('Home');
    await expect(times.first()).toBeChecked();
    await page.keyboard.press('Enter');
    await expect(send).toBeVisible();
    expect(await db.appointment.count({ where: pair })).toBe(0);
    // Dokunuş 2 ve 3: saat, gönder.
    await time.click();
    const online = page.getByRole('radio', { name: 'Çevrimiçi' });
    const inPerson = page.getByRole('radio', { name: 'Yüz yüze' });
    await expect(online).toBeChecked();
    // Biçim grubu klavyeyle: ok tuşu odağı ve seçimi birlikte taşır; dokunma hedefi yonganın tamamıdır.
    const target = page.locator('label').filter({ has: inPerson });
    expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await online.focus();
    await page.keyboard.press('ArrowRight');
    await expect(inPerson).toBeChecked();
    await expect(inPerson).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(online).toBeChecked();
    await send.click();
    await expect(page.getByRole('heading', { name: 'Talebin gönderildi' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Randevularıma git' })).toHaveAttribute(
      'href',
      '/randevular',
    );
    await expect(page.getByRole('link', { name: 'Mesaj gönder' })).toBeVisible();
    const row = await db.appointment.findFirstOrThrow({ where: pair });
    expect([row.status, row.mode, row.menteeNote]).toEqual(['REQUESTED', 'ONLINE', null]);
  } finally {
    await db.appointment.deleteMany({ where: pair });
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

test('saati olmayan mentorda "Randevu iste" yoktur; saat açılınca kartta en yakın saat yazar (390)', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const mentor = await db.user.findUniqueOrThrow({
    where: { email: 'alumni-mentor@test.mezunportal.local' },
  });
  const profile = await db.mentorProfile.findUniqueOrThrow({ where: { userId: mentor.id } });
  const rules = await db.availabilityRule.findMany({ where: { mentorId: mentor.id } });
  const card = page
    .locator('article')
    .filter({ has: page.getByRole('heading', { name: mentor.name, exact: true }) })
    .first();
  try {
    await db.mentorProfile.update({
      where: { userId: mentor.id },
      data: { isActive: true, pausedUntil: null, monthlyCapacity: 40, sessionMinutes: 30 },
    });
    await db.availabilityRule.deleteMany({ where: { mentorId: mentor.id } });
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, 'student');
    await page.goto('/mentorlar', { waitUntil: 'networkidle' });
    await expect(card.getByText('Şu an açık saati yok')).toBeVisible();
    await expect(card.getByRole('link', { name: /^Randevu iste: / })).toHaveCount(0);
    await card.getByRole('link', { name: /^Profili gör: / }).click();
    await expect(page).toHaveURL(new RegExp(`/uye/${mentor.id}`));
    await expect(page.getByText('Şu an açık saati yok.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Randevu iste', exact: true })).toHaveCount(0);

    await db.availabilityRule.createMany({
      data: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
        mentorId: mentor.id,
        weekday,
        startMinute: 600,
        endMinute: 720,
      })),
    });
    const line = /^En yakın: \d{1,2} \S+ \S+ \d{2}:\d{2}$/;
    await page.goto('/mentorlar', { waitUntil: 'networkidle' });
    await expect(card.getByText(line)).toBeVisible();
    await expect(card.getByRole('link', { name: /^Randevu iste: / })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await card.getByRole('link', { name: /^Profili gör: / }).click();
    await expect(page).toHaveURL(new RegExp(`/uye/${mentor.id}`));
    await expect(page.getByText(line)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Randevu iste', exact: true })).toBeVisible();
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
      },
    });
  }
});
