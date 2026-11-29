// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { renderUi, renderWithToasts } from '@/test/render';
import type { SeekerSettings } from '@/contracts/job-seekers';
const mocks = vi.hoisted(() => ({
  consent: vi.fn(),
  save: vi.fn(),
  declaration: vi.fn(),
  search: vi.fn(),
  request: vi.fn(),
}));
vi.mock('@/server/actions/privacy', () => ({ recordConsents: mocks.consent }));
vi.mock('@/server/actions/job-seekers', () => ({
  setSeekerSettings: mocks.save,
  setHiringDeclaration: mocks.declaration,
  searchSeekers: mocks.search,
  requestSeekerContact: mocks.request,
}));
import { SeekerSettingsScreen } from './settings';
import { SeekerSearch } from './search';
import { SeekerContact } from './contact';
const initial: SeekerSettings = {
  seekingInternship: false,
  termYear: null,
  termSeason: null,
  consent: { granted: false, currentVersion: 'taslak-1', needsAction: false },
  companyConsent: { granted: false, currentVersion: 'taslak-1', needsAction: false },
  visible: false,
  viewCount: 2,
  preview: {
    departmentId: 'dept',
    departmentName: 'YBS',
    classStanding: { kind: 'GRADE', grade: 2, extended: false },
    headline: 'Veri meraklısı',
    tags: [{ kind: 'INTEREST', slug: 'software' }],
    termYear: null,
    termSeason: null,
  },
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.consent.mockResolvedValue({ ok: true, data: {} });
  mocks.save.mockResolvedValue({
    ok: true,
    data: {
      ...initial,
      seekingInternship: true,
      visible: true,
      consent: { ...initial.consent, granted: true },
    },
  });
});
it('önizleme ve sayaç görünür; açık rıza olmadan görünürlük açılmaz', async () => {
  renderUi(<SeekerSettingsScreen initial={initial} />);
  expect(screen.getByText('Mezunlar seni böyle görür')).toBeVisible();
  expect(screen.getByText('Yazılım geliştirme')).toBeVisible();
  expect(screen.getByText('Kartın 2 kez gösterildi.')).toBeVisible();
  fireEvent.click(screen.getByRole('switch', { name: /İş arayanlara görün/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('açık rıza');
  expect(mocks.consent).not.toHaveBeenCalled();
  expect(mocks.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('checkbox', { name: /Metni okudum/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() =>
    expect(mocks.save).toHaveBeenCalledWith({
      seekingInternship: true,
      termYear: null,
      termSeason: null,
    }),
  );
  expect(mocks.consent).toHaveBeenCalledWith({
    decisions: [{ documentType: 'JOB_SEEKER_VISIBILITY', version: 'taslak-1', granted: true }],
  });
});
it('mezun beyan vermeden arama eylemi sunulmaz', () => {
  renderUi(
    <SeekerSearch initial={{ hiring: false, declaredAt: null }} departments={[]} tags={[]} />,
  );
  expect(screen.getByText('Aday aramak için işe alım yaptığını beyan et.')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Aday ara' })).not.toBeInTheDocument();
});
it('firma görünürlüğü ayrı ve varsayılan kapalı rızadır', async () => {
  renderUi(<SeekerSettingsScreen initial={initial} />);
  fireEvent.click(screen.getByRole('switch', { name: /İş arayanlara görün/ }));
  const company = screen.getByRole('checkbox', { name: /Firmalar da aday kartımı görebilsin/ });
  expect(company).not.toBeChecked();
  fireEvent.click(screen.getByRole('checkbox', { name: /Metni okudum/ }));
  fireEvent.click(company);
  fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() =>
    expect(mocks.consent).toHaveBeenCalledWith({
      decisions: [
        { documentType: 'JOB_SEEKER_COMPANY_VISIBILITY', version: 'taslak-1', granted: true },
      ],
    }),
  );
  expect(mocks.save.mock.invocationCallOrder[0]).toBeLessThan(
    mocks.consent.mock.invocationCallOrder[1]!,
  );
});
it('firma rızası geri alınırken önce erişim kapanır', async () => {
  renderUi(
    <SeekerSettingsScreen
      initial={{
        ...initial,
        seekingInternship: true,
        visible: true,
        consent: { ...initial.consent, granted: true },
        companyConsent: { ...initial.companyConsent, granted: true },
      }}
    />,
  );
  fireEvent.click(screen.getByRole('checkbox', { name: /Firmalar da aday kartımı görebilsin/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(mocks.save).toHaveBeenCalled());
  expect(mocks.consent).toHaveBeenCalledWith({
    decisions: [
      { documentType: 'JOB_SEEKER_COMPANY_VISIBILITY', version: 'taslak-1', granted: false },
    ],
  });
  expect(mocks.consent.mock.invocationCallOrder[0]).toBeLessThan(
    mocks.save.mock.invocationCallOrder[0]!,
  );
});
it('rıza onay kutusu kit onay kutusudur (24 px, tüm satır tıklanır, 44 px hedef)', () => {
  renderUi(<SeekerSettingsScreen initial={initial} />);
  fireEvent.click(screen.getByRole('switch', { name: /İş arayanlara görün/ }));

  const consent = screen.getByRole('checkbox', { name: /Metni okudum/ });
  expect(consent).toHaveClass('appearance-none', 'size-6');
  expect(consent.closest('label')).toHaveClass('min-h-11');
  expect(consent).not.toBeChecked();
  fireEvent.click(screen.getByText(/Metni okudum/));
  expect(consent).toBeChecked();
});
it('iletişim alanları kit onay kutusudur: dörtü de 44 px hedefli, kapalı alan devre dışı', () => {
  renderWithToasts(
    <SeekerContact
      candidateRef="opaque"
      preview={{ canRequest: true, card: initial.preview!, requestableFields: ['EMAIL'] }}
    />,
  );

  const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
  expect(boxes).toHaveLength(4);
  for (const box of boxes) {
    expect(box).toHaveClass('appearance-none', 'size-6');
    expect(box.closest('label')).toHaveClass('min-h-11');
  }
  expect(screen.getByRole('checkbox', { name: 'E-posta' })).toBeEnabled();
  expect(screen.getByRole('checkbox', { name: 'Telefon' })).toBeDisabled();
});
it('iletişim için en az bir alan istenir, sunucu kapalı alanı seçtirmez', async () => {
  renderWithToasts(
    <SeekerContact
      candidateRef="opaque"
      preview={{ canRequest: true, card: initial.preview!, requestableFields: ['EMAIL'] }}
    />,
  );
  expect(screen.getByRole('checkbox', { name: 'Telefon' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'İstek gönder' }));
  expect(await screen.findByText(/En az bir/)).toBeInTheDocument();
  const email = screen.getByRole('checkbox', { name: 'E-posta' });
  expect(email).toHaveFocus();
  expect(email).toBeInvalid();
  expect(email).toHaveAccessibleDescription();
  expect(email.closest('fieldset')).toHaveAttribute('aria-invalid', 'true');
  expect(email.closest('fieldset')).toHaveAccessibleDescription();
  expect(mocks.request).not.toHaveBeenCalled();
});
it('aday iletişiminde fazla uzun not kesilmeden reddedilir', async () => {
  renderWithToasts(
    <SeekerContact
      candidateRef="opaque"
      preview={{ canRequest: true, card: initial.preview!, requestableFields: ['EMAIL'] }}
    />,
  );
  fireEvent.click(screen.getByRole('checkbox', { name: 'E-posta' }));
  const note = screen.getByLabelText(/Kısa not/);
  expect(note).not.toHaveAttribute('maxlength');
  fireEvent.change(note, { target: { value: 'İ'.repeat(501) } });
  fireEvent.click(screen.getByRole('button', { name: 'İstek gönder' }));
  expect(note).toHaveValue('İ'.repeat(501));
  expect(note).toHaveFocus();
  expect(note).toHaveAccessibleDescription(/en fazla 500/);
  expect(mocks.request).not.toHaveBeenCalled();
});
it('sunucunun iletişim alanı reddinde bekleme bitince ilk kutuya odaklanır', async () => {
  mocks.request.mockResolvedValueOnce({
    ok: false,
    errorCode: 'VALIDATION_INVALID',
    fieldErrors: { fields: 'VALIDATION_INVALID' },
  });
  renderWithToasts(
    <SeekerContact
      candidateRef="opaque"
      preview={{ canRequest: true, card: initial.preview!, requestableFields: ['EMAIL'] }}
    />,
  );
  const email = screen.getByRole('checkbox', { name: 'E-posta' });
  fireEvent.click(email);
  fireEvent.click(screen.getByRole('button', { name: 'İstek gönder' }));
  await waitFor(() => expect(email).toHaveFocus());
  expect(email).toBeInvalid();
  expect(email).toBeChecked();
});
it('iletişim isteği beklerken onay kutuları kilitlidir, sonuçtan sonra açılır', async () => {
  const { act } = await import('@testing-library/react');
  const gate = Promise.withResolvers<{ ok: false; errorCode: string }>();
  mocks.request.mockReturnValueOnce(gate.promise);
  renderWithToasts(
    <SeekerContact
      candidateRef="opaque"
      preview={{ canRequest: true, card: initial.preview!, requestableFields: ['EMAIL'] }}
    />,
  );
  const email = screen.getByRole('checkbox', { name: 'E-posta' });
  fireEvent.click(email);
  expect(email).toBeEnabled();

  fireEvent.click(screen.getByRole('button', { name: 'İstek gönder' }));
  // İstek giderken seçim değiştirilemez (gönderilen alanlar ekrandakiyle ayrışmasın).
  expect(email).toBeDisabled();
  expect(email).toBeChecked();

  await act(async () => gate.resolve({ ok: false, errorCode: 'SERVER_UNEXPECTED' }));
  await waitFor(() => expect(email).toBeEnabled());
  // Kapalı alan bekleme bittikten sonra da kilitli kalır (kilit yalnız sunucu iznine bağlı).
  expect(screen.getByRole('checkbox', { name: 'Telefon' })).toBeDisabled();
});
it('aday iletişiminde çift tıklama tek istek ve ağ hatasında not korunur', async () => {
  const { act } = await import('@testing-library/react');
  const gate = Promise.withResolvers<never>();
  mocks.request.mockReturnValueOnce(gate.promise);
  renderWithToasts(
    <SeekerContact
      candidateRef="opaque"
      preview={{ canRequest: true, card: initial.preview!, requestableFields: ['EMAIL'] }}
    />,
  );
  fireEvent.click(screen.getByRole('checkbox', { name: 'E-posta' }));
  const note = screen.getByLabelText(/Kısa not/);
  fireEvent.change(note, { target: { value: 'Merhaba' } });
  const button = screen.getByRole('button', { name: 'İstek gönder' });
  act(() => {
    button.click();
    button.click();
  });
  expect(mocks.request).toHaveBeenCalledTimes(1);
  expect(button).toHaveAttribute('aria-busy', 'true');
  await act(async () => gate.reject(new Error('ağ')));
  expect(note).toHaveValue('Merhaba');
  expect(await screen.findByText(/Beklenmeyen bir sorun/)).toBeVisible();
});

it('hata ve kayıt mesajı Kaydet düğmesiyle aynı eylem çubuğunda durur (uzun sayfada altta kalıp görünmez olmaz)', async () => {
  renderUi(<SeekerSettingsScreen initial={initial} />);
  const save = screen.getByRole('button', { name: 'Kaydet' });
  fireEvent.click(screen.getByRole('switch', { name: /İş arayanlara görün/ }));
  fireEvent.click(save);
  const error = await screen.findByRole('alert');
  expect(error.parentElement).toContainElement(save);
  // Aynı eylem çubuğu (ActionBar): telefonda ekranın altına sabitlenir, hata Kaydet'in yanında kalır.
  expect(error.parentElement).toHaveAttribute('data-action-bar');
  fireEvent.click(screen.getByRole('checkbox', { name: /Metni okudum/ }));
  fireEvent.click(save);
  const saved = await screen.findByRole('status');
  expect(saved).toHaveTextContent('Tercihin kaydedildi.');
  expect(saved.parentElement).toContainElement(save);
  expect(screen.queryByRole('alert')).toBeNull();
});

it('aday arama ve iletişim ekranları ortak geri bağlantısını kullanır (kart 424)', () => {
  const { unmount } = renderUi(
    <SeekerSearch initial={{ hiring: false, declaredAt: null }} departments={[]} tags={[]} />,
  );
  expect(screen.getByRole('link', { name: 'Hesap ayarları' })).toHaveAttribute('href', '/hesap');
  unmount();
  renderWithToasts(
    <SeekerContact
      candidateRef="opaque"
      preview={{ canRequest: true, card: initial.preview!, requestableFields: ['EMAIL'] }}
    />,
  );
  expect(screen.getByRole('link', { name: 'Adaylara dön' })).toHaveAttribute('href', '/adaylar');
});
it('ayar ekranı ortak hesap çerçevesinde: HESAP üst etiketi, tek h1, hesap ayarlarına dönüş (kart 407)', () => {
  renderUi(<SeekerSettingsScreen initial={initial} />);
  expect(screen.getByRole('heading', { level: 1, name: 'İş arayanlara görün' })).toBeVisible();
  expect(screen.getByText('HESAP')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Hesap ayarları' })).toHaveAttribute('href', '/hesap');
  expect(screen.queryByText('İLANLAR')).not.toBeInTheDocument();
});
