// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import messages from '../../../messages/tr.json';
import { renderUi, renderWithToasts } from '@/test/render';
import type { JobPostingCard, JobPostingFormContext } from '@/contracts/job-postings';
import { PostingCard, PostingList } from './list';
import { PostingDetail } from './detail';
import { PostingEditor } from './editor';
const listNavigation = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => listNavigation }));
const posting: JobPostingCard = {
  id: 'job-1',
  kind: 'INTERNSHIP',
  title: 'Yazılım stajyeri',
  organizationName: 'Örnek Kurum',
  companyId: null,
  location: 'İstanbul',
  isRemote: false,
  deadlineOn: '2027-02-05',
  daysLeft: 2,
  applyMethod: 'URL',
  publishedAt: new Date(),
  authorKind: 'ALUMNI',
  sourceHost: 'example.com',
  targetDepartments: [{ id: 'dep', name: 'YBS' }],
};
const options = {
  organizations: [{ key: 'Örnek Kurum', companyId: null, name: 'Örnek Kurum', count: 1 }],
  departments: [{ id: 'dep', name: 'YBS', count: 1 }],
  locations: [{ name: 'İstanbul', count: 1 }],
  remoteCount: 0,
};
const context: JobPostingFormContext = {
  authorDepartments: [{ id: 'dep', name: 'YBS' }],
  availableTags: [],
  targetDepartments: [{ id: 'dep', name: 'YBS', facultyName: 'İşletme' }],
  limits: { maxDays: 60, submitLimit: 5, submitWindowDays: 30, maxTargets: 10 },
};
const sections = { section: 'PERSONAL' as const, counts: { personal: 1, external: 0 } };
const emptyPage = {
  items: [],
  total: 0,
  page: 1,
  pageSize: 20,
  section: 'PERSONAL' as const,
  counts: { personal: 0, external: 0 },
};
it('ilan yokken paylaşma yetkisi olmayan üye: sıfır sayaç yok ve tek eylem (profil) yazılır', () => {
  renderWithToasts(<PostingList canPost={false} filters={{}} options={options} page={emptyPage} />);
  expect(screen.getByText('Henüz ilan paylaşılmadı')).toBeVisible();
  expect(screen.getByText(/İlgi alanlarını eklersen, ilan çıktıkça sana uyanlar/)).toBeVisible();
  expect(screen.queryByText('0 ilan')).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'İlan paylaş' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Profilini düzenle' })).toHaveAttribute(
    'href',
    '/profil',
  );
});
it('ilan yokken ilan paylaşabilen rol (öğrenci dahil): ilk ilanı sen paylaş', () => {
  renderWithToasts(<PostingList canPost filters={{}} options={options} page={emptyPage} />);
  expect(screen.getByText(/ilk ilanı sen paylaşabilirsin/)).toBeVisible();
  // Boşken tek "İlan paylaş": başlıktaki gizlenir, boş durumun düğmesi kalır ("İlanlarım" başka eylemdir).
  const post = screen.getAllByRole('link', { name: 'İlan paylaş' });
  expect(post).toHaveLength(1);
  expect(post[0]!.closest('header')).toBeNull();
  expect(screen.getByRole('link', { name: 'İlanlarım' })).toBeVisible();
  expect(screen.queryByText(/ilgi alanlarını eklersen/i)).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Profilini düzenle' })).not.toBeInTheDocument();
  expect(screen.queryByText('0 ilan')).not.toBeInTheDocument();
});
it('ilan varken ilan paylaşabilen rolde "İlan paylaş" başlıkta kalır (bugünkü düzen)', () => {
  renderWithToasts(
    <PostingList
      canPost
      filters={{}}
      options={options}
      page={{ items: [posting], total: 1, page: 1, pageSize: 20, ...sections }}
    />,
  );
  const post = screen.getAllByRole('link', { name: 'İlan paylaş' });
  expect(post).toHaveLength(1);
  expect(post[0]!.closest('header')).not.toBeNull();
});
it('aralık dışı sayfada sayaç ile "henüz ilan yok" çelişmez: bu sayfa boş, ilk sayfaya dön', () => {
  renderWithToasts(
    <PostingList
      canPost={false}
      filters={{ q: 'staj' }}
      options={options}
      page={{ items: [], total: 12, page: 5, pageSize: 20, ...sections }}
    />,
  );
  expect(screen.getByText('12 ilan')).toBeVisible();
  expect(screen.getByText('Bu sayfada sonuç yok')).toBeVisible();
  expect(screen.queryByText('Henüz ilan paylaşılmadı')).not.toBeInTheDocument();
  expect(screen.queryByText('Henüz ilan bulunamadı')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'İlk sayfaya dön' })).toHaveAttribute(
    'href',
    '/ilanlar?q=staj&tur=kisisel',
  );
});
it('filtreyle ilan bulunamayınca sayaç ve temizleme kalır, "henüz paylaşılmadı" denmez', () => {
  renderWithToasts(
    <PostingList canPost={false} filters={{ q: 'staj' }} options={options} page={emptyPage} />,
  );
  expect(screen.getByText('0 ilan')).toBeVisible();
  expect(screen.getByText('Henüz ilan bulunamadı')).toBeVisible();
  expect(screen.queryByText('Henüz ilan paylaşılmadı')).not.toBeInTheDocument();
  expect(screen.getByText('Filtreleri değiştirerek yeniden deneyebilirsin.')).toBeVisible();
});
it('uzun konum rozetinde üç nokta çalışır: metin rozetin içinde kendi kutusunda kesilir (inline-flex rozette `truncate` etkisizdir)', () => {
  const location = 'Kahramanmaraş Onikişubat Merkez Mahallesi Uzun Cadde Sokak Apartman';
  renderUi(
    <PostingList
      canPost={false}
      filters={{}}
      options={options}
      page={{ items: [{ ...posting, location }], total: 1, page: 1, pageSize: 20, ...sections }}
    />,
  );
  const text = screen.getByText(location);
  const badge = text.parentElement!;
  expect(text).toHaveClass('truncate', 'min-w-0');
  expect(badge).toHaveClass('inline-flex', 'max-w-full');
  expect(badge).not.toHaveClass('truncate');
  expect(badge).toHaveAttribute('title', location);
});

it('telefonda uzun kurum adı en çok 2 satırda üç noktayla kısalır (bağlantılı ve bağlantısız)', () => {
  const organizationName = 'Türkiye Cumhuriyeti Kalkınma ve Yatırım Bankası Genel Müdürlüğü Ankara';
  renderUi(
    <PostingList
      canPost={false}
      filters={{}}
      options={options}
      page={{
        items: [
          { ...posting, id: 'job-a', organizationName, companyId: null },
          { ...posting, id: 'job-b', organizationName, companyId: 'company-1' },
        ],
        total: 2,
        page: 1,
        pageSize: 20,
        ...sections,
      }}
    />,
  );
  const [plain, linked] = screen.getAllByText(organizationName);
  // Metin iç kutuda kısalır; kapsayıcı `truncate` (tek satır) değildir. Bağlantılı durumda bağlantı inline-flex olduğundan
  // `line-clamp` bağlantıda değil, içindeki metin kutusundadır ve `min-w-0` ile daralır.
  for (const text of [plain!, linked!]) {
    expect(text).toHaveClass('line-clamp-2', 'break-words', 'sm:line-clamp-none');
    expect(text.closest('p')).not.toHaveClass('truncate');
  }
  expect(linked).toHaveClass('min-w-0');
  expect(linked!.closest('a')).toHaveClass('inline-flex', 'max-w-full');
});

it('"İncele" bağlantıları ilan başlığıyla adlanır; görünen metin aynı kalır', () => {
  const other: JobPostingCard = { ...posting, id: 'job-2', title: 'Veri analizi stajyeri' };
  renderUi(
    <PostingList
      canPost={false}
      filters={{}}
      options={options}
      page={{ items: [posting, other], total: 2, page: 1, pageSize: 20, ...sections }}
    />,
  );
  const first = screen.getByRole('link', { name: 'İncele: Yazılım stajyeri' });
  const second = screen.getByRole('link', { name: 'İncele: Veri analizi stajyeri' });
  expect(first).toHaveAttribute('href', '/ilanlar/job-1?tur=kisisel');
  expect(second).toHaveAttribute('href', '/ilanlar/job-2?tur=kisisel');
  expect(first).toHaveTextContent(/^İncele/);
});
it('ilan paylaşamayan üyeye (1-2-3. sınıf) paylaşma sunulmaz, nedeni ve yolu söylenir; süzgeçler ve sonraki sayfa URL taşır', () => {
  renderWithToasts(
    <PostingList
      canPost={false}
      filters={{ q: 'staj', location: 'İstanbul', organizationName: 'Örnek Kurum' }}
      options={options}
      page={{ items: [posting], total: 25, page: 1, pageSize: 20, ...sections }}
    />,
  );
  expect(screen.queryByRole('link', { name: 'İlan paylaş' })).not.toBeInTheDocument();
  expect(screen.getByRole('search')).toHaveAttribute('action', '/ilanlar');
  expect(
    screen.getByText(
      'İlanları 4. sınıflar ve mezunlar paylaşabilir. Gördüğün bir ilanı 4. sınıftan bir arkadaşına iletebilirsin.',
    ),
  ).toBeVisible();
  // Açıklamada "İlan paylaşabilirsin" yalnız paylaşabilene söylenir.
  expect(screen.queryByText(/İlan paylaşabilirsin/)).not.toBeInTheDocument();
  expect(
    screen.getByText(
      'Topluluğun paylaştığı ilanlar: kişilerin kendi açtıkları ve başka sitelerden gelenler. Her ilan bölüm onayından geçer.',
    ),
  ).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Örnek Kurum' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Sonraki/ }).getAttribute('href')).toContain(
    'organizationName=',
  );
});
it('ilan paylaşabilen üyeye paylaşma çağrısı ve "İlan paylaşabilirsin" açıklaması gösterilir; 1-2-3. sınıf nedeni gösterilmez', () => {
  renderWithToasts(
    <PostingList
      canPost
      filters={{}}
      options={options}
      page={{ items: [posting], total: 1, page: 1, pageSize: 20, ...sections }}
    />,
  );
  expect(screen.getAllByRole('link', { name: 'İlan paylaş' }).length).toBeGreaterThan(0);
  expect(screen.getByRole('link', { name: 'İlanlarım' })).toBeInTheDocument();
  expect(
    screen.getByText(/İlan paylaşabilirsin; her ilan bölüm onayından geçer/),
  ).toBeInTheDocument();
  expect(screen.queryByText(/4\. sınıflar ve mezunlar paylaşabilir/)).not.toBeInTheDocument();
});
it('ilan hızlı yongası önceki arama ve kurumu korur, sayfayı sıfırlar', () => {
  listNavigation.push.mockReset();
  renderWithToasts(
    <PostingList
      canPost={false}
      filters={{ q: 'staj', organizationName: 'Örnek Kurum', page: 3 }}
      options={options}
      page={{ items: [posting], total: 25, page: 3, pageSize: 20, ...sections }}
    />,
  );
  const quick = screen.getByRole('group', { name: 'Hızlı filtreler' });
  const remote = within(quick).getByRole('button', { name: 'Uzaktan' });
  expect(remote).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(remote);
  expect(listNavigation.push).toHaveBeenCalledWith(
    '/ilanlar?q=staj&organizationName=%C3%96rnek+Kurum&remote=true&tur=kisisel',
  );
});
it('seçili ilan yongası temaya duyarlı yazı rengi kullanır (koyu temada okunur)', () => {
  renderWithToasts(
    <PostingList
      canPost={false}
      filters={{ remote: true }}
      options={options}
      page={{ items: [posting], total: 1, page: 1, pageSize: 20, ...sections }}
    />,
  );
  const remote = within(screen.getByRole('group', { name: 'Hızlı filtreler' })).getByRole(
    'button',
    {
      name: 'Uzaktan',
    },
  );
  expect(remote).toHaveAttribute('aria-pressed', 'true');
  expect(remote.className).toContain('text-on-primary');
  expect(remote.className).not.toContain('text-white');
});
it('arama taslağı hızlı filtreyle URL’ye taşınır; tek karakter alan hatası verir', () => {
  listNavigation.push.mockReset();
  renderWithToasts(
    <PostingList
      canPost={false}
      filters={{}}
      options={options}
      page={{ items: [posting], total: 1, page: 1, pageSize: 20, ...sections }}
    />,
  );
  const search = screen.getByRole('searchbox', { name: 'Pozisyon veya kurum ara' });
  const remote = within(screen.getByRole('group', { name: 'Hızlı filtreler' })).getByRole(
    'button',
    {
      name: 'Uzaktan',
    },
  );
  fireEvent.change(search, { target: { value: 'v' } });
  fireEvent.click(remote);
  expect(listNavigation.push).not.toHaveBeenCalled();
  expect(search).toHaveAccessibleDescription(/En az 2 karakter/);
  fireEvent.change(search, { target: { value: 'veri' } });
  fireEvent.click(remote);
  expect(listNavigation.push).toHaveBeenCalledWith('/ilanlar?q=veri&remote=true&tur=kisisel');
});
it('detayda yalnız güvenli dış bağlantı ve yazarın kimliği yoktur', () => {
  renderWithToasts(
    <PostingDetail
      posting={{
        ...posting,
        description: 'Açıklama',
        applyUrl: 'https://example.org/basvur',
      }}
    />,
  );
  expect(screen.getByRole('link', { name: /Başvur/ })).toHaveAttribute(
    'rel',
    'noopener noreferrer',
  );
  expect(screen.queryByRole('link', { name: 'İletişim iste' })).not.toBeInTheDocument();
});
it('her adım yalnız kendi alanlarını doğrular, odak ve girilen değerler korunur', async () => {
  const save = vi.fn(),
    submit = vi.fn();
  const { addDays, istanbulDay } = await import('./model');
  renderWithToasts(<PostingEditor context={context} save={save} submit={submit} />);
  fireEvent.click(screen.getByRole('radio', { name: /Başka bir sitede/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  const title = screen.getByLabelText(/Pozisyon adı/);
  await waitFor(() => expect(title).toHaveFocus());
  expect(title).toHaveAttribute('aria-invalid', 'true');
  expect(title).toHaveAttribute('aria-describedby');
  expect(document.getElementById(title.getAttribute('aria-describedby')!)).toHaveTextContent(
    'Bu alanı kontrol et.',
  );
  expect(screen.getByRole('heading', { name: /İlanı anlat$/ })).toBeVisible();
  fireEvent.change(title, { target: { value: 'Yazılım stajyeri' } });
  fireEvent.change(screen.getByLabelText(/Kurum adı/), { target: { value: 'Örnek Kurum' } });
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  const details = screen.getByRole('heading', { name: /Ayrıntılar ve başvuru$/ });
  await waitFor(() => expect(details).toHaveFocus());
  expect(details).toHaveAccessibleName('Adım 2 / 3: Ayrıntılar ve başvuru');
  expect(details).toHaveAttribute('tabindex', '-1');
  expect(screen.getByText('Adım 2 / 3: Ayrıntılar ve başvuru')).not.toHaveAttribute('aria-current');
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  const description = screen.getByLabelText(/^Açıklama/);
  await waitFor(() => expect(description).toHaveFocus());
  expect(details).not.toHaveAttribute('tabindex');
  expect(description).toHaveAttribute('aria-invalid', 'true');
  expect(description).toHaveAttribute('aria-describedby');
  fireEvent.change(description, {
    target: { value: 'Öğrenciler için gerçek projelerde öğrenme fırsatı sunan örnek bir staj.' },
  });
  fireEvent.change(screen.getByLabelText(/^Konum/), { target: { value: 'İstanbul' } });
  fireEvent.change(screen.getByLabelText(/Son başvuru tarihi/), {
    target: { value: addDays(istanbulDay(), 14) },
  });
  fireEvent.click(screen.getByRole('checkbox', { name: /YBS/ }));
  fireEvent.change(screen.getByLabelText(/İlanın asıl sayfası/), {
    target: { value: 'https://example.org/staj' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /İlan önizlemesi$/ })).toHaveFocus(),
  );
  const newFocus = vi.fn();
  screen.getByRole('heading', { name: /İlan önizlemesi$/ }).addEventListener('focus', newFocus);
  fireEvent.click(screen.getByRole('button', { name: 'Geri' }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /Ayrıntılar ve başvuru$/ })).toHaveFocus(),
  );
  await waitFor(() => expect(newFocus).toHaveBeenCalled());
  expect(screen.getByLabelText(/^Açıklama/)).toHaveValue(
    'Öğrenciler için gerçek projelerde öğrenme fırsatı sunan örnek bir staj.',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Geri' }));
  await waitFor(() => expect(screen.getByRole('heading', { name: /İlanı anlat$/ })).toHaveFocus());
  expect(screen.getByLabelText(/Pozisyon adı/)).toHaveValue('Yazılım stajyeri');
  expect(save).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
});
it('iletişim eylemi yazar kimliği taşımadan ilan üzerinden açılır', () => {
  renderWithToasts(
    <PostingDetail
      canRequestContact
      posting={{
        ...posting,
        applyMethod: 'CONTACT_REQUEST',
        description: 'Açıklama',
        applyUrl: null,
      }}
    />,
  );
  const link = screen.getByRole('link', { name: 'İletişim iste' });
  expect(link).toHaveAttribute('href', '/ilanlar/job-1/iletisim');
  expect(document.body.innerHTML).not.toContain('gizli-yazar');
});
it('talep edilemeyen ilan için düğme yerine tek nötr açıklama gösterilir', () => {
  renderWithToasts(
    <PostingDetail
      posting={{
        ...posting,
        applyMethod: 'CONTACT_REQUEST',
        description: 'Açıklama',
        applyUrl: null,
      }}
    />,
  );
  expect(screen.queryByRole('link', { name: 'İletişim iste' })).not.toBeInTheDocument();
  expect(screen.getByText('Bu ilan için şu anda iletişim talebi oluşturulamıyor.')).toBeVisible();
});
it('ilan iletişimi yalnız ilan kimliği ve seçilen alanlarla gönderilir', async () => {
  const { PostingContactForm } = await import('./contact');
  const send = vi
    .fn()
    .mockResolvedValue({ ok: true, data: { requestId: 'istek', status: 'PENDING' } });
  renderWithToasts(
    <PostingContactForm postingId="ilan-123" requestableFields={['EMAIL']} send={send} />,
  );
  fireEvent.click(screen.getByRole('checkbox', { name: 'E-posta' }));
  const submit = screen.getByRole('button', { name: 'Talep gönder' });
  const bar = submit.closest('[data-action-bar]') as HTMLElement;
  fireEvent.click(submit);
  await waitFor(() =>
    expect(send).toHaveBeenCalledWith({ jobPostingId: 'ilan-123', fields: ['EMAIL'], message: '' }),
  );
  expect(await within(bar).findByText('Onay bekliyor')).toHaveAttribute('role', 'status');
  expect(within(bar).getByRole('link', { name: 'Taleplerim' })).toHaveAttribute(
    'href',
    '/hesap/iletisim?box=OUTGOING',
  );
  expect(within(bar).queryByRole('button', { name: 'Talep gönder' })).not.toBeInTheDocument();
});
it('ilan iletişiminde alan seçimi yoksa hata seçeneğe bağlanır ve odak korunur', async () => {
  const { PostingContactForm } = await import('./contact');
  const send = vi.fn();
  renderWithToasts(
    <PostingContactForm postingId="ilan-123" requestableFields={['EMAIL']} send={send} />,
  );
  const checkbox = screen.getByRole('checkbox', { name: 'E-posta' });
  fireEvent.submit(screen.getByRole('button', { name: 'Talep gönder' }).closest('form')!);
  expect(send).not.toHaveBeenCalled();
  expect(checkbox).toHaveFocus();
  expect(checkbox).toBeInvalid();
  expect(checkbox).toHaveAccessibleDescription(/en az bir/i);
});
it('ilan iletişiminde 501 karakterlik not kesilmeden reddedilir', async () => {
  const { PostingContactForm } = await import('./contact');
  const send = vi.fn();
  renderWithToasts(
    <PostingContactForm postingId="ilan-123" requestableFields={['EMAIL']} send={send} />,
  );
  fireEvent.click(screen.getByRole('checkbox', { name: 'E-posta' }));
  const note = screen.getByLabelText(/Kısa not/);
  expect(note).not.toHaveAttribute('maxlength');
  fireEvent.change(note, { target: { value: 'İ'.repeat(501) } });
  fireEvent.submit(screen.getByRole('button', { name: 'Talep gönder' }).closest('form')!);
  expect(send).not.toHaveBeenCalled();
  expect(note).toHaveValue('İ'.repeat(501));
  expect(note).toHaveFocus();
  expect(note).toBeInvalid();
  expect(note).toHaveAccessibleDescription(/En fazla 500 karakter yaz/);
});
it('ilan iletişimi 251 ayrışık harfi tek tek sayar ve NFC gönderir', async () => {
  const { PostingContactForm } = await import('./contact');
  const send = vi.fn().mockResolvedValue({ ok: true, data: { requestId: 'r', status: 'PENDING' } });
  renderWithToasts(
    <PostingContactForm postingId="ilan-123" requestableFields={['EMAIL']} send={send} />,
  );
  fireEvent.click(screen.getByRole('checkbox', { name: 'E-posta' }));
  const note = screen.getByLabelText(/Kısa not/);
  fireEvent.change(note, { target: { value: 'İ'.normalize('NFD').repeat(251) } });
  expect(note).toHaveAccessibleDescription(/251 \/ 500 karakter/);
  fireEvent.submit(screen.getByRole('button', { name: 'Talep gönder' }).closest('form')!);
  await waitFor(() =>
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ message: 'İ'.repeat(251) })),
  );
});
it('ilan iletişiminde sunucu not alanını reddederse not ve seçim korunur', async () => {
  const { PostingContactForm } = await import('./contact');
  const send = vi.fn().mockResolvedValue({
    ok: false,
    errorCode: 'VALIDATION_INVALID',
    fieldErrors: { message: 'VALIDATION_INVALID' },
  });
  renderWithToasts(
    <PostingContactForm postingId="ilan-123" requestableFields={['EMAIL']} send={send} />,
  );
  const checkbox = screen.getByRole('checkbox', { name: 'E-posta' });
  fireEvent.click(checkbox);
  const note = screen.getByLabelText(/Kısa not/);
  fireEvent.change(note, { target: { value: 'Türkçe not' } });
  fireEvent.submit(screen.getByRole('button', { name: 'Talep gönder' }).closest('form')!);
  await waitFor(() => expect(note).toHaveFocus());
  expect(note).toHaveValue('Türkçe not');
  expect(note).toBeInvalid();
  expect(note).toHaveAttribute('aria-describedby');
  expect(checkbox).toBeChecked();
});
it('ilan iletişiminde çift gönderim tek istektir ve hata notu korur', async () => {
  const { PostingContactForm } = await import('./contact');
  const gate = Promise.withResolvers<{
    ok: true;
    data: { requestId: string; status: 'PENDING' };
  }>();
  const send = vi.fn(() => gate.promise);
  renderWithToasts(<PostingContactForm postingId="p" requestableFields={['EMAIL']} send={send} />);
  fireEvent.click(screen.getByRole('checkbox', { name: 'E-posta' }));
  const note = screen.getByLabelText(/Kısa not/);
  fireEvent.change(note, { target: { value: 'Notum' } });
  const button = screen.getByRole('button', { name: 'Talep gönder' });
  fireEvent.submit(button.closest('form')!);
  fireEvent.submit(button.closest('form')!);
  expect(send).toHaveBeenCalledTimes(1);
  expect(button).toHaveAttribute('aria-busy', 'true');
  await act(async () => gate.reject(new Error('ağ')));
  expect(note).toHaveValue('Notum');
  expect(await screen.findByText(/Beklenmeyen bir sorun/)).toBeVisible();
});
it('önizleme son başvuru gününü okunur Türkçe tarihle gösterir, ham ISO yazmaz', async () => {
  const { addDays, formatDeadline, istanbulDay } = await import('./model');
  renderWithToasts(<PostingEditor context={context} save={vi.fn()} submit={vi.fn()} />);
  fireEvent.click(screen.getByRole('radio', { name: /Başka bir sitede/ }));
  fireEvent.change(screen.getByLabelText(/Pozisyon adı/), {
    target: { value: 'Yazılım stajyeri' },
  });
  fireEvent.change(screen.getByLabelText(/Kurum adı/), { target: { value: 'Örnek Kurum' } });
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  fireEvent.change(screen.getByLabelText(/^Açıklama/), {
    target: { value: 'Öğrenciler için gerçek projelerde öğrenme fırsatı sunan örnek bir staj.' },
  });
  fireEvent.change(screen.getByLabelText(/^Konum/), { target: { value: 'İstanbul' } });
  const deadline = addDays(istanbulDay(), 14);
  fireEvent.change(screen.getByLabelText(/Son başvuru tarihi/), { target: { value: deadline } });
  fireEvent.click(screen.getByRole('checkbox', { name: /YBS/ }));
  fireEvent.change(screen.getByLabelText(/İlanın asıl sayfası/), {
    target: { value: 'https://example.org/staj' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  expect(screen.getByText(`İstanbul · ${formatDeadline(deadline)}`)).toBeVisible();
  expect(screen.queryByText(deadline, { exact: false })).toBeNull();
});

it('taslakta 100 NFD harf NFC başlık olarak kaydedilir', async () => {
  const save = vi.fn().mockResolvedValue({ ok: true, data: { id: 'draft-nfc' } });
  renderWithToasts(<PostingEditor context={context} save={save} submit={vi.fn()} />);
  fireEvent.change(screen.getByLabelText(/Pozisyon adı/), {
    target: { value: 'İ'.normalize('NFD').repeat(100) },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ content: expect.objectContaining({ title: 'İ'.repeat(100) }) }),
    ),
  );
});

it('taslak başlığı NFC sınırını aşarsa metni korur, alan hatasını ve odağı gösterir', async () => {
  const save = vi.fn();
  renderWithToasts(<PostingEditor context={context} save={save} submit={vi.fn()} />);
  const title = screen.getByLabelText(/Pozisyon adı/);
  const value = 'İ'.normalize('NFD').repeat(121);
  fireEvent.change(title, { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
  expect(save).not.toHaveBeenCalled();
  expect(title).toHaveValue(value);
  expect(title).toHaveAttribute('aria-invalid', 'true');
  expect(document.getElementById(title.getAttribute('aria-describedby')!)).toHaveTextContent(
    'En fazla 120 karakter gir.',
  );
  await waitFor(() => expect(title).toHaveFocus());
});

it('tamamlanmış ilan taslak olarak kaydedilir ve ardından incelemeye gönderilir', async () => {
  const { addDays, istanbulDay } = await import('./model');
  const gate = Promise.withResolvers<never>();
  const save = vi
    .fn()
    .mockReturnValueOnce(gate.promise)
    .mockResolvedValue({ ok: true, data: { id: 'draft-1' } });
  const submit = vi
    .fn()
    .mockResolvedValue({ ok: true, data: { postingId: 'draft-1', status: 'PENDING' } });
  renderWithToasts(<PostingEditor context={context} save={save} submit={submit} />);
  fireEvent.click(screen.getByRole('radio', { name: /Başka bir sitede/ }));
  fireEvent.change(screen.getByLabelText(/Pozisyon adı/), {
    target: { value: 'Yazılım stajyeri' },
  });
  fireEvent.change(screen.getByLabelText(/Kurum adı/), { target: { value: 'Örnek Kurum' } });
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  fireEvent.change(screen.getByLabelText(/^Açıklama/), {
    target: { value: 'Öğrenciler için gerçek projelerde öğrenme fırsatı sunan örnek bir staj.' },
  });
  fireEvent.change(screen.getByLabelText(/^Konum/), { target: { value: 'İstanbul' } });
  fireEvent.change(screen.getByLabelText(/Son başvuru tarihi/), {
    target: { value: addDays(istanbulDay(), 14) },
  });
  fireEvent.click(screen.getByRole('checkbox', { name: /YBS/ }));
  fireEvent.change(screen.getByLabelText(/İlanın asıl sayfası/), {
    target: { value: 'https://example.org/staj' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  const button = screen.getByRole('button', { name: 'İncelemeye gönder' });
  act(() => {
    button.click();
    button.click();
  });
  expect(save).toHaveBeenCalledTimes(1);
  expect(button).toHaveAttribute('aria-busy', 'true');
  await act(async () => gate.reject(new Error('ağ')));
  expect(screen.getByText('Yazılım stajyeri')).toBeVisible();
  expect(await screen.findByText(/Beklenmeyen bir sorun/)).toBeVisible();
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'İncelemeye gönder' })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole('button', { name: 'İncelemeye gönder' }));
  await waitFor(() => expect(submit).toHaveBeenCalledWith({ postingId: 'draft-1' }));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      departmentId: 'dep',
      content: expect.objectContaining({ title: 'Yazılım stajyeri', targetDepartmentIds: ['dep'] }),
    }),
  );
});
const pendingItem = {
  id: 'job-1',
  status: 'PENDING' as const,
  kind: 'INTERNSHIP' as const,
  title: 'Staj',
  organizationName: 'Kurum',
  companyId: null,
  location: 'İstanbul',
  isRemote: false,
  description: 'Örnek açıklama',
  applyMethod: 'URL' as const,
  applyUrl: 'https://example.org',
  deadlineOn: '2027-01-01',
  departmentId: 'dep',
  targetDepartments: [{ id: 'dep', name: 'YBS' }],
  tagIds: [],
  targetGrades: [],
  moderationNote: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  submittedAt: new Date(),
  publishedAt: null,
  endedAt: null,
  author: { displayName: 'Yetkili kişi', role: 'ALUMNI' as const },
};
it.each([
  ['title', /Pozisyon adı/],
  ['kind', /İlan türü/],
  ['companyId', /Kurum adı/],
  ['isRemote', /Uzaktan çalışılabilir/],
  ['tagIds', /İlan etiketleri/],
  ['targetGrades', /Hedef sınıflar/],
  ['applyMethod', /Ne paylaşıyorsun/],
])('son adımda sunucunun %s alan hatası doğru alana götürür', async (field, label) => {
  const { addDays, istanbulDay } = await import('./model');
  const save = vi.fn().mockResolvedValue({
    ok: false,
    errorCode: 'VALIDATION_INVALID',
    fieldErrors: { [`content.${field}`]: 'VALIDATION_INVALID' },
  });
  const initial = {
    ...pendingItem,
    title: 'Yazılım stajyeri',
    description: 'Öğrenciler için gerçek projelerde öğrenme fırsatı sunan örnek bir staj.',
    deadlineOn: addDays(istanbulDay(), 14),
  };
  renderWithToasts(
    <PostingEditor context={context} initial={initial} save={save} submit={vi.fn()} />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  fireEvent.click(screen.getByRole('button', { name: 'İncelemeye gönder' }));
  const control =
    field === 'tagIds' || field === 'targetGrades' || field === 'applyMethod'
      ? await screen.findByRole('group', { name: label })
      : await screen.findByLabelText(label);
  await waitFor(() => expect(control).toHaveFocus());
  expect(control).toHaveAttribute('aria-invalid', 'true');
  expect(control).toHaveAttribute('aria-describedby');
});
it('moderatör sözleşmedeki geçerli gerekçeyle ilanı reddeder', async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  const { PostingModeration } = await import('./manage');
  const review = vi
    .fn()
    .mockResolvedValue({ ok: true, data: { postingId: 'job-1', status: 'REJECTED' } });
  renderWithToasts(
    <PostingModeration
      initial={{ items: [pendingItem], nextCursor: null }}
      review={review}
      list={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Reddet' }));
  fireEvent.change(screen.getByLabelText(/Ret gerekçesi/), { target: { value: 'abc' } });
  fireEvent.click(screen.getByRole('button', { name: 'İlanı reddet' }));
  await waitFor(() =>
    expect(review).toHaveBeenCalledWith({ postingId: 'job-1', decision: 'REJECT', reason: 'abc' }),
  );
});
it('moderasyon onay penceresi ne olacağını söyler: yayımlamada bildirim, reddetmede gerekçenin gösterilmesi', async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  const { PostingModeration } = await import('./manage');
  renderWithToasts(
    <PostingModeration
      initial={{ items: [pendingItem], nextCursor: null }}
      review={vi.fn()}
      list={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Yayımla' }));
  const publish = screen.getByRole('dialog');
  expect(
    within(publish).getByText('İlan yayımlanır ve paylaşan kişiye bildirim gider.'),
  ).toBeVisible();
  fireEvent.click(within(publish).getByRole('button', { name: 'Vazgeç' }));
  fireEvent.click(screen.getByRole('button', { name: 'Reddet' }));
  const reject = screen.getByRole('dialog');
  expect(
    within(reject).getByText('Yazdığın gerekçe ilanı paylaşan kişiye gösterilir.'),
  ).toBeVisible();
  expect(within(reject).queryByText(/bildirim gider/)).toBeNull();
});
it('düzenlemede değiştirilmemiş sözlük kurumu korunur', async () => {
  const initial = {
    id: 'job-1',
    status: 'DRAFT' as const,
    kind: 'INTERNSHIP' as const,
    title: 'Staj',
    organizationName: 'Kurum',
    companyId: 'company-1',
    location: 'İstanbul',
    isRemote: false,
    description: null,
    applyMethod: null,
    applyUrl: null,
    deadlineOn: null,
    departmentId: 'dep',
    targetDepartments: [],
    tagIds: [],
    targetGrades: [],
    moderationNote: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    submittedAt: null,
    publishedAt: null,
    endedAt: null,
  };
  const save = vi.fn().mockResolvedValue({ ok: true, data: initial });
  renderWithToasts(
    <PostingEditor context={context} initial={initial} save={save} submit={vi.fn()} />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ content: expect.objectContaining({ companyId: 'company-1' }) }),
    ),
  );
});
it('ağ hatasında ham hata metni gösterilmez, kullanıcıya kararlı hata sunulur', async () => {
  const { PostingContactForm } = await import('./contact');
  renderWithToasts(
    <PostingContactForm
      postingId="ilan-123"
      requestableFields={['EMAIL']}
      send={vi.fn().mockRejectedValue(new Error('gizli ağ ayrıntısı'))}
    />,
  );
  fireEvent.click(screen.getByRole('checkbox', { name: 'E-posta' }));
  fireEvent.click(screen.getByRole('button', { name: 'Talep gönder' }));
  expect(await screen.findByText(messages.errors.codes.SERVER_UNEXPECTED)).toBeVisible();
  expect(document.body.textContent).not.toContain('gizli ağ ayrıntısı');
});

it.each(['http://example.org/staj', 'javascript:alert(1)', 'data:text/html,example'])(
  'okuyucuya güvenli olmayan %s başvuru bağlantısı sunulmaz',
  (applyUrl) => {
    renderWithToasts(<PostingDetail posting={{ ...posting, description: 'Açıklama', applyUrl }} />);
    expect(screen.queryByRole('link', { name: /Başvur/ })).not.toBeInTheDocument();
  },
);
it('60 gün sınırındaki taslak kaydedilir, 61. gün istemcide reddedilir', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-08T12:00:00Z'));
  try {
    const { addDays, istanbulDay } = await import('./model');
    const save = vi.fn().mockResolvedValue({ ok: true, data: { id: 'date-boundary' } });
    renderWithToasts(<PostingEditor context={context} save={save} submit={vi.fn()} />);
    fireEvent.click(screen.getByRole('radio', { name: /Başka bir sitede/ }));
    fireEvent.change(screen.getByLabelText(/Pozisyon adı/), { target: { value: 'Staj' } });
    fireEvent.change(screen.getByLabelText(/Kurum adı/), { target: { value: 'Kurum' } });
    fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
    const date = screen.getByLabelText(/Son başvuru tarihi/);
    expect(date).toHaveAttribute('max', addDays(istanbulDay(), 60));
    fireEvent.change(date, { target: { value: addDays(istanbulDay(), 61) } });
    fireEvent.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
    expect(
      (await screen.findAllByText('Bugünden başlayarak en fazla 60 gün sonrası seçilebilir.'))[0],
    ).toBeVisible();
    expect(save).not.toHaveBeenCalled();
    fireEvent.change(date, { target: { value: addDays(istanbulDay(), 60) } });
    fireEvent.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  } finally {
    vi.useRealTimers();
  }
});
it('ilan araması ortak SearchBar: ipucu açıklama olarak okunur; arama, hızlı süzgeçler ve diğer süzgeçler tek kartta', () => {
  renderWithToasts(
    <PostingList
      canPost={false}
      filters={{}}
      options={options}
      page={{ items: [posting], total: 1, page: 1, pageSize: 20, ...sections }}
    />,
  );

  const box = screen.getByRole('searchbox', { name: 'Pozisyon veya kurum ara' });
  expect(box).toHaveAccessibleDescription('İlan ara');
  expect(box.parentElement).toBe(screen.getByRole('button', { name: 'Ara' }).parentElement);
  const form = box.closest('form')!;
  // Arama, hızlı süzgeçler ve "Diğer filtreler" tek kartta (aynı form) durur.
  expect(form).toContainElement(screen.getByRole('group', { name: 'Hızlı filtreler' }));
  expect(form).toContainElement(screen.getByText('Diğer filtreler', { selector: 'summary' }));
  expect(form).toContainElement(screen.getByRole('button', { name: 'Diğer filtreler' }));
});

it('mobil süzgeçler alt sayfada uygulanır ve arama metni korunur', async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  renderWithToasts(
    <PostingList
      canPost={false}
      filters={{ q: 'tasarım' }}
      options={options}
      page={{ items: [posting], total: 1, page: 1, pageSize: 20, ...sections }}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Diğer filtreler' }));
  const dialog = screen.getByRole('dialog');
  // Alt sayfada yalnız az kullanılanlar durur; tür, uzaktan ve konum kartta.
  for (const label of ['Kurum', 'Hedef bölüm', 'Sektör', 'Kalan süre']) {
    expect(within(dialog).getByLabelText(label, { exact: true })).toHaveProperty(
      'tagName',
      'SELECT',
    );
  }
  for (const label of ['Konum', 'İlan türü']) {
    expect(within(dialog).queryByLabelText(label, { exact: true })).not.toBeInTheDocument();
  }
  const apply = within(dialog).getByRole('button', { name: 'Filtreleri uygula' });
  const form = document.getElementById(apply.getAttribute('form')!);
  expect(form).toHaveAttribute('action', '/ilanlar');
  expect(new FormData(form as HTMLFormElement).get('q')).toBe('tasarım');
});

it.each(['PUBLISH', 'REJECT'] as const)(
  'B2: %s kararı odağı sonraki ilana, son kararda başlığa taşır',
  async (decision) => {
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open');
    };
    const { PostingModeration } = await import('./manage');
    const review = vi.fn().mockResolvedValue({
      ok: true,
      data: { postingId: 'job-1', status: decision === 'PUBLISH' ? 'PUBLISHED' : 'REJECTED' },
    });
    const { user } = renderWithToasts(
      <PostingModeration
        initial={{
          items: [pendingItem, { ...pendingItem, id: 'job-2', title: 'İkinci ilan' }],
          nextCursor: null,
        }}
        review={review}
        list={vi.fn()}
      />,
    );
    const action = decision === 'PUBLISH' ? 'Yayımla' : 'Reddet';
    await user.click(screen.getAllByRole('button', { name: action })[0]!);
    if (decision === 'REJECT')
      await user.type(screen.getByLabelText(/Ret gerekçesi/), 'Geçerli ret gerekçesi');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: decision === 'PUBLISH' ? 'Onayla' : 'İlanı reddet',
      }),
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Yayımla' })).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Yayımla' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Onayla' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: messages.jobs.moderationTitle })).toHaveFocus(),
    );
  },
);

it('B3: boş ret ilk hatalı alana odaklanır ve alan altı açıklama taşır', async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  const { PostingModeration } = await import('./manage');
  const review = vi.fn();
  const { user } = renderWithToasts(
    <PostingModeration
      initial={{ items: [pendingItem], nextCursor: null }}
      review={review}
      list={vi.fn()}
    />,
  );
  await user.click(screen.getByRole('button', { name: 'Reddet' }));
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'İlanı reddet' }),
  );
  const reason = screen.getByLabelText(/Ret gerekçesi/);
  expect(reason).toHaveFocus();
  expect(reason).toHaveAttribute('aria-invalid', 'true');
  expect(reason).toHaveAccessibleDescription(/En az 3 karakterlik bir gerekçe yaz/);
  expect(review).not.toHaveBeenCalled();
});

it('tek adım duyurusu ve odaktaki alan açıklaması kullanılır; fieldset odağı geçicidir', async () => {
  renderWithToasts(<PostingEditor context={context} save={vi.fn()} submit={vi.fn()} />);
  fireEvent.click(screen.getByRole('radio', { name: /Başka bir sitede/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  const title = screen.getByLabelText(/Pozisyon adı/);
  await waitFor(() => expect(title).toHaveFocus());
  expect(title).toHaveAccessibleDescription('Bu alanı kontrol et.');
  const message = document.getElementById(title.getAttribute('aria-describedby')!)!;
  expect(message.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  expect(document.querySelectorAll('[data-hydrated] [role=alert]')).toHaveLength(0);
  fireEvent.change(title, { target: { value: 'Yazılım stajyeri' } });
  fireEvent.change(screen.getByLabelText(/Kurum adı/), { target: { value: 'Kurum' } });
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  const heading = screen.getByRole('heading', { name: 'Adım 2 / 3: Ayrıntılar ve başvuru' });
  await waitFor(() => expect(heading).toHaveFocus());
  expect(
    screen.getByText('Adım 2 / 3: Ayrıntılar ve başvuru').closest('[aria-hidden]'),
  ).toHaveAttribute('aria-hidden', 'true');
  expect(document.querySelectorAll('fieldset[tabindex]')).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  const summary = screen.getByText(messages.jobs.formSummary).parentElement!;
  const targetLink = within(summary).getByRole('button', { name: 'Hedef bölümler' });
  fireEvent.click(targetLink);
  const target = screen.getByRole('group', { name: /Hedef bölümler/ });
  await waitFor(() => expect(target).toHaveFocus());
  expect(target).toHaveAttribute('tabindex', '-1');
  expect(target).toHaveAccessibleDescription('Bu alanı kontrol et.');
  screen.getByLabelText(/^Açıklama/).focus();
  expect(target).not.toHaveAttribute('tabindex');
  expect(document.querySelectorAll('[data-hydrated] [role=alert]')).toHaveLength(0);
});

it.each([
  ['JOB_POSTING_DEADLINE_INVALID', /Son başvuru tarihi/],
  ['JOB_POSTING_TARGET_INVALID', /Hedef bölümler/],
  ['JOB_POSTING_URL_INVALID', /İlanın asıl sayfası/],
] as const)('alan verilmeyen %s sunucu hatası ilgili alana götürür', async (code, label) => {
  const { addDays, istanbulDay } = await import('./model');
  const initial = {
    ...pendingItem,
    title: 'Yazılım stajyeri',
    description: 'Öğrenciler için gerçek projelerde öğrenme fırsatı sunan örnek bir staj.',
    deadlineOn: addDays(istanbulDay(), 14),
  };
  const save = vi.fn().mockResolvedValue({ ok: true, data: initial });
  const submit = vi.fn().mockResolvedValue({ ok: false, errorCode: code });
  renderWithToasts(
    <PostingEditor context={context} initial={initial} save={save} submit={submit} />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  fireEvent.click(screen.getByRole('button', { name: 'İncelemeye gönder' }));
  const target =
    code === 'JOB_POSTING_TARGET_INVALID'
      ? await screen.findByRole('group', { name: label })
      : await screen.findByLabelText(label);
  await waitFor(() => expect(target).toHaveFocus());
  expect(target).toHaveAttribute('aria-invalid', 'true');
  expect(target).toHaveAccessibleDescription(expect.stringContaining(messages.errors.codes[code]));
});

it('sunucu hatası özetindeki başka adım bağlantısı o alanı açar ve odaklar', async () => {
  const { addDays, istanbulDay } = await import('./model');
  const initial = {
    ...pendingItem,
    title: 'Yazılım stajyeri',
    description: 'Öğrenciler için gerçek projelerde öğrenme fırsatı sunan örnek bir staj.',
    deadlineOn: addDays(istanbulDay(), 14),
  };
  const save = vi.fn().mockResolvedValue({
    ok: false,
    errorCode: 'VALIDATION_INVALID',
    fieldErrors: {
      'content.title': 'VALIDATION_INVALID',
      'content.description': 'VALIDATION_INVALID',
    },
  });
  renderWithToasts(
    <PostingEditor context={context} initial={initial} save={save} submit={vi.fn()} />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  fireEvent.click(screen.getByRole('button', { name: 'İncelemeye gönder' }));
  await waitFor(() => expect(screen.getByLabelText(/Pozisyon adı/)).toHaveFocus());
  fireEvent.click(screen.getByRole('button', { name: /^Açıklama$/ }));
  await waitFor(() => expect(screen.getByLabelText(/^Açıklama/)).toHaveFocus());
});

it('alanı bilinmeyen sunucu hatası özette kalır ve odağı alır', async () => {
  const save = vi.fn().mockResolvedValue({ ok: false, errorCode: 'SERVER_UNEXPECTED' });
  renderWithToasts(<PostingEditor context={context} save={save} submit={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
  const summary = (await screen.findByText(messages.errors.codes.SERVER_UNEXPECTED)).parentElement!;
  await waitFor(() => expect(summary).toHaveFocus());
  expect(summary.querySelectorAll('button')).toHaveLength(0);
  expect(summary).toHaveAttribute('tabindex', '-1');
  screen.getByRole('button', { name: 'Taslağı kaydet' }).focus();
  expect(summary).not.toHaveAttribute('tabindex');
});

it('kit onay kutuları etiket ve klavyeyle değişir; taslak değerleri ve sınır korunur', async () => {
  const tags = Array.from({ length: 6 }, (_, i) => ({
    id: `tag-${i}`,
    slug: `custom-${i}`,
    label: `Etiket ${i}`,
  }));
  const save = vi.fn().mockResolvedValue({ ok: true, data: { id: 'draft-1' } });
  const { user } = renderWithToasts(
    <PostingEditor context={{ ...context, availableTags: tags }} save={save} submit={vi.fn()} />,
  );
  await user.click(screen.getByRole('radio', { name: /Başka bir sitede/ }));
  await user.type(screen.getByLabelText(/Pozisyon adı/), 'Yazılım stajyeri');
  await user.type(screen.getByLabelText(/Kurum adı/), 'Örnek Kurum');
  await user.click(screen.getByRole('button', { name: 'Devam et' }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /Ayrıntılar ve başvuru$/ })).toHaveFocus(),
  );
  const remote = screen.getByRole('checkbox', { name: /Uzaktan çalışılabilir/ });
  remote.focus();
  await user.keyboard(' ');
  expect(remote).toBeChecked();
  await user.click(screen.getByText('YBS · İşletme'));
  expect(screen.getByRole('checkbox', { name: 'YBS · İşletme' })).toBeChecked();
  for (let i = 0; i < 5; i++) await user.click(screen.getByText(`Etiket ${i}`));
  expect(screen.getByRole('checkbox', { name: 'Etiket 5' })).toBeDisabled();
  await user.click(screen.getByText('3. sınıf'));
  await user.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({
          isRemote: true,
          targetDepartmentIds: ['dep'],
          tagIds: tags.slice(0, 5).map((tag) => tag.id),
          targetGrades: [3],
        }),
      }),
    ),
  );
});

it('kartta seçilen tür, konum ve uzaktan "Ara" ile gönderilen formda aynı ad ve değerle korunur', () => {
  renderWithToasts(
    <PostingList
      canPost={false}
      filters={{ kind: 'INTERNSHIP', location: 'İstanbul', remote: true }}
      options={options}
      page={{ items: [posting], total: 1, page: 1, pageSize: 20, ...sections }}
    />,
  );
  const data = new FormData(screen.getByRole('search') as HTMLFormElement);
  expect(data.getAll('kind')).toEqual(['INTERNSHIP']);
  expect(data.getAll('location')).toEqual(['İstanbul']);
  expect(data.getAll('remote')).toEqual(['true']);
  expect(data.get('tur')).toBe('kisisel');
});

it('hedef bölüm sınırına ulaşınca yalnız seçilmemiş bölümler kilitlenir, seçim kaldırılınca yenisi seçilebilir', async () => {
  const departments = Array.from({ length: 11 }, (_, i) => ({
    id: `department-${i}`,
    name: `Bölüm ${i}`,
    facultyName: 'Fakülte',
  }));
  const save = vi.fn().mockResolvedValue({ ok: true, data: { id: 'draft-1' } });
  renderWithToasts(
    <PostingEditor
      context={{ ...context, targetDepartments: departments }}
      save={save}
      submit={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('radio', { name: /Başka bir sitede/ }));
  fireEvent.change(screen.getByLabelText(/Pozisyon adı/), { target: { value: 'Veri analisti' } });
  fireEvent.change(screen.getByLabelText(/Kurum adı/), { target: { value: 'Örnek Kurum' } });
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  for (let i = 0; i < 10; i++)
    fireEvent.click(screen.getByRole('checkbox', { name: `Bölüm ${i} · Fakülte` }));
  const first = screen.getByRole('checkbox', { name: 'Bölüm 0 · Fakülte' });
  const extra = screen.getByRole('checkbox', { name: 'Bölüm 10 · Fakülte' });
  expect(first).toBeChecked();
  expect(first).toBeEnabled();
  expect(extra).toBeDisabled();
  fireEvent.click(first);
  expect(extra).toBeEnabled();
  fireEvent.click(extra);
  expect(extra).toBeChecked();
  expect(first).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({
          targetDepartmentIds: departments.slice(1).map((item) => item.id),
        }),
      }),
    ),
  );
});

it('sunucu alan hatasında odak, animasyon karesi React commitinden önce çalışsa da doğru alana gider', async () => {
  const frame = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
    callback(0);
    return 0;
  });
  try {
    const { addDays, istanbulDay } = await import('./model');
    const initial = {
      ...pendingItem,
      title: 'Yazılım stajyeri',
      description: 'Öğrenciler için gerçek projelerde öğrenme fırsatı sunan örnek bir staj.',
      deadlineOn: addDays(istanbulDay(), 14),
    };
    const save = vi.fn().mockResolvedValue({
      ok: false,
      errorCode: 'VALIDATION_INVALID',
      fieldErrors: { 'content.title': 'VALIDATION_INVALID' },
    });
    renderWithToasts(
      <PostingEditor context={context} initial={initial} save={save} submit={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
    fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
    fireEvent.click(screen.getByRole('button', { name: 'İncelemeye gönder' }));
    const field = await screen.findByLabelText(/Pozisyon adı/);
    await waitFor(() => expect(field).toHaveFocus());
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription(messages.errors.codes.VALIDATION_INVALID);
  } finally {
    frame.mockRestore();
  }
});

it('sektör seçimi paylaşılabilir filtreye ve sayfa bağlantısına taşınır', () => {
  const sectorId = '018f0000-0000-7000-8000-000000000001';
  renderWithToasts(
    <PostingList
      canPost={false}
      filters={{ sectorId }}
      options={options}
      sectors={[{ id: sectorId, name: 'Havacılık' }]}
      page={{ items: [posting], total: 25, page: 1, pageSize: 20, ...sections }}
    />,
  );
  const sector = screen.getByLabelText('Sektör');
  expect(sector).toHaveValue(sectorId);
  expect(sector).toHaveAttribute('name', 'sectorId');
  expect(screen.getByRole('link', { name: /Sonraki/ })).toHaveAttribute(
    'href',
    `/ilanlar?sectorId=${sectorId}&tur=kisisel&page=2`,
  );
  expect(screen.getByRole('link', { name: 'Filtreleri temizle' })).toHaveAttribute(
    'href',
    '/ilanlar?tur=kisisel',
  );
});

it('ilan ayrıntısı (kart 424): tek birincil eylem başlıkta, künye kutusu bilgileri taşır, şikâyet okuma sütununda', () => {
  renderWithToasts(
    <PostingDetail
      posting={{
        ...posting,
        companyId: 'c1',
        description: 'Açıklama metni',
        applyUrl: 'https://example.org/staj',
      }}
    />,
  );
  expect(screen.getByRole('link', { name: 'İlanlara dön' })).toHaveAttribute('href', '/ilanlar');
  const header = screen
    .getByRole('heading', { level: 1, name: 'Yazılım stajyeri' })
    .closest('header')!;
  expect(within(header).getByRole('link', { name: /Başvur/ })).toHaveAttribute(
    'href',
    'https://example.org/staj',
  );
  const facts = screen.getByRole('complementary', { name: 'İlan bilgileri' });
  expect(within(facts).getByRole('link', { name: 'Örnek Kurum' })).toHaveAttribute(
    'href',
    '/sirketler/c1',
  );
  expect(within(facts).getByText('Staj')).toBeVisible();
  expect(within(facts).getByText('İstanbul')).toBeVisible();
  expect(within(facts).getByText('YBS')).toBeVisible();
  // Açıklama ve ikincil eylem (şikâyet) künye kutusunda değil, okuma sütunundadır.
  expect(within(facts).queryByText('Açıklama metni')).not.toBeInTheDocument();
  expect(
    within(facts).queryByRole('button', { name: 'Bu ilanı şikâyet et' }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Bu ilanı şikâyet et' })).toBeVisible();
});
it('ilan ayrıntısı: iletişim isteği yöntemi başlıkta "İletişim iste", yapılamıyorsa açıklama yazılır', () => {
  const { unmount } = renderWithToasts(
    <PostingDetail
      canRequestContact
      posting={{
        ...posting,
        applyMethod: 'CONTACT_REQUEST',
        description: 'Açıklama',
        applyUrl: null,
      }}
    />,
  );
  const header = screen.getByRole('heading', { level: 1 }).closest('header')!;
  expect(within(header).getByRole('link', { name: 'İletişim iste' })).toHaveAttribute(
    'href',
    '/ilanlar/job-1/iletisim',
  );
  unmount();
  renderWithToasts(
    <PostingDetail
      posting={{
        ...posting,
        applyMethod: 'CONTACT_REQUEST',
        description: 'Açıklama',
        applyUrl: null,
      }}
    />,
  );
  expect(screen.queryByRole('link', { name: 'İletişim iste' })).not.toBeInTheDocument();
  expect(screen.getByText(/iletişim talebi oluşturulamıyor/)).toBeVisible();
});

// --- Öğrenci paylaşımı (kart 563) ---
const studentPosting: JobPostingCard = {
  ...posting,
  authorKind: 'STUDENT',
  sourceHost: 'youthall.com',
};

it('dışarıdan kartta kaynak, kişisel kartta yalnız yazar rolü gösterilir', () => {
  let view = renderUi(<PostingCard posting={studentPosting} />);
  expect(screen.getByText('Bir öğrenci paylaştı').closest('p')).toHaveTextContent(
    'Kaynak: youthall.com',
  );
  view.unmount();
  view = renderUi(<PostingCard posting={posting} />);
  expect(screen.queryByText('Bir öğrenci paylaştı')).not.toBeInTheDocument();
  expect(screen.getByText('Kaynak: example.com')).toBeVisible();
  view.unmount();
  view = renderUi(<PostingCard posting={{ ...studentPosting, sourceHost: null }} />);
  expect(screen.getByText('Bir öğrenci paylaştı')).toBeVisible();
  expect(screen.queryByText(/Kaynak:/)).not.toBeInTheDocument();
  view.unmount();
  renderUi(<PostingCard posting={{ ...posting, applyMethod: 'CONTACT_REQUEST' }} />);
  expect(screen.getByText(/Kişisel ilan · Mezun/)).toBeVisible();
  expect(screen.queryByText(/Kaynak:/)).not.toBeInTheDocument();
});

it('detayda öğrenci paylaşımı: paylaşan türü, kaynak alan adı ve "kabul garantisi yoktur" notu; mezun ilanında yoktur', () => {
  const detail = {
    ...studentPosting,
    description: 'Örnek açıklama',
    applyUrl: 'https://www.youthall.com/ilan/42',
    matchTags: [],
  };
  const { unmount } = renderWithToasts(<PostingDetail posting={detail} />);
  expect(screen.getByText('Paylaşan')).toBeVisible();
  expect(screen.getByText('Bir öğrenci paylaştı')).toBeVisible();
  expect(screen.getByText('Kaynak: youthall.com')).toBeVisible();
  expect(screen.getByText(/kabul garantisi yoktur/)).toBeVisible();
  expect(screen.getByRole('link', { name: /Başvur/ })).toHaveAttribute(
    'href',
    'https://www.youthall.com/ilan/42',
  );
  unmount();
  renderWithToasts(
    <PostingDetail posting={{ ...detail, authorKind: 'ALUMNI', sourceHost: null }} />,
  );
  expect(screen.queryByText('Paylaşan')).not.toBeInTheDocument();
  expect(screen.queryByText(/kabul garantisi/)).not.toBeInTheDocument();
});

it('ilanlar başlığı kabul garantisi ima etmez: "Staj ve iş ilanları", paylaşım daveti ve bölüm onayı; öğrenciye "İlan paylaş" görünür', () => {
  renderWithToasts(<PostingList canPost filters={{}} options={options} page={emptyPage} />);
  expect(screen.queryByText(/Bir sonraki adımın burada/)).not.toBeInTheDocument();
  expect(screen.getAllByText('Staj ve iş ilanları').length).toBeGreaterThan(0);
  const subtitle = screen.getByText(/İlan paylaşabilirsin/);
  expect(subtitle).toHaveTextContent(/her ilan bölüm onayından geçer/);
  expect(subtitle.textContent ?? '').not.toMatch(/garanti|kesin|mutlaka|işe al/i);
  // Telefon için kısa açıklama da aynı sözü verir: paylaşılan ve bölüm onaylı.
  const compact = screen.getByText('Kişisel ve dışarıdan ilanlar; hepsi bölüm onaylı.');
  expect(compact.textContent ?? '').not.toMatch(/garanti|kesin|mutlaka|işe al/i);
  expect(screen.getAllByRole('link', { name: 'İlan paylaş' }).length).toBeGreaterThan(0);
});

const fillBasics = (kindName?: string) => {
  if (kindName)
    fireEvent.change(screen.getByLabelText(/İlan türü/), { target: { value: kindName } });
  fireEvent.change(screen.getByLabelText(/Pozisyon adı/), {
    target: { value: 'Yazılım stajyeri' },
  });
};

it('ilan formu (kart 580): "Ne paylaşıyorsun?" seçilmeden devam edilmez, hata ilk adımda bu soruya bağlanır', () => {
  renderWithToasts(<PostingEditor context={context} save={vi.fn()} submit={vi.fn()} />);
  expect(screen.getByRole('group', { name: 'Ne paylaşıyorsun?' })).toBeVisible();
  fillBasics();
  fireEvent.change(screen.getByLabelText(/Kurum adı/), { target: { value: 'Örnek Kurum' } });
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  expect(screen.getByText('Ne paylaştığını seç.')).toBeVisible();
  expect(screen.queryByLabelText(/Açıklama/)).not.toBeInTheDocument();
  // Başvuru yolu seçimi artık yok: yol, seçilen bölümden türer.
  expect(screen.queryByLabelText(/Başvuru yolu/)).not.toBeInTheDocument();
});

it('dışarıdan ilan: proje türü sunulmaz, ilanın asıl sayfası istenir, kayıtta URL yöntemi gider', async () => {
  const save = vi.fn().mockResolvedValue({ ok: true, data: { id: 'draft-external' } });
  renderWithToasts(<PostingEditor context={context} save={save} submit={vi.fn()} />);
  fireEvent.click(screen.getByRole('radio', { name: /Başka bir sitede gördüğüm ilan/ }));
  expect(screen.queryByRole('option', { name: 'Proje / ekip arkadaşı' })).not.toBeInTheDocument();
  fillBasics();
  fireEvent.change(screen.getByLabelText(/Kurum adı/), { target: { value: 'Örnek Kurum' } });
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  expect(screen.getByText(/başvuru o sayfada yapılır/)).toBeVisible();
  expect(screen.queryByLabelText(/HTTPS başvuru bağlantısı/)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/İlanın asıl sayfası/), {
    target: { value: 'https://youthall.com/ilan/1' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({
          kind: 'INTERNSHIP',
          applyMethod: 'URL',
          applyUrl: 'https://youthall.com/ilan/1',
        }),
      }),
    ),
  );
});

it('kişisel ilan: proje / ekip arkadaşı seçilir, girişim/ekip adı isteğe bağlıdır, kayıtta iletişim talebi gider ve bağlantı istenmez', async () => {
  const save = vi.fn().mockResolvedValue({ ok: true, data: { id: 'draft-personal' } });
  renderWithToasts(<PostingEditor context={context} save={save} submit={vi.fn()} />);
  fireEvent.click(screen.getByRole('radio', { name: /Kendi ilanım/ }));
  fillBasics('PROJECT');
  expect(screen.getByLabelText(/Girişim \/ ekip adı/)).toBeVisible();
  expect(screen.queryByLabelText(/^Kurum adı/)).not.toBeInTheDocument();
  // Ekip adı boş: ikinci adıma geçilir (isteğe bağlı).
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  expect(screen.getByText(/Başvurular sana iletişim talebiyle gelir/)).toBeVisible();
  expect(screen.queryByLabelText(/asıl sayfası|HTTPS başvuru/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({
          kind: 'PROJECT',
          organizationName: null,
          applyMethod: 'CONTACT_REQUEST',
          applyUrl: null,
        }),
      }),
    ),
  );
});

it('proje türü seçiliyken dışarıdan ilana geçilirse tür staja döner (proje yalnız kişisel ilanda olur)', () => {
  renderWithToasts(<PostingEditor context={context} save={vi.fn()} submit={vi.fn()} />);
  fireEvent.click(screen.getByRole('radio', { name: /Kendi ilanım/ }));
  fillBasics('PROJECT');
  expect(screen.getByLabelText(/İlan türü/)).toHaveValue('PROJECT');
  fireEvent.click(screen.getByRole('radio', { name: /Başka bir sitede gördüğüm ilan/ }));
  expect(screen.getByLabelText(/İlan türü/)).toHaveValue('INTERNSHIP');
});

it('kurum adı proje dışındaki türlerde zorunludur', () => {
  renderWithToasts(<PostingEditor context={context} save={vi.fn()} submit={vi.fn()} />);
  fireEvent.click(screen.getByRole('radio', { name: /Kendi ilanım/ }));
  fillBasics();
  fireEvent.click(screen.getByRole('button', { name: 'Devam et' }));
  expect(screen.getByText('İşaretli alanları kontrol et.')).toBeVisible();
  expect(screen.queryByLabelText(/Açıklama/)).not.toBeInTheDocument();
});

it('seçili her süzgeç bir etikettir: kaldırma bağlantısı yalnız kendi parametresini siler, sekme korunur', () => {
  const sectorId = '018f0000-0000-7000-8000-000000000001';
  renderWithToasts(
    <PostingList
      canPost={false}
      filters={{
        q: 'staj',
        kind: 'INTERNSHIP',
        remote: true,
        location: 'İstanbul',
        sectorId,
        organizationName: 'Örnek Kurum',
        withinDays: 14,
        section: 'EXTERNAL',
        page: 2,
      }}
      options={options}
      sectors={[{ id: sectorId, name: 'Havacılık' }]}
      page={{
        items: [posting],
        total: 25,
        page: 2,
        pageSize: 20,
        ...sections,
        section: 'EXTERNAL',
      }}
    />,
  );
  const chips = screen.getByRole('group', { name: 'Etkin filtreler' });
  const params = (name: string) => {
    const link = within(chips).getByRole('link', { name: `${name} filtresini kaldır` });
    const url = new URL(link.getAttribute('href')!, 'http://x');
    expect(url.pathname).toBe('/ilanlar');
    return Object.fromEntries(url.searchParams);
  };
  const all = {
    q: 'staj',
    kind: 'INTERNSHIP',
    remote: 'true',
    location: 'İstanbul',
    sectorId,
    organizationName: 'Örnek Kurum',
    withinDays: '14',
    tur: 'disaridan',
  };
  const without = (key: keyof typeof all) =>
    Object.fromEntries(Object.entries(all).filter(([name]) => name !== key));
  expect(params('Arama: staj')).toEqual(without('q'));
  expect(params('Staj')).toEqual(without('kind'));
  expect(params('Uzaktan')).toEqual(without('remote'));
  expect(params('Konum: İstanbul')).toEqual(without('location'));
  expect(params('Sektör: Havacılık')).toEqual(without('sectorId'));
  expect(params('Kurum: Örnek Kurum')).toEqual(without('organizationName'));
  expect(params('Kalan süre: Son 14 gün')).toEqual(without('withinDays'));
  // Temizle hepsini siler, sekme kalır.
  expect(within(chips).getByRole('link', { name: 'Filtreleri temizle' })).toHaveAttribute(
    'href',
    '/ilanlar?tur=disaridan',
  );
});

it('süzgeç yokken etiket satırı ve "Filtreleri temizle" çizilmez', () => {
  renderWithToasts(
    <PostingList
      canPost={false}
      filters={{ section: 'EXTERNAL' }}
      options={options}
      page={{ items: [posting], total: 1, page: 1, pageSize: 20, ...sections }}
    />,
  );
  expect(screen.queryByRole('group', { name: 'Etkin filtreler' })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Filtreleri temizle' })).not.toBeInTheDocument();
});
