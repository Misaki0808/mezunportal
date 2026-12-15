import Link from 'next/link';
// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '@/test/render';
import type { AppointmentView } from '@/contracts/appointment';
import type { HomeDashboardProps } from './dashboard';
import { HomeDashboard } from './dashboard';
import { HomeStoryBand, type HomePanels } from './widgets';

const refresh = vi.fn();
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh }),
}));

const now = new Date('2026-11-16T18:00:00Z');
const base: HomeDashboardProps['summary'] = {
  firstName: 'Mert',
  role: 'STUDENT',
  pending: {
    contactRequests: 0,
    cvReviewsToAnswer: 0,
    cvReviewsToRate: 0,
    feedbackForms: 0,
    appointmentRequests: 0,
  },
  adminPending: null,
};
const panels = (): HomePanels => ({
  completion: { percent: 60, missing: ['GOALS', 'VISIBILITY'] },
  appointments: { ok: true, data: { items: [], nextCursor: null } },
  mentors: { ok: true, data: { items: [] } },
  mine: { ok: true, data: { items: [], nextCursor: null } },
  jobs: { ok: true, data: [] },
  settings: {
    ok: true,
    data: {
      eligible: false,
      studentMentor: false,
      openAppointments: 0,
      settings: null,
      rules: [],
    },
  },
});
const show = (props: Partial<HomeDashboardProps> = {}) =>
  renderUi(<HomeDashboard summary={base} panels={panels()} now={now} {...props} />);
const actions = () => within(screen.getByRole('navigation', { name: 'Ana sayfa eylemleri' }));
const appointment = (over: Partial<AppointmentView> = {}): AppointmentView => ({
  id: 'appt1',
  status: 'CONFIRMED',
  role: 'MENTEE',
  counterpart: { userId: 'mentor1', displayName: 'Bir Mentor' },
  startsAt: new Date('2026-11-17T07:00:00Z'),
  endsAt: new Date('2026-11-17T07:20:00Z'),
  mode: 'ONLINE',
  note: null,
  location: null,
  meetUrl: null,
  linkNeeded: true,
  expiresAt: null,
  decidedAt: now,
  cancelledBy: null,
  cancelReason: null,
  createdAt: now,
  actions: {
    canConfirm: false,
    confirmBlockedReason: null,
    canDecline: false,
    canCancel: true,
    canSetLink: false,
    canDownloadIcs: true,
  },
  ...over,
});
const mentorSummary = { ...base, role: 'MENTOR' as const };
const suggestion = (userId: string, displayName: string) => ({
  userId,
  displayName,
  headline: null,
  mentorType: 'ALUMNI' as const,
  departmentName: 'YBS',
  graduationYear: null,
  position: null,
  sectorName: null,
  topics: [],
  skills: [],
  availability: { available: true, reason: null, pausedUntil: null },
  capacity: { monthly: 3, used: 1, remaining: 2 },
  sessionMinutes: 20,
  meetingModes: ['ONLINE' as const],
  nextSlotAt: new Date('2030-06-18T11:00:00Z'),
  cvReviewEnabled: false,
});
/** `suggestion()` satırında yazan saat. */
const SEEN = 'saat=2030-06-18T11%3A00%3A00.000Z';
const suggestions = (...items: ReturnType<typeof suggestion>[]) => ({
  ok: true as const,
  data: { items },
});
const mineOf = (...items: AppointmentView[]) => ({
  ok: true as const,
  data: { items, nextCursor: null },
});
const mentorCard = () => within(screen.getByRole('region', { name: 'Bir mentorla konuş' }));

describe('A görünümü kişisel pano', () => {
  it('İstanbul saatinde karşılar, gerçek yüzdeyi ve eksik adımları gösterir; başvuru sayısı uydurmaz', () => {
    show();
    expect(screen.getByRole('heading', { level: 1, name: 'İyi akşamlar, Mert' })).toBeVisible();
    expect(screen.getByRole('progressbar', { name: 'Profil hazırlığı' })).toHaveAttribute(
      'aria-valuenow',
      '60',
    );
    expect(screen.getByRole('region', { name: 'Profilin' })).toHaveTextContent('Hedeflerin');
    expect(screen.getByRole('region', { name: 'Profilin' })).toHaveTextContent(
      'Gizlilik tercihlerin',
    );
    expect(
      within(screen.getByRole('region', { name: 'Profilin' })).getByRole('link', {
        name: 'CV’den profilini doldur',
      }),
    ).toHaveAttribute('href', '/profil/cv');
    expect(screen.queryByText(/Başvurular/)).toBeNull();
  });
  it('profil tamamlanınca CV eylemi kalkar; öğrencide başlık düğmesi yoktur, mentor kartı dizine götürür', () => {
    show({ panels: { ...panels(), completion: { percent: 100, missing: [] } } });
    expect(screen.queryByRole('link', { name: 'CV’den profilini doldur' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Ana sayfa eylemleri' })).toBeNull();
    expect(mentorCard().getByRole('link', { name: 'Mentor bul' })).toHaveAttribute(
      'href',
      '/mentorlar',
    );
    expect(screen.getByText('Başlangıç tercihlerin tamam.')).toBeVisible();
  });
  it('boş pilotta görüşme/ilan/mentor önerisi durumları ve rol kısayolları korunur', () => {
    show();
    expect(screen.getByText('İlan önerilerini burada göreceksin')).toBeVisible();
    expect(mentorCard().getByText('Şu an randevuya açık bir mentor yok.')).toBeVisible();
    expect(mentorCard().getByRole('link', { name: 'Mentor bul' })).toHaveAttribute(
      'href',
      '/mentorlar',
    );
    expect(mentorCard().getAllByRole('link')).toHaveLength(1);
    // Öğrencide sayaç kutuları ve ayrı randevu paneli yoktur (kart 618).
    expect(screen.queryByLabelText('Günün özeti')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Yaklaşan randevu' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Bekleyen işlerin' })).toBeNull();
    const shortcuts = within(screen.getByRole('region', { name: 'Kısayollar' }));
    expect(shortcuts.getByRole('link', { name: /CV incelemesi/ })).toHaveAttribute(
      'href',
      '/hesap/cv-inceleme',
    );
    expect(screen.queryByRole('region', { name: 'Ayın mezunu' })).toBeNull();
  });
  it('öğrenci mentorun gelen isteği ilk mentor kartının altında ad, saat ve Yanıtla ile açılır', () => {
    const incoming = appointment({
      id: 'from-student',
      status: 'REQUESTED',
      role: 'MENTOR',
      counterpart: { userId: 'student1', displayName: 'Aylin Kaya' },
    });
    const fixture = panels();
    show({
      summary: { ...base, pending: { ...base.pending, appointmentRequests: 1, feedbackForms: 2 } },
      panels: {
        ...fixture,
        incoming: mineOf(incoming),
        settings: {
          ok: true,
          data: {
            eligible: true,
            studentMentor: true,
            openAppointments: 1,
            settings: null,
            rules: [],
          },
        },
      },
    });
    const first = screen.getByRole('region', { name: 'Bir mentorla konuş' });
    const inbox = screen.getByRole('region', { name: 'Yanıtını bekleyen 1 istek' });
    expect(first.nextElementSibling).toBe(inbox);
    expect(within(inbox).getByRole('link', { name: /Aylin Kaya.*10:00.*Yanıtla/ })).toHaveAttribute(
      'href',
      '/randevular/from-student',
    );
    expect(within(inbox).getByText('Yanıtla')).toHaveClass('border');
    expect(within(inbox).getByText('Yanıtla')).not.toHaveClass('bg-primary');
    const pending = within(screen.getByRole('region', { name: 'Bekleyen işlerin' }));
    expect(pending.queryByRole('link', { name: /randevu talebi/ })).toBeNull();
    expect(pending.getByRole('link', { name: /görüşme/ })).toBeVisible();
  });

  it('bekleyen istekler bütün mentorları tüketince başka mentor kalmadığını söyler', () => {
    show({
      panels: {
        ...panels(),
        mine: mineOf(appointment({ status: 'REQUESTED' })),
        mentors: suggestions(suggestion('mentor1', 'Bir Mentor')),
      },
    });
    const card = mentorCard();
    expect(card.getByText('Randevu isteyebileceğin başka mentor yok.')).toBeVisible();
    expect(card.queryByText('Şu an randevuya açık bir mentor yok.')).toBeNull();
  });

  it('tek talebin süresi geçmişse genel boş mentor metni kalır', () => {
    show({
      panels: {
        ...panels(),
        mine: mineOf(appointment({ status: 'REQUESTED', expiresAt: new Date(now.getTime() - 1) })),
      },
    });
    const card = mentorCard();
    expect(card.getByText('Şu an randevuya açık bir mentor yok.')).toBeVisible();
    expect(card.queryByText('Randevu isteyebileceğin başka mentor yok.')).toBeNull();
  });

  it('hata alınan kutu veri yokmuş gibi gösterilmez', () => {
    show({
      panels: {
        ...panels(),
        completion: null,
        jobs: { ok: false, errorCode: 'SERVER_UNEXPECTED' },
        mentors: { ok: false, errorCode: 'SERVER_UNEXPECTED' },
      },
    });
    expect(screen.queryByText('Şu an randevuya açık bir mentor yok.')).toBeNull();
    expect(screen.getAllByRole('alert')).toHaveLength(3);
    expect(screen.queryByRole('link', { name: 'CV’den profilini doldur' })).toBeNull();
  });
  it('sıfır olmayan bekleyen işler sayılarıyla kendi sayfalarına bağlanır', () => {
    show({
      summary: { ...base, pending: { ...base.pending, contactRequests: 2, feedbackForms: 1 } },
    });
    expect(screen.getByText('Seni bekleyen 3 iş var.')).toBeVisible();
    const pending = within(screen.getByRole('region', { name: 'Bekleyen işlerin' }));
    expect(pending.getByRole('link', { name: /2 iletişim talebi/ })).toHaveAttribute(
      'href',
      '/hesap/iletisim',
    );
    expect(pending.getByRole('link', { name: /1 görüşme formu/ })).toHaveAttribute(
      'href',
      '/hesap/gorusmeler',
    );
    expect(pending.getAllByRole('link')).toHaveLength(2);
  });
  it('geçmiş görüşmeyi atlar, ilk gelecekteki onaylı görüşmeyi ve izinli takvim indirmesini gösterir', () => {
    const next = appointment();
    show({
      summary: mentorSummary,
      panels: {
        ...panels(),
        appointments: {
          ok: true,
          data: {
            items: [
              appointment({
                id: 'past',
                counterpart: { userId: 'past-user', displayName: 'Geçmiş Kişi' },
                startsAt: new Date('2026-10-01T07:00Z'),
              }),
              next,
            ],
            nextCursor: null,
          },
        },
      },
    });
    const region = within(screen.getByRole('region', { name: 'Yaklaşan randevu' }));
    expect(region.getByRole('heading', { name: 'Bir Mentor ile randevu' })).toBeVisible();
    expect(region.getByRole('link', { name: 'Randevuyu aç' })).toHaveAttribute(
      'href',
      '/randevular/appt1',
    );
    expect(region.getByRole('link', { name: 'Takvime ekle' })).toHaveAttribute(
      'href',
      '/api/randevu/appt1/ics',
    );
    expect(screen.queryByText(/Geçmiş Kişi/)).toBeNull();
  });
  it('onaylı görüşmede takvim izni yoksa indirme bağlantısı oluşmaz', () => {
    const a = appointment();
    show({
      summary: mentorSummary,
      panels: {
        ...panels(),
        appointments: {
          ok: true,
          data: {
            items: [{ ...a, actions: { ...a.actions, canDownloadIcs: false } }],
            nextCursor: null,
          },
        },
      },
    });
    expect(screen.queryByRole('link', { name: 'Takvime ekle' })).toBeNull();
  });
  it('mentor gerçek kapasitesini ve gelen talepleri görür; öğrenciye özel ilan/mentor önerileri yoktur', () => {
    show({
      summary: {
        ...base,
        role: 'MENTOR',
        pending: { ...base.pending, appointmentRequests: 3, cvReviewsToAnswer: 1 },
      },
      panels: {
        ...panels(),
        settings: {
          ok: true,
          data: {
            eligible: true,
            studentMentor: false,
            openAppointments: 0,
            settings: {
              monthlyCapacity: 7,
              sessionMinutes: 20,
              meetingModes: ['ONLINE'],
              inPersonNote: null,
              isActive: true,
              pausedUntil: null,
            },
            rules: [],
          },
        },
      },
    });
    // Gelen kutusu kartı başlık düğmesinin yerini alır (kart 628).
    expect(screen.queryByRole('navigation', { name: 'Ana sayfa eylemleri' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Uygun saatin yok' })).toBeVisible();
    expect(screen.getByRole('region', { name: 'Bu ayki kapasiten' })).toHaveTextContent('7');
    expect(screen.queryByRole('region', { name: 'Sana uygun ilanlar' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Mentorlar' })).toBeNull();
    expect(
      within(screen.getByRole('region', { name: 'Kısayollar' })).getByRole('link', {
        name: /CV incelemeleri/,
      }),
    ).toHaveAttribute('href', '/hesap/cv-inceleme');
  });
  it('mentor olmayan yönetici yanlış mentor ayarına gönderilmez; yönetim sayısı korunur', () => {
    show({ summary: { ...base, role: 'MENTOR', adminPending: 4 } });
    expect(actions().getByRole('link', { name: 'İncelemelere git' })).toHaveAttribute(
      'href',
      '/yonetim',
    );
    expect(screen.getByText('4 iş inceleme bekliyor')).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Bu ayki kapasiten' })).toBeNull();
  });
  it('ilan ve mentor satırları yalnız sunucudaki önerileri, gerçek rotaları ve kamusal adları kullanır', () => {
    show({
      panels: {
        ...panels(),
        jobs: {
          ok: true,
          data: [{ id: 'job1', title: 'Bir Staj', organizationName: 'Örnek Kurum' }],
        },
        mentors: suggestions(suggestion('m1', 'Önerilen Mentor')),
      },
    });
    expect(screen.getByRole('link', { name: /Bir Staj/ })).toHaveAttribute('href', '/ilanlar/job1');
    expect(mentorCard().getByRole('link', { name: /^Önerilen Mentor/ })).toHaveAttribute(
      'href',
      '/uye/m1',
    );
    expect(
      mentorCard().getByRole('link', { name: 'Randevu iste: Önerilen Mentor' }),
    ).toHaveAttribute('href', `/randevu-al/m1?${SEEN}`);
  });
  it('hikâye başlıktan sonra gelir; telefonun okuma sırası mentor kartıyla başlar', () => {
    show({
      feature: <Link href="/hikayeler">Hikâye arşivi</Link>,
    });
    const elements = [
      screen.getByRole('heading', { level: 1 }),
      screen.getByRole('region', { name: 'Bir mentorla konuş' }),
      screen.getByRole('region', { name: 'Sana uygun ilanlar' }),
      screen.getByRole('region', { name: 'Profilin' }),
      screen.getByRole('link', { name: 'Hikâye arşivi' }),
      screen.getByRole('region', { name: 'Kısayollar' }),
    ];
    for (let i = 1; i < elements.length; i++)
      expect(
        elements[i - 1]!.compareDocumentPosition(elements[i]!) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
  });
  it('profil bilgisi kutu + kart + tek eylemdir: ayrı bant yok, kart bağlantısı başlangıç durumuna göre', () => {
    show({ panels: { ...panels(), continueOnboarding: true } });
    const profile = within(screen.getByRole('region', { name: 'Profilin' }));
    expect(profile.getByRole('link', { name: 'Başlangıca devam et' })).toHaveAttribute(
      'href',
      '/baslangic',
    );
    expect(screen.getAllByRole('link', { name: 'Başlangıca devam et' })).toHaveLength(1);
    expect(profile.queryByRole('link', { name: 'Profilini düzenle' })).toBeNull();
  });
  it("başlangıç bitince profil kartı Profilini düzenle der ve /profil'e gider", () => {
    show({ panels: { ...panels(), completion: { percent: 100, missing: [] } } });
    const profile = within(screen.getByRole('region', { name: 'Profilin' }));
    expect(profile.getByRole('link', { name: 'Profilini düzenle' })).toHaveAttribute(
      'href',
      '/profil',
    );
    expect(screen.queryByRole('link', { name: 'Başlangıca devam et' })).toBeNull();
  });
  it('sıradaki görüşmeyi yalnız özet kutusu söyler; başlık altında yinelenmez', () => {
    show({
      summary: mentorSummary,
      panels: {
        ...panels(),
        appointments: { ok: true, data: { items: [appointment()], nextCursor: null } },
      },
    });
    expect(screen.getByLabelText('Günün özeti')).toHaveTextContent('17 Kas');
    expect(screen.queryByText(/Sıradaki randevun/)).toBeNull();
  });
  it('alt sıra kalan karta göre dizilir: bekleyen iş yokken kısayollar tam genişlik, iş varken yanında', () => {
    const { unmount } = show({ summary: mentorSummary });
    const cell = () => screen.getByRole('region', { name: 'Kısayollar' }).parentElement!;
    expect(cell().className).toContain('lg:col-span-12');
    unmount();
    show({ summary: { ...mentorSummary, pending: { ...base.pending, contactRequests: 1 } } });
    expect(cell().className).toContain('lg:col-span-7');
    expect(
      screen.getByRole('region', { name: 'Bekleyen işlerin' }).parentElement!.className,
    ).toContain('lg:col-span-5');
  });
  it('mentorda kapasite kutusu varken kısayollar 7, kapasite 5 sütun; kapasite öğrenciye çizilmez', () => {
    show({
      summary: { ...base, role: 'MENTOR' },
      panels: { ...panels(), settings: { ok: false, errorCode: 'SERVER_UNEXPECTED' } },
    });
    expect(screen.getByRole('region', { name: 'Kısayollar' }).parentElement!.className).toContain(
      'lg:col-span-7',
    );
    expect(
      screen.getByRole('region', { name: 'Bu ayki kapasiten' }).parentElement!.className,
    ).toContain('lg:col-span-5');
  });
  it('ad boşsa selamda virgül/boş ad bırakmaz', () => {
    show({ summary: { ...base, firstName: '' } });
    expect(screen.getByRole('heading', { level: 1, name: 'İyi akşamlar' })).toBeVisible();
  });
  it('hikâye bandı görünür rızalı veriyi metin olarak çizer, ayrıntı kimliğini kaçırır', () => {
    renderUi(
      <HomeStoryBand
        story={{
          id: 'x/y',
          name: 'Mezun',
          department: 'YBS',
          month: '2026-11',
          body: '<img src=x onerror=alert(1)> Bir hikâye.',
        }}
      />,
    );
    expect(screen.getByRole('link', { name: 'Hikâyeyi oku' })).toHaveAttribute(
      'href',
      '/hikayeler/x%2Fy',
    );
    expect(screen.getByText('<img src=x onerror=alert(1)> Bir hikâye.')).toBeVisible();
    expect(document.querySelector('img')).toBeNull();
  });
  it('hikâye bandı "Ayın mezunu" bölgesi ve başlığıdır (e2e ve yönetim ekranıyla aynı ad)', () => {
    renderUi(
      <HomeStoryBand
        story={{ id: 's1', name: 'Mezun', department: 'YBS', month: '2026-11', body: 'Hikâye.' }}
      />,
    );
    const region = screen.getByRole('region', { name: 'Ayın mezunu' });
    expect(within(region).getByRole('heading', { level: 2, name: 'Ayın mezunu' })).toBeVisible();
  });
  it('sıradaki görüşme geçmişi atlar, ilk yaklaşan olandır; yüzde işareti ve kapasite kutusu rolüne göre', () => {
    const past = appointment({
      id: 'past',
      counterpart: { userId: 'm0', displayName: 'Geçmiş Mentor' },
      startsAt: new Date('2026-11-15T07:00:00Z'),
      endsAt: new Date('2026-11-15T07:20:00Z'),
    });
    const first = appointment({
      id: 'first',
      counterpart: { userId: 'm1', displayName: 'Birinci Mentor' },
    });
    const second = appointment({
      id: 'second',
      counterpart: { userId: 'm2', displayName: 'İkinci Mentor' },
      startsAt: new Date('2026-11-18T07:00:00Z'),
      endsAt: new Date('2026-11-18T07:20:00Z'),
    });
    show({
      summary: mentorSummary,
      panels: {
        ...panels(),
        appointments: { ok: true, data: { items: [past, first, second], nextCursor: null } },
      },
    });
    const stats = within(screen.getByLabelText('Günün özeti'));
    expect(stats.getByText('17 Kas')).toBeVisible();
    expect(stats.queryByText('15 Kas')).toBeNull();
    expect(stats.queryByText('18 Kas')).toBeNull();
    const upcoming = within(screen.getByRole('region', { name: 'Yaklaşan randevu' }));
    expect(
      upcoming.getByRole('heading', { level: 3, name: 'Birinci Mentor ile randevu' }),
    ).toBeVisible();
    expect(upcoming.queryByText(/Geçmiş Mentor/)).toBeNull();
    expect(upcoming.getByText(/Sonra:.*İkinci Mentor/)).toBeVisible();
    expect(stats.getByText('%60')).toBeVisible();
    // Mentor olmaya uygun olmayan hesapta kapasite kutusu yoktur.
    expect(screen.queryByRole('region', { name: 'Bu ayki kapasiten' })).toBeNull();
  });
});

describe('öğrenci: "Bir mentorla konuş" kartı (kart 618)', () => {
  const meetingAt = (id: string, start: string, end: string, over: Partial<AppointmentView> = {}) =>
    appointment({
      id,
      counterpart: { userId: `user-${id}`, displayName: `Mentor ${id}` },
      startsAt: new Date(start),
      endsAt: new Date(end),
      ...over,
    });

  it('en çok üç mentor, her biri tek dokunuşla randevu formuna; yalnız ilki birincil düğmedir', () => {
    show({
      panels: {
        ...panels(),
        mentors: suggestions(
          ...['Bir', 'İki', 'Üç', 'Dört'].map((name, i) => suggestion(`m${i}`, name)),
        ),
      },
    });
    const links = mentorCard().getAllByRole('link', { name: /^Randevu iste: / });
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      `/randevu-al/m0?${SEEN}`,
      `/randevu-al/m1?${SEEN}`,
      `/randevu-al/m2?${SEEN}`,
    ]);
    // Düğmenin formda seçili açacağı saat satırda da yazar.
    expect(mentorCard().getAllByText('En yakın: 18 Haz Sal 14:00')).toHaveLength(3);
    expect(links[0]!.className).toContain('bg-primary ');
    expect(links[1]!.className).not.toContain('bg-primary ');
  });

  it('yaklaşan görüşme varsa zamanı ve katılma bağlantısıyla önce o gösterilir, öneri listesi çizilmez', () => {
    show({
      panels: {
        ...panels(),
        mentors: suggestions(suggestion('m1', 'Önerilen Mentor')),
        mine: mineOf(
          meetingAt('sonra', '2026-11-19T07:00:00Z', '2026-11-19T07:20:00Z'),
          meetingAt('once', '2026-11-17T07:00:00Z', '2026-11-17T07:20:00Z', {
            meetUrl: 'https://meet.example.test/abc',
          }),
        ),
      },
    });
    const card = mentorCard();
    expect(card.getByRole('heading', { level: 3, name: 'Mentor once ile randevu' })).toBeVisible();
    expect(card.getByRole('link', { name: 'Görüşmeye katıl' })).toHaveAttribute(
      'href',
      'https://meet.example.test/abc',
    );
    expect(card.getByRole('link', { name: 'Randevuyu aç' })).toHaveAttribute(
      'href',
      '/randevular/once',
    );
    expect(card.queryByRole('link', { name: /^Randevu iste/ })).toBeNull();
    expect(card.getByRole('link', { name: 'Tüm mentorlar' })).toBeVisible();
  });

  it('süren görüşme hâlâ görünür, biten görünmez; yüz yüze görüşmede katılma düğmesi yoktur', () => {
    const { unmount } = show({
      panels: {
        ...panels(),
        mine: mineOf(
          meetingAt('suren', '2026-11-16T17:50:00Z', '2026-11-16T18:10:00Z', {
            mode: 'IN_PERSON',
            meetUrl: 'https://meet.example.test/eski',
          }),
        ),
      },
    });
    expect(mentorCard().getByRole('link', { name: 'Randevuyu aç' })).toBeVisible();
    expect(mentorCard().queryByRole('link', { name: 'Görüşmeye katıl' })).toBeNull();
    unmount();
    show({
      panels: {
        ...panels(),
        mine: mineOf(meetingAt('biten', '2026-11-16T17:00:00Z', '2026-11-16T17:20:00Z')),
      },
    });
    expect(mentorCard().queryByRole('link', { name: 'Randevuyu aç' })).toBeNull();
  });

  it('yanıt bekleyen talep ayrı satırda görünür ve o mentor yeniden önerilmez', () => {
    show({
      panels: {
        ...panels(),
        mentors: suggestions(suggestion('user-bekleyen', 'Bekleyen'), suggestion('m2', 'Diğer')),
        mine: mineOf(
          meetingAt('bekleyen', '2026-11-20T07:00:00Z', '2026-11-20T07:20:00Z', {
            status: 'REQUESTED',
          }),
        ),
      },
    });
    expect(
      mentorCard().getByRole('link', { name: /Mentor bekleyen ile talebin yanıt bekliyor/ }),
    ).toHaveAttribute('href', '/randevular/bekleyen');
    expect(
      mentorCard()
        .getAllByRole('link', { name: /^Randevu iste: / })
        .map((link) => link.getAttribute('href')),
    ).toEqual([`/randevu-al/m2?${SEEN}`]);
  });

  it('mentor olan öğrencinin verdiği görüşmeler ayrı panelde kalır', () => {
    const settings = panels().settings!;
    if (!settings.ok) throw new Error('beklenmeyen');
    show({
      panels: {
        ...panels(),
        settings: { ok: true, data: { ...settings.data, eligible: true, studentMentor: true } },
        appointments: mineOf(appointment({ role: 'MENTOR' })),
      },
    });
    expect(screen.getByRole('region', { name: 'Yaklaşan randevu' })).toHaveTextContent(
      'Bir Mentor ile randevu',
    );
  });
});

describe('mezun/akademisyen: gelen kutusu kartı (kart 628)', () => {
  type Settings = Extract<NonNullable<HomePanels['settings']>, { ok: true }>['data'];
  const profile: NonNullable<Settings['settings']> = {
    monthlyCapacity: 4,
    sessionMinutes: 30,
    meetingModes: ['ONLINE'],
    inPersonNote: null,
    isActive: true,
    pausedUntil: null,
  };
  const hours = [{ weekday: 1, startMinute: 600, endMinute: 660, mode: null }];
  const request = (id: string, name: string, over: Partial<AppointmentView> = {}) =>
    appointment({
      id,
      role: 'MENTOR',
      status: 'REQUESTED',
      counterpart: { userId: `u-${id}`, displayName: name },
      expiresAt: new Date('2026-11-17T06:00:00Z'),
      ...over,
    });
  const mentorShow = (
    items: AppointmentView[] = [],
    settings: Partial<Settings> = {},
    pending: Partial<HomeDashboardProps['summary']['pending']> = {},
  ) =>
    show({
      summary: { ...mentorSummary, pending: { ...base.pending, ...pending } },
      panels: {
        ...panels(),
        appointments: { ok: true, data: { items, nextCursor: null } },
        settings: {
          ok: true,
          data: {
            eligible: true,
            studentMentor: false,
            openAppointments: 0,
            settings: profile,
            rules: hours,
            ...settings,
          },
        },
      },
    });
  const card = (name: string | RegExp) => within(screen.getByRole('region', { name }));

  it('bekleyen istekler sunucu sırasıyla; her biri tek dokunuşla ayrıntıya, yalnız ilki birincil', () => {
    mentorShow(
      [
        request('a', 'Ada', { note: 'Staj sorum var' }),
        request('b', 'Bora'),
        request('c', 'Can'),
        request('d', 'Duru'),
      ],
      {},
      { appointmentRequests: 4 },
    );
    const inbox = card('Yanıtını bekleyen 4 istek');
    const rows = inbox.getAllByRole('link', { name: /Yanıtla/ });
    expect(rows.map((row) => row.getAttribute('href'))).toEqual([
      '/randevular/a',
      '/randevular/b',
      '/randevular/c',
    ]);
    expect(rows[0]).toHaveTextContent('Ada');
    expect(rows[0]).toHaveTextContent('17 Kasım Salı · 10:00');
    expect(rows[0]).toHaveTextContent('Staj sorum var');
    expect(inbox.getAllByText('Yanıtla').map((el) => el.className.includes('bg-primary '))).toEqual(
      [true, false, false],
    );
    expect(inbox.getByRole('link', { name: 'Randevularını gör' })).toHaveAttribute(
      'href',
      '/randevular',
    );
  });

  it('süresi dolmuş istek bekleyen sayılmaz', () => {
    mentorShow([
      request('old', 'Eski', { expiresAt: new Date('2026-11-16T17:00:00Z') }),
      request('new', 'Yeni'),
    ]);
    const inbox = card('Yanıtını bekleyen 1 istek');
    expect(inbox.getAllByRole('link', { name: /Yanıtla/ })).toHaveLength(1);
    expect(inbox.queryByText('Eski')).toBeNull();
  });

  it('bekleyen istek yoksa sıradaki randevu: katılma bağlantısı ve ayrıntı', () => {
    mentorShow(
      [
        appointment({
          id: 'next',
          role: 'MENTOR',
          meetUrl: 'https://meet.example.test/x',
          counterpart: { userId: 's', displayName: 'Deniz' },
        }),
      ],
      { rules: [] },
    );
    const inbox = card('Sıradaki randevun');
    expect(inbox.getByRole('link', { name: 'Görüşmeye katıl' })).toHaveAttribute(
      'href',
      'https://meet.example.test/x',
    );
    expect(inbox.getByRole('link', { name: 'Randevuyu aç' })).toHaveAttribute(
      'href',
      '/randevular/next',
    );
    expect(inbox.queryByText(/randevu isteyemiyor/)).toBeNull();
  });

  it.each([
    ['saati yok', { rules: [] }],
    ['ayar satırı yok', { settings: null }],
  ])('mentorluk açık ama %s: uyarı ve tek dokunuşla saatler', (_name, over) => {
    mentorShow([], over);
    const inbox = card('Uygun saatin yok');
    expect(
      inbox.getByText('Öğrenciler sana randevu isteyemiyor. Uygun saatlerini aç.'),
    ).toBeVisible();
    expect(inbox.getByRole('link', { name: 'Uygun saatlerini aç' })).toHaveAttribute(
      'href',
      '/mentor/ayarlar#haftalik',
    );
  });

  it.each([
    ['saati var', {}],
    ['mentorluk kapalı', { settings: { ...profile, isActive: false }, rules: [] }],
    ['ara vermiş', { settings: { ...profile, pausedUntil: new Date('2026-12-01') }, rules: [] }],
  ])('%s: uyarı yok, sakin durum', (_name, over) => {
    mentorShow([], over);
    const inbox = card('Randevu istekleri');
    expect(inbox.getByText('Şu an yanıt bekleyen istek yok.')).toBeVisible();
    expect(inbox.getByRole('link', { name: 'Mentor ayarlarını aç' })).toHaveAttribute(
      'href',
      '/mentor/ayarlar',
    );
  });

  it('kartın yinelediği bloklar çizilmez; diğer bekleyen işler kalır', () => {
    mentorShow([request('a', 'Ada')], {}, { appointmentRequests: 1, cvReviewsToAnswer: 2 });
    expect(screen.queryByLabelText('Günün özeti')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Yaklaşan randevu' })).toBeNull();
    const other = card('Bekleyen işlerin').getAllByRole('link');
    expect(other.map((link) => link.getAttribute('href'))).toEqual(['/hesap/cv-inceleme']);
    expect(screen.getByRole('region', { name: 'Profilin' })).toBeVisible();
    expect(screen.getByRole('region', { name: 'Bu ayki kapasiten' })).toBeVisible();
  });

  it('randevu listesi alınamazsa kart bunu söyler; "istek yok" denmez', () => {
    show({
      summary: mentorSummary,
      panels: {
        ...panels(),
        appointments: null,
        settings: {
          ok: true,
          data: {
            eligible: true,
            studentMentor: false,
            openAppointments: 0,
            settings: profile,
            rules: hours,
          },
        },
      },
    });
    const inbox = card('Randevu istekleri');
    expect(inbox.getByRole('alert')).toBeVisible();
    expect(inbox.queryByText('Şu an yanıt bekleyen istek yok.')).toBeNull();
  });
});

describe('öğrenci kartı: okunamayan veri boş sonuç değildir', () => {
  it.each([
    [
      'randevular kodlu hata verdi',
      { mine: { ok: false as const, errorCode: 'AUTH_FORBIDDEN' as const } },
    ],
    ['randevu okuması düştü', { mine: null }],
  ])('%s: hata ve "Tekrar dene"; randevu bilinmeden öneri gösterilmez', async (_name, over) => {
    refresh.mockClear();
    const { user } = show({
      panels: {
        ...panels(),
        mentors: suggestions(suggestion('m1', 'Önerilen Mentor')),
        ...over,
      },
    });
    const card = mentorCard();
    expect(card.getByRole('alert')).toBeVisible();
    expect(card.queryByRole('link', { name: /^Randevu iste/ })).toBeNull();
    expect(card.queryByText('Şu an randevuya açık bir mentor yok.')).toBeNull();
    await user.click(card.getByRole('button', { name: 'Tekrar dene' }));
    expect(refresh).toHaveBeenCalledOnce();
    // Odak kartın başlığında kalır (yeniden deneme düğmesi kalkabilir).
    expect(screen.getByRole('heading', { name: 'Bir mentorla konuş' })).toHaveFocus();
  });

  it('öneri okuması düştüyse hata; yaklaşan randevu varsa o yine gösterilir', () => {
    const first = show({ panels: { ...panels(), mentors: null } });
    expect(mentorCard().getByRole('alert')).toBeVisible();
    expect(mentorCard().queryByText('Şu an randevuya açık bir mentor yok.')).toBeNull();
    first.unmount();
    show({ panels: { ...panels(), mentors: null, mine: mineOf(appointment()) } });
    expect(mentorCard().queryByRole('alert')).toBeNull();
    expect(mentorCard().getByText('Sıradaki randevun')).toBeVisible();
  });
});
