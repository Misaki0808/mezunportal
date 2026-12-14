// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { renderUi } from '@/test/render';
const mocks = vi.hoisted(() => ({
  profile: vi.fn(),
  entry: vi.fn(),
  count: vi.fn().mockResolvedValue(3),
  messageTarget: vi.fn(),
}));
vi.mock('@/server/db', () => ({ getDb: () => ({ referralClaim: { count: mocks.count } }) }));
vi.mock('next-intl/server', () => ({
  getTranslations: async () => (key: string, value: { count: number }) => `${key}: ${value.count}`,
}));
vi.mock('@/server/actions/messaging', () => ({ getMessageTarget: mocks.messageTarget }));
vi.mock('@/server/actions/profile-content', () => ({ getProfile: mocks.profile }));
vi.mock('@/server/actions/mentor-directory', () => ({ getMentorEntryPoints: mocks.entry }));
vi.mock('@/server/actions/cv-review-request', () => ({
  getCvReviewAvailability: async () => ({ ok: false, errorCode: 'AUTH_UNAUTHENTICATED' }),
}));
vi.mock('@/components/profile/profile-view', () => ({
  // Başlık yuvalarını (rozet + eylemler) çizer: gerçek bileşendeki gibi eylemler PROFİLİN İÇİNDEDİR, sayfa sonunda değil.
  ProfileView: ({ badges, actions }: { badges?: ReactNode; actions?: ReactNode }) => (
    <article>
      Mezun
      {badges}
      {actions}
    </article>
  ),
}));
import Page from './page';
beforeEach(() => {
  vi.clearAllMocks();
  mocks.count.mockResolvedValue(3);
  mocks.messageTarget.mockResolvedValue({ ok: true, data: { mode: 'UNAVAILABLE' } });
  mocks.profile.mockResolvedValue({ ok: true, data: {} });
  mocks.entry.mockResolvedValue({
    ok: true,
    data: {
      contact: { available: true, reason: null },
      appointment: { available: false, reason: 'CAPACITY_FULL' },
      cvReview: { available: false, reason: 'CV_REVIEW_DISABLED' },
    },
  });
});
it('inceleyici: görünür mentor profilinde iletişim ve kapalı girişlerin nedenleri görünür', async () => {
  renderUi(await Page({ params: Promise.resolve({ userId: 'mentor' }) }));
  expect(mocks.entry).toHaveBeenCalledWith({ userId: 'mentor' });
  expect(screen.getByRole('link', { name: 'İletişim iste' })).toHaveAttribute(
    'href',
    '/iletisim-iste/mentor?donus=%2Fuye%2Fmentor',
  );
  expect(screen.getByText('Mentorun bu ayki kapasitesi dolu.')).toBeVisible();
  expect(screen.getByText('Bu mentor CV incelemesi yapmıyor.')).toBeVisible();
});
it('eylemler profil başlığının içinde gelir (sayfa sonunda değil); randevu açıkken birincil eylem "Randevu iste"dir', async () => {
  mocks.entry.mockResolvedValue({
    ok: true,
    data: {
      contact: { available: true, reason: null },
      appointment: { available: true, reason: null },
      cvReview: { available: false, reason: 'CV_REVIEW_DISABLED' },
    },
  });
  renderUi(await Page({ params: Promise.resolve({ userId: 'mentor' }) }));
  const profile = screen.getByRole('article');
  const region = within(profile).getByRole('region', { name: 'Mentorla görüş' });
  const appointment = within(region).getByRole('link', { name: 'Randevu iste' });
  const contact = within(region).getByRole('link', { name: 'İletişim iste' });
  expect(appointment).toHaveAttribute('href', '/randevu-al/mentor');
  // Birincil: dolu zemin; ikincil: çerçeveli (iletişim isteği ikinci sıraya iner).
  expect(appointment.className).toContain('bg-primary');
  expect(contact.className).not.toContain('bg-primary');
  expect(
    appointment.compareDocumentPosition(contact) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});
it('randevu kapalıysa iletişim isteği tek birincil eylem olur ve nedeni yazılır', async () => {
  renderUi(await Page({ params: Promise.resolve({ userId: 'mentor' }) }));
  const contact = screen.getByRole('link', { name: 'İletişim iste' });
  expect(contact.className).toContain('bg-primary');
  expect(screen.queryByRole('link', { name: 'Randevu iste' })).toBeNull();
  expect(screen.getByText('Mentorun bu ayki kapasitesi dolu.')).toBeVisible();
});
it('referans sayısı rozet satırında, sıfırsa hiç görünmez', async () => {
  renderUi(await Page({ params: Promise.resolve({ userId: 'mentor' }) }));
  expect(screen.getByText('profileCount: 3')).toBeVisible();
  mocks.count.mockResolvedValue(0);
  renderUi(await Page({ params: Promise.resolve({ userId: 'mentor2' }) }));
  expect(screen.queryByText('profileCount: 0')).toBeNull();
});
it('inceleyici: profil görünür değilse giriş sorgusu varlık ayrımı yapmaz', async () => {
  mocks.profile.mockResolvedValue({ ok: false, errorCode: 'RESOURCE_NOT_FOUND' });
  renderUi(await Page({ params: Promise.resolve({ userId: 'hidden' }) }));
  expect(mocks.entry).not.toHaveBeenCalled();
  expect(screen.queryByText('Mentorla görüş')).not.toBeInTheDocument();
});

it.each([
  [{ available: true, reason: null, pausedUntil: null }, 'Müsait'],
  [
    { available: false, reason: 'PAUSED', pausedUntil: new Date('2033-01-05T09:00:00Z') },
    'Ara verdi · 5 Ocak 2033 tarihine kadar',
  ],
])('profil başlığında dizinle aynı müsaitlik rozeti görünür: %s', async (availability, label) => {
  mocks.entry.mockResolvedValue({
    ok: true,
    data: {
      contact: { available: true, reason: null },
      appointment: { available: availability.available, reason: availability.reason },
      cvReview: { available: false, reason: 'CV_REVIEW_DISABLED' },
      availability,
      ...(availability.available ? { nextSlotAt: new Date('2030-06-18T11:00:00Z') } : {}),
    },
  });
  renderUi(await Page({ params: Promise.resolve({ userId: 'mentor' }) }));
  expect(within(screen.getByRole('article')).getByText(label)).toBeVisible();
  expect(screen.getByText('profileCount: 3')).toBeVisible();
});

it('mentor olmayan veya kapalı hedefte müsaitlik rozeti uydurulmaz', async () => {
  mocks.count.mockResolvedValue(0);
  renderUi(await Page({ params: Promise.resolve({ userId: 'plain' }) }));
  expect(screen.queryByText('Müsait')).not.toBeInTheDocument();
  expect(screen.queryByText(/^Ara verdi/)).not.toBeInTheDocument();
});

it('açık saati olmayan mentorda "Randevu iste" yoktur; yazılabiliyorsa birincil eylem "Mesaj gönder"dir', async () => {
  mocks.messageTarget.mockResolvedValue({ ok: true, data: { mode: 'REQUEST' } });
  mocks.profile.mockResolvedValue({ ok: true, data: { displayName: 'Mert' } });
  mocks.entry.mockResolvedValue({
    ok: true,
    data: {
      contact: { available: true, reason: null },
      appointment: { available: false, reason: 'NO_OPEN_SLOT' },
      cvReview: { available: false, reason: 'CV_REVIEW_DISABLED' },
    },
  });
  renderUi(await Page({ params: Promise.resolve({ userId: 'mentor' }) }));
  expect(screen.queryByRole('link', { name: 'Randevu iste' })).toBeNull();
  expect(screen.getByText('Şu an açık saati yok.')).toBeVisible();
  expect(screen.getByRole('link', { name: /Mert/ }).className).toContain('bg-primary');
  expect(screen.getByRole('link', { name: 'İletişim iste' }).className).not.toContain('bg-primary');
});

it('randevu açıkken en yakın saat düğmenin üstünde yazar', async () => {
  mocks.entry.mockResolvedValue({
    ok: true,
    data: {
      contact: { available: true, reason: null },
      appointment: { available: true, reason: null },
      cvReview: { available: false, reason: 'CV_REVIEW_DISABLED' },
      nextSlotAt: new Date('2030-06-18T11:00:00Z'),
    },
  });
  renderUi(await Page({ params: Promise.resolve({ userId: 'mentor' }) }));
  const line = screen.getByText('En yakın: 18 Haz Sal 14:00');
  const button = screen.getByRole('link', { name: 'Randevu iste' });
  expect(line.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('açık saati olmayan mentorun profilinde "Müsait" rozeti çizilmez', async () => {
  mocks.entry.mockResolvedValue({
    ok: true,
    data: {
      contact: { available: true, reason: null },
      appointment: { available: false, reason: 'NO_OPEN_SLOT' },
      cvReview: { available: false, reason: 'CV_REVIEW_DISABLED' },
      availability: { available: true, reason: null, pausedUntil: null },
    },
  });
  renderUi(await Page({ params: Promise.resolve({ userId: 'mentor' }) }));
  expect(screen.queryByText('Müsait')).not.toBeInTheDocument();
  expect(screen.getByText('Şu an açık saati yok.')).toBeVisible();
});

it.each([
  ['boş saati kalan', { available: true, reason: null }],
  ['boş saati kalmayan', { available: false, reason: 'NO_OPEN_SLOT' }],
])(
  'bekleyen talepte profil talebe götürür; mesaj ve iletişim ikincildir (%s)',
  async (_, appointment) => {
    mocks.messageTarget.mockResolvedValue({ ok: true, data: { mode: 'REQUEST' } });
    mocks.profile.mockResolvedValue({ ok: true, data: { displayName: 'Mert' } });
    mocks.entry.mockResolvedValue({
      ok: true,
      data: {
        contact: { available: true, reason: null },
        appointment,
        cvReview: { available: false, reason: 'CV_REVIEW_DISABLED' },
        openRequestId: 'r1',
      },
    });
    renderUi(await Page({ params: Promise.resolve({ userId: 'mentor' }) }));
    const pending = screen.getByRole('link', { name: 'İsteğin yanıt bekliyor' });
    expect(pending).toHaveAttribute('href', '/randevular/r1');
    expect(pending.className).toContain('bg-primary');
    expect(screen.queryByRole('link', { name: 'Randevu iste' })).toBeNull();
    expect(screen.getByRole('link', { name: /Mert/ }).className).not.toContain('bg-primary');
    expect(screen.getByRole('link', { name: 'İletişim iste' }).className).not.toContain(
      'bg-primary',
    );
  },
);
