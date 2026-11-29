import { expect, test } from './fixture';
import { loginAs } from './login';

// Eski SSS yazma/yayın akışı Havuz ile değişti. Güncel akış ve arşiv kimliksizliği
// havuz.spec.ts'de sınanır; bu test eski bağlantıların kalıcı yönlendirmesini korur.
test('eski SSS girişleri kalıcı olarak ilgili Havuz ekranına yönlenir', async ({ page }) => {
  test.setTimeout(90_000);
  const cases = [
    { persona: 'student', from: '/sss', to: '/havuz' },
    { persona: 'student', from: '/hesap/sss', to: '/havuz' },
    { persona: 'alumniMentor', from: '/mentor/sss', to: '/havuz' },
    { persona: 'systemAdmin', from: '/yonetim/sss', to: '/yonetim/havuz' },
  ] as const;
  for (const entry of cases) {
    await loginAs(page, entry.persona);
    const redirect = await page.request.get(entry.from, { maxRedirects: 0 });
    if (redirect.status() === 308) {
      expect(new URL(redirect.headers().location!, page.url()).pathname, entry.from).toBe(entry.to);
    } else {
      // Hesap kabuğu akışı başlamışsa Next kalıcı yönlendirmeyi yanıta gömer.
      expect(redirect.status(), entry.from).toBe(200);
      expect(await redirect.text(), entry.from).toContain(`NEXT_REDIRECT;replace;${entry.to};308;`);
    }
    const response = await page.goto(entry.from, { waitUntil: 'networkidle' });
    expect(response?.status(), entry.from).toBe(200);
    await expect(page).toHaveURL((url) => url.pathname === entry.to);
    await expect(page.locator('main h1')).toHaveText(
      entry.to === '/yonetim/havuz' ? 'Havuz moderasyonu' : 'Havuz',
    );
  }
});
