// @vitest-environment jsdom
import { NextIntlClientProvider } from 'next-intl';
import { renderToString } from 'react-dom/server';
import messages from '../../../messages/tr.json';
import { screen, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { MentorCard as MentorCardData, MentorPage } from '@/contracts/mentor-directory';
import { renderUi } from '@/test/render';

import { MentorCard } from './mentor-card';
import { MentorAvailabilityBadge } from './mentor-availability-badge';
import { MentorDirectory } from './mentor-directory';
import { MentorEntryPoints } from './mentor-entry-points';
import { SimilarMentors } from './similar-mentors';

const router = vi.hoisted(() => ({ push: vi.fn(), pending: false }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useTransition: () => [router.pending, (run: () => void) => run()],
}));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
  };
});
beforeEach(() => {
  router.push.mockReset();
  router.pending = false;
});

const mentor = (over: Partial<MentorCardData> = {}): MentorCardData => ({
  userId: 'm1',
  displayName: 'Mert Yıldız',
  headline: 'Ürün yöneticisi',
  mentorType: 'ALUMNI',
  departmentName: 'Yönetim Bilişim Sistemleri',
  graduationYear: 2022,
  position: { company: 'Örnek A.Ş.', title: 'Ürün Yöneticisi' },
  sectorName: 'Yazılım',
  topics: ['software', 'bilinmeyen-anahtar'],
  skills: ['SQL', 'Figma'],
  availability: { available: true, reason: null, pausedUntil: null },
  capacity: { monthly: 6, used: 2, remaining: 4 },
  sessionMinutes: 20,
  meetingModes: ['ONLINE', 'IN_PERSON'],
  nextSlotAt: new Date('2030-06-18T11:00:00Z'),
  cvReviewEnabled: true,
  acceptsContactRequests: true,
  ...over,
});
const page = (items: MentorCardData[], total = items.length): MentorPage => ({
  items,
  page: 1,
  pageSize: 12,
  total,
  hasMore: false,
});
const sectors = [{ id: 's1', name: 'Yazılım' }];
/** `mentor()` kartında yazan saat. */
const SEEN = 'saat=2030-06-18T11%3A00%3A00.000Z';

describe('ortak müsaitlik rozeti', () => {
  it.each<{ availability: MentorCardData['availability']; label: string; tone: string }>([
    {
      availability: { available: true, reason: null, pausedUntil: null },
      label: 'Müsait',
      tone: 'bg-success-soft',
    },
    {
      availability: {
        available: false,
        reason: 'PAUSED',
        pausedUntil: new Date('2033-01-05T09:00:00Z'),
      },
      label: 'Ara verdi · 5 Ocak 2033 tarihine kadar',
      tone: 'bg-warning-soft',
    },
    {
      availability: { available: false, reason: 'PAUSED', pausedUntil: null },
      label: 'Ara verdi',
      tone: 'bg-warning-soft',
    },
    {
      availability: { available: false, reason: 'CAPACITY_FULL', pausedUntil: null },
      label: 'Bu ay dolu',
      tone: 'bg-warning-soft',
    },
  ])('$label: dizin ve profil için aynı metin ve durum rengi', ({ availability, label, tone }) => {
    renderUi(<MentorAvailabilityBadge availability={availability} />);
    expect(screen.getByText(label)).toHaveClass(tone);
  });
});

describe('mentor kartı', () => {
  it('dizinden açılan "İletişim iste" kaynağa dönüş yolunu taşır; güvensiz yol eklenmez', () => {
    const { unmount } = renderUi(
      <MentorCard mentor={mentor()} returnTo="/mentorlar?mentorTypes=ALUMNI&page=2" />,
    );
    expect(screen.getByRole('link', { name: /^İletişim iste/ })).toHaveAttribute(
      'href',
      '/iletisim-iste/m1?donus=%2Fmentorlar%3FmentorTypes%3DALUMNI%26page%3D2',
    );
    unmount();
    renderUi(<MentorCard mentor={mentor()} returnTo="https://kotu.example/x" />);
    expect(screen.getByRole('link', { name: /^İletişim iste/ })).toHaveAttribute(
      'href',
      '/iletisim-iste/m1',
    );
  });

  it('eylem önceliği: uygunsa "Randevu iste" birincil (dolgulu, tam genişlik), "Profili gör" ve "İletişim iste" ikincil', () => {
    renderUi(<MentorCard mentor={mentor()} />);
    const appointment = screen.getByRole('link', { name: /^Randevu iste/ });
    expect(appointment).toHaveClass('bg-primary', 'w-full', 'sm:col-span-1');
    for (const name of [/^Profili gör/, /^İletişim iste/]) {
      const link = screen.getByRole('link', { name });
      expect(link).not.toHaveClass('bg-primary');
      if (name.test('Profili gör')) expect(link).toHaveClass('border');
      else expect(link).toHaveClass('underline');
    }
  });

  it('aynı adlı eylem bağlantıları kart sahibiyle ayırt edilir (görünen metin aynı kalır)', () => {
    renderUi(
      <>
        <MentorCard mentor={mentor()} />
        <MentorCard mentor={mentor({ userId: 'm2', displayName: 'Elif Kaya' })} />
      </>,
    );
    for (const action of ['Randevu iste', 'Profili gör', 'İletişim iste']) {
      const mert = screen.getByRole('link', { name: `${action}: Mert Yıldız` });
      const elif = screen.getByRole('link', { name: `${action}: Elif Kaya` });
      expect(mert).toHaveTextContent(action);
      expect(mert).not.toHaveAttribute('href', elif.getAttribute('href')!);
    }
  });

  it('uygun değilse iletişim ve profil ikincil, randevu yoktur; kompakt kartta yalnız profil', () => {
    const { unmount } = renderUi(
      <MentorCard
        mentor={mentor({
          availability: { available: false, reason: 'CAPACITY_FULL', pausedUntil: null },
        })}
      />,
    );
    const contact = screen.getByRole('link', { name: /^İletişim iste/ });
    const profile = screen.getByRole('link', { name: /^Profili gör/ });
    expect(contact).not.toHaveClass('bg-primary');
    expect(profile).not.toHaveClass('bg-primary');
    expect(
      contact.compareDocumentPosition(profile) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: /^Randevu iste/ })).not.toBeInTheDocument();
    unmount();
    renderUi(
      <MentorCard
        mentor={mentor({
          availability: { available: false, reason: 'CAPACITY_FULL', pausedUntil: null },
        })}
        compact
      />,
    );
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link', { name: /^Profili gör/ })).toHaveClass('bg-primary');
  });

  const filled = () =>
    screen.getAllByRole('link').filter((link) => link.classList.contains('bg-primary'));

  it('saati olan mentorda en yakın saat İstanbul saatiyle yazar (kart 631)', () => {
    renderUi(<MentorCard mentor={mentor()} />);
    expect(screen.getByText('En yakın: 18 Haz Sal 14:00')).toBeVisible();
  });

  it.each([
    [true, 'Mesaj gönder'],
    [false, 'Profili gör'],
  ])(
    'saati olmayan mentorda "Randevu iste" yoktur; tek birincil eylem kalır (yazılabilir: %s → %s)',
    (acceptsMessages, primary) => {
      renderUi(<MentorCard mentor={mentor({ nextSlotAt: null, acceptsMessages })} />);
      expect(screen.getByText('Şu an açık saati yok')).toBeVisible();
      expect(screen.queryByRole('link', { name: /^Randevu iste/ })).toBeNull();
      expect(filled()).toHaveLength(1);
      expect(filled()[0]).toHaveTextContent(primary);
      expect(screen.getByRole('link', { name: /^Profili gör/ })).toBeVisible();
      expect(screen.queryAllByRole('link', { name: /^İletişim iste/ })).toHaveLength(
        acceptsMessages ? 0 : 1,
      );
      expect(screen.queryAllByRole('link', { name: /^Mesaj gönder/ })).toHaveLength(
        acceptsMessages ? 1 : 0,
      );
    },
  );

  it.each([
    ['ileti bağlantısı var', true],
    ['ileti bağlantısı yok', false],
  ])(
    'bekleyen talepte talep düğmesi tam satırdır, altında yarım kalan hücre olmaz (%s)',
    (_, acceptsMessages) => {
      renderUi(
        <MentorCard
          mentor={mentor({
            openRequestId: 'r1',
            acceptsMessages,
            acceptsContactRequests: false,
          })}
        />,
      );
      const pending = screen.getByRole('link', { name: /^İsteğin yanıt bekliyor/ });
      expect(pending).toHaveClass('col-span-2');
      expect(pending).not.toHaveClass('sm:col-span-1');
      const profile = screen.getByRole('link', { name: /^Profili gör/ });
      const message = screen.queryByRole('link', { name: /^Mesaj gönder/ });
      if (message) {
        expect(message).not.toHaveClass('sm:col-span-2');
        expect(profile).not.toHaveClass('col-span-2');
      } else {
        expect(profile).toHaveClass('col-span-2');
        expect(profile).not.toHaveClass('sm:col-span-1');
      }
    },
  );

  describe.each([
    ['saati açık', {}],
    ['saati yok', { nextSlotAt: null }],
    ['bekleyen talepli', { openRequestId: 'r1' }],
    [
      'randevuya kapalı',
      {
        nextSlotAt: null,
        availability: { available: false, reason: 'CAPACITY_FULL' as const, pausedUntil: null },
      },
    ],
  ])('kartta tek ileti eylemi (%s)', (_, state) => {
    it.each<[string, boolean, boolean, string[]]>([
      ['yazılabiliyorsa yalnız mesaj', true, true, ['Mesaj gönder']],
      ['yazılamıyorsa yalnız iletişim', false, true, ['İletişim iste']],
      ['ikisi de kapalıysa hiçbiri', false, false, []],
    ])('%s', (__, acceptsMessages, acceptsContactRequests, expected) => {
      renderUi(
        <MentorCard mentor={mentor({ ...state, acceptsMessages, acceptsContactRequests })} />,
      );
      const shown = ['Mesaj gönder', 'İletişim iste'].flatMap((action) =>
        screen.queryAllByRole('link', { name: `${action}: Mert Yıldız` }).map(() => action),
      );
      expect(shown).toEqual(expected);
      expect(screen.getByRole('link', { name: /^Profili gör/ })).toBeVisible();
    });
  });

  it.each([
    ['saati açık', {}],
    ['saati yok', { nextSlotAt: null }],
  ])('bekleyen iletişim talebinde kart yeni talep açtırmaz, bekleyene götürür (%s)', (_, state) => {
    renderUi(<MentorCard mentor={mentor({ ...state, contactRequestPending: true })} />);
    expect(screen.queryByRole('link', { name: /^İletişim iste:/ })).toBeNull();
    expect(
      screen.getByRole('link', { name: 'İletişim isteğin bekliyor: Mert Yıldız' }),
    ).toHaveAttribute('href', '/hesap/iletisim?box=OUTGOING');
  });

  it('bekleyen iletişim bağlantısı telefonda kendi satırındadır; yazılabiliyorsa yine mesaj çıkar', () => {
    const { unmount } = renderUi(<MentorCard mentor={mentor({ contactRequestPending: true })} />);
    expect(screen.getByRole('link', { name: /^İletişim isteğin bekliyor/ })).toHaveClass(
      'col-span-2',
    );
    expect(screen.getByRole('link', { name: /^Profili gör/ })).toHaveClass('col-span-2');
    unmount();
    renderUi(
      <MentorCard mentor={mentor({ contactRequestPending: true, acceptsMessages: true })} />,
    );
    expect(screen.getByRole('link', { name: /^Mesaj gönder/ })).toBeVisible();
    expect(screen.queryByRole('link', { name: /^İletişim isteğin bekliyor/ })).toBeNull();
  });

  it('kompakt kartta saati olmayan mentorda yalnız profil kalır ve birincildir', () => {
    renderUi(<MentorCard mentor={mentor({ nextSlotAt: null })} compact />);
    expect(screen.getByText('Şu an açık saati yok')).toBeVisible();
    expect(screen.queryByRole('link', { name: /^Randevu iste/ })).toBeNull();
    expect(screen.getByRole('link', { name: /^Profili gör/ })).toHaveClass('bg-primary');
  });

  it.each([false, true])(
    'saati olmayan mentorda "Müsait" rozeti çizilmez (kompakt: %s)',
    (compact) => {
      const view = renderUi(<MentorCard mentor={mentor()} compact={compact} />);
      expect(screen.getByText('Müsait')).toBeVisible();
      view.unmount();
      renderUi(<MentorCard mentor={mentor({ nextSlotAt: null })} compact={compact} />);
      expect(screen.queryByText('Müsait')).toBeNull();
      expect(screen.getByText('Şu an açık saati yok')).toBeVisible();
    },
  );

  it.each([
    ['boş saati kalan', new Date('2030-06-18T11:00:00Z')],
    ['boş saati kalmayan', null],
  ])(
    'bekleyen talepte "Randevu iste" yerine talebe giden birincil bağlantı gelir (%s)',
    (_, nextSlotAt) => {
      renderUi(
        <MentorCard mentor={mentor({ openRequestId: 'r1', nextSlotAt, acceptsMessages: true })} />,
      );
      const pending = screen.getByRole('link', { name: /^İsteğin yanıt bekliyor/ });
      expect(pending).toHaveAttribute('href', '/randevular/r1');
      expect(filled()).toEqual([pending]);
      expect(screen.queryByRole('link', { name: /^Randevu iste/ })).toBeNull();
      expect(screen.getByRole('link', { name: /^Mesaj gönder/ })).not.toHaveClass('bg-primary');
    },
  );

  it('kompakt ve dolu mentor kartında da bekleyen talebe gidilir', () => {
    const view = renderUi(<MentorCard mentor={mentor({ openRequestId: 'r1' })} compact />);
    expect(filled()).toEqual([screen.getByRole('link', { name: /^İsteğin yanıt bekliyor/ })]);
    expect(screen.queryByRole('link', { name: /^Randevu iste/ })).toBeNull();
    view.unmount();
    renderUi(
      <MentorCard
        mentor={mentor({
          openRequestId: 'r1',
          nextSlotAt: null,
          availability: { available: false, reason: 'CAPACITY_FULL', pausedUntil: null },
        })}
      />,
    );
    expect(screen.getByRole('link', { name: /^İsteğin yanıt bekliyor/ })).toHaveAttribute(
      'href',
      '/randevular/r1',
    );
  });

  it('ara veren mentorda saat satırı yazılmaz (rozet zaten söyler)', () => {
    renderUi(
      <MentorCard
        mentor={mentor({
          availability: { available: false, reason: 'PAUSED', pausedUntil: null },
        })}
      />,
    );
    expect(screen.queryByText(/En yakın|açık saati/)).toBeNull();
  });

  it('kompakt kartta müsait mentora tek dokunuşla randevu istenir', () => {
    renderUi(<MentorCard mentor={mentor()} compact />);
    const appointment = screen.getByRole('link', { name: /^Randevu iste/ });
    expect(appointment).toHaveAttribute('href', `/randevu-al/m1?${SEEN}`);
    expect(appointment).toHaveClass('bg-primary');
    expect(screen.getByRole('link', { name: /^Profili gör/ })).not.toHaveClass('bg-primary');
  });

  it('başlık, şirket/unvan, konular, müsaitlik ve kapasite; e-posta/telefon yok', () => {
    renderUi(<MentorCard mentor={mentor()} />);
    expect(screen.getByRole('heading', { name: 'Mert Yıldız' })).toBeInTheDocument();
    expect(screen.getByText('Ürün Yöneticisi · Örnek A.Ş.')).toBeInTheDocument();
    expect(screen.getByText('Müsait')).toBeInTheDocument();
    expect(screen.getByText('Bu ay 4/6 görüşme hakkı kaldı')).toBeInTheDocument();
    expect(screen.getByText('Yazılım geliştirme')).toBeInTheDocument();
    // Kataloğda olmayan konu anahtarı ham metin olarak sızmaz.
    expect(screen.queryByText('bilinmeyen-anahtar')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Profili gör/ })).toHaveAttribute('href', '/uye/m1');
    expect(screen.getByRole('link', { name: /^İletişim iste/ })).toHaveAttribute(
      'href',
      '/iletisim-iste/m1',
    );
    expect(screen.getByRole('link', { name: /^Randevu iste/ })).toHaveAttribute(
      'href',
      `/randevu-al/m1?${SEEN}`,
    );
    expect(document.body.textContent).not.toMatch(/@|\+90/);
  });

  it.each([
    [['IN_PERSON'], `/randevu-al/m1?${SEEN}&bicim=IN_PERSON`],
    [['ONLINE', 'IN_PERSON'], `/randevu-al/m1?${SEEN}`],
  ] as const)('dizinde süzülen biçim (%j) randevu bağlantısına geçer', (meetingModes, href) => {
    renderUi(
      <MentorDirectory
        filter={{ meetingModes: [...meetingModes] }}
        results={page([mentor()], 1)}
        sectors={sectors}
        similar={null}
      />,
    );
    expect(screen.getByRole('link', { name: /^Randevu iste: / })).toHaveAttribute('href', href);
  });

  it('önce KİM: baş harf avatarı + ad + güncel konum; müsaitlik rozeti kimliğin altındadır', () => {
    renderUi(<MentorCard mentor={mentor()} />);
    const card = screen.getByRole('article');
    // Avatar dekoratiftir (ad yanında yazıyor): ekran okuyucu adı iki kez okumaz.
    const avatar = card.querySelector('span[aria-hidden="true"]');
    expect(avatar).toHaveTextContent('MY');
    const name = screen.getByRole('heading', { name: 'Mert Yıldız' });
    const position = screen.getByText('Ürün Yöneticisi · Örnek A.Ş.');
    const availability = screen.getByText('Müsait');
    expect(name.compareDocumentPosition(position) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      position.compareDocumentPosition(availability) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // Konum başlıktan sonra, serbest başlık satırı (headline) ondan sonra gelir.
    const headline = screen.getByText('Ürün yöneticisi');
    expect(
      position.compareDocumentPosition(headline) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('kompakt kartta da avatar vardır', () => {
    renderUi(<MentorCard mentor={mentor()} compact />);
    expect(screen.getByRole('article').querySelector('span[aria-hidden="true"]')).toHaveTextContent(
      'MY',
    );
  });

  it('ara verdi ve dolu durumları metinle (renk tek sinyal değil) gösterilir', () => {
    const { rerender } = renderUi(
      <MentorCard
        mentor={mentor({
          availability: {
            available: false,
            reason: 'PAUSED',
            pausedUntil: new Date('2026-12-01T00:00:00Z'),
          },
        })}
      />,
    );
    expect(screen.getByText(/Ara verdi · 1 Aralık 2026 tarihine kadar/)).toBeInTheDocument();
    rerender(
      <MentorCard
        mentor={mentor({
          availability: { available: false, reason: 'CAPACITY_FULL', pausedUntil: null },
        })}
      />,
    );
    expect(screen.getByText('Bu ay dolu')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Randevu iste' })).not.toBeInTheDocument();
  });
});

describe('benzer yol izleyenler', () => {
  it('her mentor gerekçe etiketleriyle görünür; ilgi anahtarı katalog adına çevrilir', () => {
    renderUi(
      <SimilarMentors
        data={{
          items: [
            {
              mentor: mentor(),
              reasons: [
                { code: 'SAME_SECTOR', values: ['Yazılım'] },
                { code: 'SHARED_INTEREST', values: ['software'] },
              ],
            },
          ],
        }}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Sana benzer yol izleyenler' })).toBeInTheDocument();
    expect(screen.getByText('Aynı sektör: Yazılım')).toBeInTheDocument();
    expect(screen.getByText('Ortak ilgi: Yazılım geliştirme')).toBeInTheDocument();
  });

  it('öneri yoksa bölüm hiç çizilmez', () => {
    renderUi(<SimilarMentors data={{ items: [] }} />);
    expect(screen.queryByText('Sana benzer yol izleyenler')).not.toBeInTheDocument();
  });
});

describe('giriş noktaları', () => {
  const open = { available: true, reason: null };
  it('açık iletişim bağlantı olur; kapalı randevu ve CV incelemesi sebebiyle açıklanır, “yakında” yazmaz', () => {
    renderUi(
      <MentorEntryPoints
        userId="m1"
        entry={{
          contact: open,
          appointment: { available: false, reason: 'CAPACITY_FULL' },
          cvReview: { available: false, reason: 'CV_REVIEW_DISABLED' },
        }}
      />,
    );
    expect(screen.getByRole('link', { name: 'İletişim iste' })).toHaveAttribute(
      'href',
      '/iletisim-iste/m1?donus=%2Fuye%2Fm1',
    );
    expect(screen.getByText('Mentorun bu ayki kapasitesi dolu.')).toBeInTheDocument();
    expect(screen.getByText('Bu mentor CV incelemesi yapmıyor.')).toBeInTheDocument();
    expect(screen.queryByText(/yakında/i)).not.toBeInTheDocument();
  });

  it('profildeki "Randevu iste" sayfada yazan en yakın saati taşır', () => {
    renderUi(
      <MentorEntryPoints
        userId="m1"
        entry={{
          contact: open,
          appointment: open,
          cvReview: open,
          nextSlotAt: new Date('2030-06-18T11:00:00Z'),
        }}
      />,
    );
    expect(screen.getByRole('link', { name: 'Randevu iste' })).toHaveAttribute(
      'href',
      `/randevu-al/m1?${SEEN}`,
    );
  });

  it('randevu bayrağı açıksa randevu al bağlantısı çizilir; CV incelemesi için düğme yok', () => {
    renderUi(
      <MentorEntryPoints
        userId="m1"
        entry={{ contact: open, appointment: open, cvReview: open }}
      />,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Randevu iste' })).toHaveAttribute(
      'href',
      '/randevu-al/m1',
    );
    expect(screen.queryByText(/CV incelemesi/)).not.toBeInTheDocument();
  });

  it('mentor değil ya da kendi profili: bölüm hiç çizilmez', () => {
    const blocked = (reason: 'NOT_MENTOR' | 'SELF') => ({
      contact: { available: false, reason },
      appointment: { available: false, reason },
      cvReview: { available: false, reason },
    });
    const { rerender } = renderUi(<MentorEntryPoints userId="m1" entry={blocked('NOT_MENTOR')} />);
    expect(screen.queryByText('Mentorla görüş')).not.toBeInTheDocument();
    rerender(<MentorEntryPoints userId="m1" entry={blocked('SELF')} />);
    expect(screen.queryByText('Mentorla görüş')).not.toBeInTheDocument();
  });
});

describe('mentor dizini', () => {
  it('hızlı süzgeçler sunucudan tek satır, kaydırılabilir ve 44 px hedeflerle gelir', () => {
    const initial = document.createElement('div');
    initial.innerHTML = renderToString(
      <NextIntlClientProvider locale="tr" timeZone="Europe/Istanbul" messages={messages}>
        <MentorDirectory filter={{}} results={page([mentor()])} similar={null} sectors={sectors} />
      </NextIntlClientProvider>,
    );
    const rail = initial.querySelector('[role="group"][aria-label="Hızlı filtreler"]')!;
    expect(rail).toHaveClass('flex-nowrap', 'overflow-x-auto');
    const toggles = rail.querySelectorAll('button[aria-pressed]');
    expect(toggles).toHaveLength(4);
    for (const toggle of toggles) expect(toggle).toHaveClass('min-h-11', 'shrink-0');
    const arrow = initial.querySelector('[aria-label="Sonraki hızlı filtreler"]');
    expect(arrow).toHaveAttribute('aria-controls', rail.id);
    expect(arrow).toHaveAttribute('tabindex', '-1');
    expect(arrow).toHaveClass('size-11', 'lg:hidden');
    expect(rail.querySelector('select')?.closest('label')).toHaveClass('hidden', 'lg:flex');
  });

  const dialogFilters = () => within(screen.getByRole('dialog'));

  it('başlık hiyerarşisi atlamaz: sonuç listesinin üstünde h2, kartlarda h3 (mobilde filtre paneli kapalıyken de)', () => {
    renderUi(
      <MentorDirectory
        filter={{}}
        results={page([mentor()], 1)}
        sectors={sectors}
        similar={null}
      />,
    );
    const results = screen.getByRole('heading', { level: 2, name: 'Mentorlar' });
    const card = screen.getByRole('heading', { level: 3, name: 'Mert Yıldız' });
    expect(results).toHaveClass('sr-only');
    expect(results.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('sonuç sayısı, kartlar ve seçili süzgeç etiketleri; etiket kaldırınca URL güncellenir', async () => {
    const { user } = renderUi(
      <MentorDirectory
        filter={{ onlyAvailable: true, mentorTypes: ['ALUMNI'], sectorId: 's1' }}
        results={page([mentor()], 1)}
        sectors={sectors}
        similar={null}
      />,
    );
    expect(screen.getByText('1 sonuç')).toBeInTheDocument();
    const chips = screen.getByRole('group', { name: 'Etkin filtreler' });
    expect(within(chips).getByText('Yalnız müsait olanlar')).toBeInTheDocument();
    expect(within(chips).getByText('Mezun')).toBeInTheDocument();
    // Serbest değer hangi süzgeç olduğunu söyler.
    expect(within(chips).getByText('Sektör: Yazılım')).toBeInTheDocument();
    expect(within(chips).getByRole('button', { name: 'Filtreleri temizle' })).toBeInTheDocument();
    await user.click(
      within(chips).getByRole('button', { name: 'Yalnız müsait olanlar filtresini kaldır' }),
    );
    expect(router.push).toHaveBeenCalledWith('/mentorlar?sectorId=s1&mentorTypes=ALUMNI');
  });

  it('aynı gruptan iki seçim varken etiket yalnız kendisini kaldırır', async () => {
    const { user } = renderUi(
      <MentorDirectory
        filter={{ mentorTypes: ['ALUMNI', 'ACADEMIC'] }}
        results={page([mentor()], 1)}
        sectors={sectors}
        similar={null}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Mezun filtresini kaldır' }));
    expect(router.push).toHaveBeenCalledWith('/mentorlar?mentorTypes=ACADEMIC');
  });

  it('hızlı tür ve müsaitlik yongaları filtreleri koruyup ilk sayfaya döner', async () => {
    const { user, unmount } = renderUi(
      <MentorDirectory
        filter={{ sectorId: 's1', page: 3 }}
        results={page([mentor()])}
        sectors={sectors}
        similar={null}
      />,
    );
    const quick = screen.getByRole('group', { name: 'Hızlı filtreler' });
    const alumni = within(quick).getByRole('button', { name: 'Mezun' });
    expect(alumni).toHaveAttribute('aria-pressed', 'false');
    await user.click(alumni);
    expect(router.push).toHaveBeenCalledWith('/mentorlar?sectorId=s1&mentorTypes=ALUMNI');
    unmount();
    router.push.mockReset();
    renderUi(
      <MentorDirectory
        filter={{ mentorTypes: ['ALUMNI'] }}
        results={page([mentor()])}
        sectors={sectors}
        similar={null}
      />,
    );
    // Seçili yonga yazısı koyu temada da okunur: sabit beyaz değil, temaya duyarlı "birincil üstü" renk.
    const selected = within(screen.getByRole('group', { name: 'Hızlı filtreler' })).getByRole(
      'button',
      {
        name: 'Mezun',
      },
    );
    expect(selected).toHaveAttribute('aria-pressed', 'true');
    expect(selected.className).toContain('text-on-primary');
    expect(selected.className).not.toContain('text-white');
    await user.click(
      within(screen.getByRole('group', { name: 'Hızlı filtreler' })).getByRole('button', {
        name: 'Yalnız müsait olanlar',
      }),
    );
    expect(router.push).toHaveBeenCalledWith('/mentorlar?mentorTypes=ALUMNI&onlyAvailable=1');
  });

  it('genel aramayı URL’ye taşır ve yazılmış sorguyu hızlı filtreyle korur', async () => {
    const { user } = renderUi(
      <MentorDirectory
        filter={{ page: 3 }}
        results={page([mentor()])}
        sectors={sectors}
        similar={null}
      />,
    );
    await user.type(screen.getByRole('searchbox', { name: 'Mentor ara' }), 'Ayşe');
    await user.click(
      within(screen.getByRole('group', { name: 'Hızlı filtreler' })).getByRole('button', {
        name: 'Mezun',
      }),
    );
    expect(router.push).toHaveBeenCalledWith('/mentorlar?q=Ay%C5%9Fe&mentorTypes=ALUMNI');
    router.push.mockClear();
    await user.click(screen.getByRole('button', { name: 'Ara' }));
    expect(router.push).toHaveBeenCalledWith('/mentorlar?q=Ay%C5%9Fe');
  });

  it('arama etkin süzgeç çipidir: çip kaldırılınca ve Temizle ile kutu boşalır', async () => {
    const { user } = renderUi(
      <MentorDirectory
        filter={{ q: 'Ayşe', mentorTypes: ['ALUMNI'] }}
        results={page([mentor()])}
        sectors={sectors}
        similar={null}
      />,
    );
    const search = screen.getByRole('searchbox', { name: 'Mentor ara' });
    expect(search).toHaveValue('Ayşe');
    expect(
      within(screen.getByRole('group', { name: 'Etkin filtreler' })).getByText('Arama: Ayşe'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Arama: Ayşe filtresini kaldır' }));
    expect(search).toHaveValue('');
    expect(router.push).toHaveBeenCalledWith('/mentorlar?mentorTypes=ALUMNI');
    router.push.mockClear();
    await user.type(search, 'Veli');
    await user.click(screen.getAllByRole('button', { name: 'Filtreleri temizle' })[0]!);
    expect(search).toHaveValue('');
    expect(router.push).toHaveBeenCalledWith('/mentorlar');
  });

  it('Diğer filtreler panelinde Uygula yazılmış aramayı korur', async () => {
    const { user } = renderUi(
      <MentorDirectory filter={{}} results={page([mentor()])} sectors={sectors} similar={null} />,
    );
    await user.type(screen.getByRole('searchbox', { name: 'Mentor ara' }), 'Ayşe');
    await user.type(screen.getByLabelText('Şirket'), 'Örnek');
    await user.click(screen.getByRole('button', { name: 'Uygula' }));
    expect(router.push).toHaveBeenCalledWith('/mentorlar?q=Ay%C5%9Fe&company=%C3%96rnek');
  });

  it('mobil alt sayfada seçilen filtreler Uygula ile kanonik URL’ye yazılır; Vazgeç taslağı geri alır', async () => {
    const { user } = renderUi(
      <MentorDirectory filter={{}} results={page([mentor()])} sectors={sectors} similar={null} />,
    );
    await user.click(screen.getByRole('button', { name: 'Filtreler' }));
    const sheet = dialogFilters();
    await user.click(sheet.getByRole('switch', { name: /Yalnız müsait olanlar/ }));
    await user.click(sheet.getByRole('checkbox', { name: 'Çevrimiçi' }));
    await user.click(sheet.getByRole('checkbox', { name: 'Staj' }));
    await user.type(sheet.getByLabelText('Şirket'), 'Örnek');
    await user.click(sheet.getByRole('button', { name: 'Uygula' }));
    expect(router.push).toHaveBeenCalledWith(
      '/mentorlar?company=%C3%96rnek&experienceTypes=INTERNSHIP&meetingModes=ONLINE&onlyAvailable=1',
    );
  });

  it('2 karakterden kısa şirket adı sunucuya gitmez, alan hatası verir', async () => {
    const { user } = renderUi(
      <MentorDirectory filter={{}} results={page([mentor()])} sectors={sectors} similar={null} />,
    );
    await user.click(screen.getByRole('button', { name: 'Filtreler' }));
    const sheet = dialogFilters();
    await user.type(sheet.getByLabelText('Şirket'), 'a');
    await user.click(sheet.getByRole('button', { name: 'Uygula' }));
    expect(router.push).not.toHaveBeenCalled();
    // Alt sayfa açık kalır ve hata alanın altında görünür.
    expect(screen.getByRole('dialog')).toHaveAttribute('open');
    expect(sheet.getByText('En az 2 karakter yaz.')).toBeInTheDocument();
  });

  it('sonuç yoksa yönlendirici boş durum: filtre varken temizle, filtre yokken bilgi', async () => {
    const { user, rerender } = renderUi(
      <MentorDirectory
        filter={{ onlyAvailable: true }}
        results={page([])}
        sectors={sectors}
        similar={null}
      />,
    );
    expect(screen.getByText('Bu filtrelerle mentor bulunamadı')).toBeInTheDocument();
    expect(screen.getByText('0 sonuç')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Filtreleri temizle' })[0]!);
    expect(router.push).toHaveBeenCalledWith('/mentorlar');
    rerender(<MentorDirectory filter={{}} results={page([])} sectors={sectors} similar={null} />);
    expect(screen.getByText('Henüz listelenecek mentor yok')).toBeInTheDocument();
    // Filtre yokken: sıfır sayaç yok, tek eylem mezun deneyimlerine gider (mentör yokken çıkmaz sokak değil).
    expect(screen.queryByText('0 sonuç')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Deneyimlere bak' })).toHaveAttribute(
      'href',
      '/deneyimler',
    );
  });

  it('aralık dışı sayfada toplam sayı ile "henüz mentor yok" çelişmez: bu sayfa boş, ilk sayfaya dön', () => {
    renderUi(
      <MentorDirectory
        filter={{ onlyAvailable: true }}
        results={{ ...page([], 12), page: 4 }}
        sectors={sectors}
        similar={null}
      />,
    );
    expect(screen.getByText('12 sonuç')).toBeInTheDocument();
    expect(screen.getByText('Bu sayfada sonuç yok')).toBeVisible();
    expect(screen.queryByText('Henüz listelenecek mentor yok')).not.toBeInTheDocument();
    expect(screen.queryByText('Bu filtrelerle mentor bulunamadı')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'İlk sayfaya dön' })).toHaveAttribute(
      'href',
      '/mentorlar?onlyAvailable=1',
    );
  });

  it('mentor olabilen ama profili kapalı kullanıcıda boş dizinin tek eylemi mentorluğu açmaktır', () => {
    renderUi(
      <MentorDirectory
        filter={{}}
        results={page([])}
        sectors={sectors}
        similar={null}
        canOpenMentoring
      />,
    );
    expect(screen.getByText('Henüz listelenecek mentor yok')).toBeInTheDocument();
    expect(screen.getByText(/İlk mentorlardan biri sen olabilirsin/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Mentor ayarlarını aç' })).toHaveAttribute(
      'href',
      '/mentor/ayarlar',
    );
    // Öğrencinin bugünkü eylemi ("Deneyimlere bak") bu rolde çıkmaz; tek eylem var.
    expect(screen.queryByRole('link', { name: 'Deneyimlere bak' })).not.toBeInTheDocument();
  });

  it('süzgeç varken mentorluğu açabilen rol da "süzgeçleri temizle" görür, mentorluk çağrısı çıkmaz', () => {
    renderUi(
      <MentorDirectory
        filter={{ onlyAvailable: true }}
        results={page([])}
        sectors={sectors}
        similar={null}
        canOpenMentoring
      />,
    );
    expect(screen.getByText('Bu filtrelerle mentor bulunamadı')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Mentor ayarlarını aç' })).not.toBeInTheDocument();
  });

  it('benzer mentorlar bölümü sonuçların üstünde, gerekçeleriyle çizilir', () => {
    renderUi(
      <MentorDirectory
        filter={{}}
        results={page([mentor({ userId: 'm2', displayName: 'Ayşe Demir' })])}
        sectors={sectors}
        similar={{
          items: [
            {
              mentor: mentor(),
              reasons: [{ code: 'SAME_DEPARTMENT', values: ['Yönetim Bilişim Sistemleri'] }],
            },
          ],
        }}
      />,
    );
    expect(screen.getByText('Aynı bölüm: Yönetim Bilişim Sistemleri')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ayşe Demir' })).toBeInTheDocument();
  });
});

it('inceleyici: bekleyen gezinmede Uygula, çip kaldırma ve temizle ikinci gönderim yapmaz', async () => {
  router.pending = true;
  const { user } = renderUi(
    <MentorDirectory
      filter={{ company: 'Örnek' }}
      results={page([mentor()])}
      sectors={sectors}
      similar={null}
    />,
  );
  expect(screen.getByRole('button', { name: /^Uygula/ })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Şirket: Örnek filtresini kaldır' }));
  await user.click(screen.getByRole('button', { name: 'Filtreleri temizle' }));
  expect(router.push).not.toHaveBeenCalled();
});

it('Mesaj gönder yalnız açık kabul alanında görünür; kapalı ve bilinmeyende yok', () => {
  const { unmount } = renderUi(<MentorCard mentor={mentor({ acceptsMessages: true })} />);
  expect(screen.getByRole('link', { name: /Mesaj gönder/ })).toHaveAttribute(
    'href',
    '/mesajlar/yeni?kime=m1',
  );
  unmount();
  const off = renderUi(<MentorCard mentor={mentor({ acceptsMessages: false })} />);
  expect(screen.queryByRole('link', { name: /Mesaj gönder/ })).toBeNull();
  off.unmount();
  renderUi(<MentorCard mentor={mentor()} />);
  expect(screen.queryByRole('link', { name: /Mesaj gönder/ })).toBeNull();
});
