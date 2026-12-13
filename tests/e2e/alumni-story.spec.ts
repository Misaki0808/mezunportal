import { loginAs } from './login';
import { PrismaPg } from '@prisma/adapter-pg';
import { expect, test } from './fixture';
import { PrismaClient } from '../../src/generated/prisma/client';
import { TEST_PERSONAS } from '../../prisma/seed-data';
import { seedUuid } from '../../prisma/seed-util';

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
test.afterAll(() => db.$disconnect());
const login = loginAs;
test('390 px: mezun hikâye gönderir, yönetici seçer, bölüm görür ve rıza geri alınır', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const author = await db.user.findUniqueOrThrow({
    where: { email: TEST_PERSONAS.alumniMentor.email },
  });
  const member = await db.membership.findFirstOrThrow({
    where: { userId: author.id, role: 'ALUMNI', endedAt: null },
  });
  expect(
    await db.alumniStory.count({ where: { userId: author.id, departmentId: member.departmentId } }),
  ).toBe(0);
  const contexts = await Promise.all(
    [0, 1, 2].map(() => browser.newContext({ viewport: { width: 390, height: 844 } })),
  );
  const [alumni, admin, student] = await Promise.all(contexts.map((c) => c.newPage()));
  let storyId: string | undefined;
  try {
    await login(alumni!, 'alumniMentor');
    await alumni!.goto('/hesap/hikayem', { waitUntil: 'networkidle' });
    const storyField = alumni!.getByLabel('Hikâyen', { exact: true });
    // SSR alanı görünürken onChange henüz bağlı olmayabilir. Gerçek istemci doğrulaması hazır oluşu kanıtlar.
    await alumni!.getByRole('button', { name: 'Kaydet', exact: true }).click();
    await expect(storyField).toHaveAttribute('aria-invalid', 'true');
    // Önceki hata uzunluk kontrolünü yanlışlıkla geçirmesin; bölüm seçimi hatayı temizlemeli.
    await alumni!.getByRole('combobox').selectOption(member.departmentId);
    await expect(storyField).not.toHaveAttribute('aria-invalid', 'true');
    const tooLong = 'İ'.repeat(3001);
    await storyField.fill(tooLong);
    await expect(storyField).toHaveValue(tooLong);
    await alumni!.getByRole('button', { name: 'Kaydet' }).click();
    await expect(storyField).toHaveValue(tooLong);
    await expect(storyField).toBeFocused();
    await expect(storyField).toHaveAttribute('aria-invalid', 'true');
    await expect(storyField).toHaveAccessibleDescription(/en fazla 3000/i);
    await alumni!
      .getByLabel('Hikâyen', { exact: true })
      .fill(
        'Öğrenme yolculuğumda merak ve üretkenlikle ilerledim. Her deneyim beni yeni hedeflere taşıdı.',
      );
    await alumni!.getByRole('switch', { name: /Hikâyemin bölümümün üyeleriyle/ }).check();
    await alumni!.getByRole('button', { name: 'İncelemeye gönder' }).click();
    await expect(
      alumni!.getByRole('status').filter({ hasText: 'Hikâyen incelemeye gönderildi.' }),
    ).toBeVisible();
    storyId = (
      await db.alumniStory.findUniqueOrThrow({
        where: { userId_departmentId: { userId: author.id, departmentId: member.departmentId } },
      })
    ).id;
    await login(admin!, 'systemAdmin');
    await admin!.goto('/yonetim/ayin-mezunu');
    await admin!.getByLabel('Bölüm seç').selectOption(member.departmentId);
    await admin!.getByRole('button', { name: 'Hikâyeleri göster' }).click();
    const row = admin!.locator('li').filter({ hasText: TEST_PERSONAS.alumniMentor.name });
    await row.getByRole('button', { name: 'Hikâyeyi onayla' }).click();
    await admin!.getByRole('dialog').getByRole('button', { name: 'Kararı onayla' }).click();
    await expect(admin!.getByText('Hikâye kararı kaydedildi.')).toBeVisible();
    await row.getByRole('button', { name: 'Ayın mezunu seç' }).click();
    await admin!.getByRole('dialog').getByLabel('Gerekçe').fill('Katkısı nedeniyle seçildi');
    await admin!.getByRole('dialog').getByRole('button', { name: 'Kararı onayla' }).click();
    await expect(admin!.getByText('Ayın mezunu seçildi.')).toBeVisible();
    const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const guest = await guestContext.newPage();
      await guest.goto('/');
      expect(await guest.content()).not.toContain('Öğrenme yolculuğumda merak ve üretkenlikle');
    } finally {
      await guestContext.close();
    }
    await login(student!, 'student');
    await student!.goto('/');
    await expect(student!.getByRole('region', { name: 'Ayın mezunu' })).toContainText(
      TEST_PERSONAS.alumniMentor.name,
    );
    await student!.getByRole('link', { name: /Hikâyeyi oku/ }).click();
    // Aynı metin ana sayfa önizlemesinde de var; görünmesi detay gezinmesinin bittiğini kanıtlamaz.
    await student!.waitForURL(`**/hikayeler/${storyId}`);
    await student!.waitForLoadState('networkidle');
    await expect(student!.getByText(/Öğrenme yolculuğumda/)).toBeVisible();
    expect(await student!.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await student!.goto('/hikayeler');
    const monthLabel = new Intl.DateTimeFormat('tr-TR', {
      year: 'numeric',
      month: 'long',
      timeZone: 'Europe/Istanbul',
    }).format(new Date());
    const currentStory = student!.getByRole('region', { name: 'Ayın mezunu' }).filter({
      hasText: TEST_PERSONAS.alumniMentor.name,
    });
    await expect(currentStory).toContainText(monthLabel);
    await alumni!.reload({ waitUntil: 'networkidle' });
    await alumni!.getByRole('switch', { name: /Hikâyemin bölümümün üyeleriyle/ }).uncheck();
    await expect(alumni!.getByText('Yayın tercihin kaydedildi.')).toBeVisible();
    await student!.goto('/hikayeler');
    await expect(currentStory).toHaveCount(0);
    await expect(student!.getByText(/Örnek hikâye: İlk stajımda/)).toBeVisible();
  } finally {
    if (storyId) await db.alumniStory.deleteMany({ where: { id: storyId, userId: author.id } });
    await Promise.all(contexts.map((c) => c.close()));
  }
});

test('örnek hikâye arşivde, boş durumda yazma çağrısı yalnız mezuna', async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const studentContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const alumniContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const student = await studentContext.newPage();
  const alumni = await alumniContext.newPage();
  const id = seedUuid('phase2', 'story:ilk-is');
  const { publicConsentAt, publicConsentVersion } = await db.alumniStory.findUniqueOrThrow({
    where: { id },
    select: { publicConsentAt: true, publicConsentVersion: true },
  });
  try {
    await login(student, 'student');
    await student.goto('/hikayeler');
    await expect(student.getByText(/Örnek hikâye: İlk stajımda/)).toBeVisible();
    await expect(student.getByRole('link', { name: 'Hikâyeyi oku' })).toHaveAttribute(
      'href',
      `/hikayeler/${id}`,
    );
    for (const width of [390, 1440]) {
      await student.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      expect(await student.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await student.screenshot({
        path: testInfo.outputPath(`hikayeler-${width}.png`),
        fullPage: true,
      });
    }
    await db.alumniStory.update({
      where: { id },
      data: { publicConsentAt: null, publicConsentVersion: null },
    });
    await student.setViewportSize({ width: 390, height: 844 });
    await student.reload();
    await expect(student.getByText('Henüz paylaşılmış bir hikâye yok.')).toBeVisible();
    await expect(student.getByRole('link', { name: 'Deneyimlere git' })).toHaveAttribute(
      'href',
      '/deneyimler',
    );
    await expect(student.getByRole('link', { name: 'Hikâyeni yaz' })).toHaveCount(0);
    await login(alumni, 'alumniMentor');
    await alumni.goto('/hikayeler');
    const write = alumni.getByRole('link', { name: 'Hikâyeni yaz' });
    await expect(write).toBeVisible();
    await write.click();
    await expect(alumni).toHaveURL(/\/hesap\/hikayem$/);
  } finally {
    await db.alumniStory.update({ where: { id }, data: { publicConsentAt, publicConsentVersion } });
    await Promise.all([studentContext.close(), alumniContext.close()]);
  }
});
