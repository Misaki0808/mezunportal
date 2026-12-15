// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppointmentView, MentorSettingsView, SlotList } from '@/contracts/appointment';
import { renderUi, renderWithToasts } from '@/test/render';

import { AppointmentDetail } from './appointment-detail';
import { MentorSettings } from './mentor-settings';
import { MyAppointments } from './my-appointments';
import { SlotPicker } from './slot-picker';
import { dayKey, groupSlotsByDay, minutesToTime, timeLabel, timeToMinutes } from './time';

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
  };
});
beforeEach(() => {
  router.refresh.mockReset();
});

describe('saat yardımcıları (İstanbul saati, tarayıcıdan bağımsız)', () => {
  it('UTC anını İstanbul saatiyle gösterir ve günlere gruplar', () => {
    const slot = new Date('2026-11-12T07:30:00Z'); // 10:30 İstanbul
    expect(timeLabel(slot)).toBe('10:30');
    expect(dayKey(new Date('2026-11-12T21:30:00Z'))).toBe('2026-11-13'); // gece yarısını geçince ertesi gün
    const groups = groupSlotsByDay([
      { startsAt: slot },
      { startsAt: new Date('2026-11-12T08:00:00Z') },
      { startsAt: new Date('2026-11-13T07:00:00Z') },
    ]);
    expect(groups.map((group) => group.slots.length)).toEqual([2, 1]);
  });
  it('dakika ↔ saat dönüşümü', () => {
    expect(minutesToTime(570)).toBe('09:30');
    expect(timeToMinutes('09:30')).toBe(570);
    expect(timeToMinutes('25:99')).toBeNull();
    expect(timeToMinutes('abc')).toBeNull();
  });
});

const slotList = (over: Partial<SlotList> = {}): SlotList => ({
  mentor: {
    userId: 'm1',
    displayName: 'Mert Yıldız',
    sessionMinutes: 30,
    inPersonNote: 'Kampüs kütüphane girişi',
  },
  slots: [
    {
      startsAt: new Date('2026-11-12T07:00:00Z'),
      endsAt: new Date('2026-11-12T07:30:00Z'),
      modes: ['ONLINE', 'IN_PERSON'],
    },
    {
      startsAt: new Date('2026-11-12T08:00:00Z'),
      endsAt: new Date('2026-11-12T08:30:00Z'),
      modes: ['ONLINE'],
    },
    {
      startsAt: new Date('2026-11-13T07:00:00Z'),
      endsAt: new Date('2026-11-13T07:30:00Z'),
      modes: ['ONLINE'],
    },
  ],
  unavailableReason: null,
  emailShared: true,
  ...over,
});

describe('slot seçici', () => {
  it('not kesilmez; NFC sınırını aşınca alan hatası ve odak, geçerli NFD notta NFC gönderim', async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, data: {} });
    const { user } = renderWithToasts(<SlotPicker list={slotList()} request={request} />);
    await user.click(screen.getByRole('radio', { name: '11:00 saatini seç' }));
    const note = screen.getByLabelText(/Mentora not/);
    expect(note).not.toHaveAttribute('maxlength');
    const tooLong = 'İ'.repeat(501);
    fireEvent.change(note, { target: { value: tooLong } });
    await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
    expect(note).toHaveValue(tooLong);
    expect(note).toHaveFocus();
    expect(note).toBeInvalid();
    expect(note).toHaveAccessibleDescription(/En fazla 500 karakter yaz/);
    expect(request).not.toHaveBeenCalled();
    fireEvent.change(note, { target: { value: 'İ'.normalize('NFD').repeat(251) } });
    await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
    expect(request).toHaveBeenCalledWith(expect.objectContaining({ note: 'İ'.repeat(251) }));
  });
  it('çift gönderim tek istektir; ağ hatasında not korunur', async () => {
    const gate = Promise.withResolvers<{ ok: true; data: unknown }>();
    const request = vi.fn(() => gate.promise);
    const { user } = renderWithToasts(<SlotPicker list={slotList()} request={request} />);
    await user.click(screen.getByRole('radio', { name: '11:00 saatini seç' }));
    const note = screen.getByLabelText(/Mentora not/);
    await user.type(note, 'Deneme notu');
    const button = screen.getByRole('button', { name: 'İsteği gönder' });
    fireEvent.submit(button.closest('form')!);
    fireEvent.submit(button.closest('form')!);
    expect(request).toHaveBeenCalledTimes(1);
    expect(button).toHaveAttribute('aria-busy', 'true');
    await act(async () => gate.reject(new Error('ağ')));
    expect(note).toHaveValue('Deneme notu');
    expect(await screen.findByText(/Beklenmeyen bir sorun/)).toBeVisible();
  });
  it('gün → saat → biçim → gönder: sözleşme biçiminde istek gider, başarıda onay görünümü', async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, data: {} });
    const { user } = renderWithToasts(<SlotPicker list={slotList()} request={request} />);
    expect(screen.getByText('Saatler İstanbul saatidir.')).toBeInTheDocument();
    expect(screen.getByText(/mentor e-postanı görmez/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '10:00 saatini seç' }));
    await user.click(screen.getByRole('radio', { name: 'Yüz yüze' }));
    expect(screen.getByText('Buluşma yeri: Kampüs kütüphane girişi')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Mentora not/), 'Staj hakkında soru');
    await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
    expect(request).toHaveBeenCalledWith({
      mentorId: 'm1',
      startsAt: new Date('2026-11-12T07:00:00Z'),
      mode: 'IN_PERSON',
      note: 'Staj hakkında soru',
    });
    expect(await screen.findByRole('heading', { name: 'Talebin gönderildi' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Randevularıma git' })).toHaveAttribute(
      'href',
      '/randevular',
    );
  });

  it('saat seçilmeden gönderilmez; tek biçimli slotta biçim otomatik seçilir', async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, data: {} });
    const { user } = renderWithToasts(<SlotPicker list={slotList()} request={request} />);
    await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
    expect(request).not.toHaveBeenCalled();
    expect(screen.getByText('Önce bir saat seç.')).toBeInTheDocument();
    const timeGroup = screen.getByRole('radiogroup', { name: 'Saat seç' });
    expect(timeGroup).toHaveAttribute('aria-invalid', 'true');
    expect(timeGroup).toHaveAccessibleDescription('Önce bir saat seç.');
    expect(screen.getByRole('radio', { name: '10:00 saatini seç' })).toHaveFocus();
    await user.click(screen.getByRole('radio', { name: '11:00 saatini seç' }));
    await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
    expect(request.mock.calls[0]![0]).toMatchObject({ mode: 'ONLINE' });
  });

  it('en kısa yol saat → gönder: gün ve biçim hazır gelir, ikisi de sunuluyorsa çevrimiçi seçilidir', async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, data: {} });
    const { user } = renderWithToasts(<SlotPicker list={slotList()} request={request} />);
    await user.click(screen.getByRole('radio', { name: '10:00 saatini seç' }));
    expect(screen.getByRole('radio', { name: 'Çevrimiçi' })).toBeChecked();
    expect(screen.getByText('12 Kasım Perşembe · 10:00 · Çevrimiçi')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
    expect(request).toHaveBeenCalledWith({
      mentorId: 'm1',
      startsAt: new Date('2026-11-12T07:00:00Z'),
      mode: 'ONLINE',
    });
  });

  it('görüşme biçimi tek Tab durağıdır; ok tuşu odağı ve seçimi birlikte taşır', async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, data: {} });
    const { user } = renderWithToasts(<SlotPicker list={slotList()} request={request} />);
    await user.click(screen.getByRole('radio', { name: '10:00 saatini seç' }));
    const online = screen.getByRole('radio', { name: 'Çevrimiçi' });
    const inPerson = screen.getByRole('radio', { name: 'Yüz yüze' });
    online.focus();
    await user.keyboard('{ArrowRight}');
    expect(inPerson).toBeChecked();
    expect(inPerson).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(online).toBeChecked();
    expect(online).toHaveFocus();
    await user.tab();
    expect(inPerson).not.toHaveFocus();
    expect(screen.getByRole('button', { name: 'CV' })).toHaveFocus();
  });

  it('gün ve saat grupları tek Tab durağıdır: ok, Home ve End odağı ve seçimi taşır; Enter göndermez', async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, data: {} });
    const { user } = renderWithToasts(<SlotPicker list={slotList()} request={request} />);
    const days = within(screen.getByRole('radiogroup', { name: 'Gün seç' })).getAllByRole('radio');
    days[0]!.focus();
    await user.keyboard('{ArrowRight}');
    expect(days[1]).toBeChecked();
    expect(days[1]).toHaveFocus();
    await user.keyboard('{Home}');
    expect(days[0]).toBeChecked();
    expect(days[0]).toHaveFocus();
    await user.keyboard('{End}');
    expect(days[1]).toBeChecked();
    await user.keyboard('{Home}');
    await user.tab();
    const ten = screen.getByRole('radio', { name: '10:00 saatini seç' });
    const eleven = screen.getByRole('radio', { name: '11:00 saatini seç' });
    expect(ten).toHaveFocus();
    expect(ten).not.toBeChecked();
    await user.keyboard('{ArrowRight}');
    expect(eleven).toBeChecked();
    expect(eleven).toHaveFocus();
    await user.keyboard('{Home}');
    expect(ten).toBeChecked();
    expect(ten).toHaveFocus();
    await user.keyboard('{End}');
    expect(eleven).toBeChecked();
    // Enter odaktaki seçeneği seçer; isteği yalnız "İsteği gönder" yollar.
    ten.focus();
    await user.keyboard('{Enter}');
    expect(ten).toBeChecked();
    expect(request).not.toHaveBeenCalled();
  });

  it('gönderimde rıza eksik çıkarsa form kalır, açıklama ve forma dönen onay bağlantısı verilir', async () => {
    const request = vi.fn().mockResolvedValue({ ok: false, errorCode: 'CONSENT_REQUIRED' });
    const { user } = renderWithToasts(<SlotPicker list={slotList()} request={request} />);
    await user.click(screen.getByRole('radio', { name: '11:00 saatini seç' }));
    await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
    expect(
      await screen.findByText(
        /aydınlatma metnini okuduğunu belirt ve kullanım şartlarını kabul et/,
      ),
    ).toHaveAttribute('role', 'alert');
    expect(screen.getByRole('link', { name: 'Onay ekranına git' })).toHaveAttribute(
      'href',
      '/onay?donus=%2Frandevu-al%2Fm1',
    );
    expect(screen.getByRole('radio', { name: '11:00 saatini seç' })).toBeChecked();
  });

  it('kapasite hatasında öğrenciye mentorun kapasitesi anlatılır, onay veren metni gösterilmez', async () => {
    const request = vi
      .fn()
      .mockResolvedValue({ ok: false, errorCode: 'APPOINTMENT_CAPACITY_FULL' });
    const { user } = renderWithToasts(<SlotPicker list={slotList()} request={request} />);
    await user.click(screen.getByRole('radio', { name: '11:00 saatini seç' }));
    await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
    const alert = await screen.findByText(/Bu mentorun seçtiğin aydaki randevu kapasitesi doldu\./);
    expect(alert).toHaveAttribute('role', 'alert');
    expect(alert).not.toHaveTextContent('onaylayamazsın');
    expect(within(alert).getByRole('link', { name: 'Mentor bul' })).toHaveAttribute(
      'href',
      '/mentorlar',
    );
  });

  it('konu yongası notun ilk satırı olur, sayaç sınırı ona göre daralır; ikinci dokunuş kaldırır', async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, data: {} });
    const { user } = renderWithToasts(<SlotPicker list={slotList()} request={request} />);
    await user.click(screen.getByRole('radio', { name: '11:00 saatini seç' }));
    const staj = screen.getByRole('button', { name: 'Staj' });
    await user.click(screen.getByRole('button', { name: 'CV' }));
    await user.click(staj);
    expect(staj).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'CV' })).toHaveAttribute('aria-pressed', 'false');
    const note = screen.getByLabelText(/Mentora not/);
    expect(note).toHaveAccessibleDescription(/0 \/ 489 karakter/);
    fireEvent.change(note, { target: { value: 'a'.repeat(490) } });
    await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
    expect(request).not.toHaveBeenCalled();
    expect(note).toHaveAccessibleDescription(/En fazla 489 karakter yaz/);
    fireEvent.change(note, { target: { value: 'Dönemi sormak istiyorum' } });
    await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
    expect(request).toHaveBeenLastCalledWith(
      expect.objectContaining({ note: 'Konu: Staj\nDönemi sormak istiyorum' }),
    );
  });

  it('yalnız konu seçilince not tek satırdır; konu kaldırılınca not gitmez', async () => {
    const request = vi.fn().mockResolvedValue({ ok: false, errorCode: 'SERVER_UNEXPECTED' });
    const { user } = renderWithToasts(<SlotPicker list={slotList()} request={request} />);
    await user.click(screen.getByRole('radio', { name: '11:00 saatini seç' }));
    const topic = screen.getByRole('button', { name: 'Mülakat' });
    await user.click(topic);
    await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ note: 'Konu: Mülakat' }));
    await user.click(topic);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'İsteği gönder' })).toBeEnabled(),
    );
    await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
    expect(request.mock.calls[1]![0]).not.toHaveProperty('note');
  });

  it('açık talep varsa form yerinde kalır ve randevulara bağlantı verilir', async () => {
    const request = vi
      .fn()
      .mockResolvedValue({ ok: false, errorCode: 'APPOINTMENT_OPEN_REQUEST_EXISTS' });
    const { user } = renderWithToasts(<SlotPicker list={slotList()} request={request} />);
    await user.click(screen.getByRole('radio', { name: '11:00 saatini seç' }));
    await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
    expect(await screen.findByRole('link', { name: 'Randevularıma git' })).toHaveAttribute(
      'href',
      '/randevular',
    );
    expect(screen.getByRole('button', { name: 'İsteği gönder' })).toBeInTheDocument();
  });

  it.each([null, 'DIRECT'] as const)(
    'başarı ekranında mesaj bağlantısı yalnız izin varsa görünür (%s)',
    async (messageMode) => {
      const request = vi.fn().mockResolvedValue({ ok: true, data: {} });
      const { user } = renderWithToasts(
        <SlotPicker list={slotList()} request={request} messageMode={messageMode} />,
      );
      await user.click(screen.getByRole('radio', { name: '11:00 saatini seç' }));
      await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
      expect(await screen.findByText(/onaylayınca bildirim ve e-posta alırsın/)).toBeVisible();
      const link = screen.queryByRole('link', { name: 'Mesaj gönder' });
      if (messageMode) expect(link).toHaveAttribute('href', '/mesajlar/yeni?kime=m1');
      else expect(link).toBeNull();
    },
  );

  describe('karttan gelen ön seçim', () => {
    const checkedTimes = () =>
      screen
        .getAllByRole('radio', { name: /saatini seç/ })
        .filter((radio) => (radio as HTMLInputElement).checked)
        .map((radio) => radio.getAttribute('value'));
    const gone = 'Gördüğün saat artık açık değil, başka bir saat seç.';

    it('listedeki saat günüyle birlikte seçili gelir, görünür alana kaydırılır ve tek dokunuşla gider', async () => {
      const scrolled: string[] = [];
      HTMLElement.prototype.scrollIntoView = function () {
        scrolled.push(this.querySelector('input')!.value);
      };
      try {
        const request = vi.fn().mockResolvedValue({ ok: true, data: {} });
        const { user } = renderWithToasts(
          <SlotPicker
            list={slotList()}
            request={request}
            preset={{ startsAt: '2026-11-13T07:00:00.000Z' }}
          />,
        );
        expect(checkedTimes()).toEqual(['2026-11-13T07:00:00.000Z']);
        expect(screen.getByRole('radio', { name: /13 Kas/ })).toBeChecked();
        expect(screen.getByText('13 Kasım Cuma · 10:00 · Çevrimiçi')).toBeInTheDocument();
        expect(screen.queryByText(gone)).not.toBeInTheDocument();
        expect(scrolled).toEqual(['2026-11-13', '2026-11-13T07:00:00.000Z']);
        await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
        expect(request).toHaveBeenCalledWith({
          mentorId: 'm1',
          startsAt: new Date('2026-11-13T07:00:00Z'),
          mode: 'ONLINE',
        });
      } finally {
        delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
      }
    });

    it('listede olmayan saat seçilmez, satır çıkar; kullanıcı saat seçince satır kalkar', async () => {
      const request = vi.fn().mockResolvedValue({ ok: true, data: {} });
      const { user } = renderWithToasts(
        <SlotPicker
          list={slotList()}
          request={request}
          preset={{ startsAt: '2026-11-12T09:00:00.000Z' }}
        />,
      );
      expect(screen.getByText(gone)).toHaveAttribute('role', 'status');
      expect(checkedTimes()).toEqual([]);
      await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
      expect(request).not.toHaveBeenCalled();
      await user.click(screen.getByRole('radio', { name: '11:00 saatini seç' }));
      expect(screen.queryByText(gone)).not.toBeInTheDocument();
    });

    it('süzgeçteki biçim o saatte sunuluyorsa seçilir, sunulmuyorsa seçilmez', async () => {
      const request = vi.fn().mockResolvedValue({ ok: true, data: {} });
      const first = renderWithToasts(
        <SlotPicker
          list={slotList()}
          request={request}
          preset={{ startsAt: '2026-11-12T07:00:00.000Z', mode: 'IN_PERSON' }}
        />,
      );
      expect(screen.getByRole('radio', { name: 'Yüz yüze' })).toBeChecked();
      first.unmount();
      const { user } = renderWithToasts(
        <SlotPicker
          list={slotList()}
          request={request}
          preset={{ startsAt: '2026-11-12T08:00:00.000Z', mode: 'IN_PERSON' }}
        />,
      );
      expect(screen.queryByRole('radio', { name: 'Yüz yüze' })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
      expect(request).toHaveBeenCalledWith(expect.objectContaining({ mode: 'ONLINE' }));
    });

    // 10.00 yalnız çevrimiçi, 10.30 iki biçime açık (inceleme 659).
    const mixed = () => {
      const at = (time: string, modes: Array<'ONLINE' | 'IN_PERSON'>) => ({
        startsAt: new Date(`2026-11-12T${time}:00Z`),
        endsAt: new Date(new Date(`2026-11-12T${time}:00Z`).getTime() + 30 * 60_000),
        modes,
      });
      return slotList({
        slots: [
          at('07:00', ['ONLINE']),
          at('07:30', ['ONLINE', 'IN_PERSON']),
          at('08:00', ['ONLINE', 'IN_PERSON']),
        ],
      });
    };

    it.each([
      ['o biçimi sunmayan saatle', '2026-11-12T07:00:00.000Z'],
      ['listeden kalkmış saatle', '2026-11-12T09:00:00.000Z'],
      ['saatsiz (bozuk saat)', undefined],
      ['o biçimi sunan saatle', '2026-11-12T08:00:00.000Z'],
    ])('biçim ipucu %s geldiğinde elle seçilen saate taşınmaz', async (_, startsAt) => {
      const request = vi.fn().mockResolvedValue({ ok: true, data: {} });
      const { user } = renderWithToasts(
        <SlotPicker
          list={mixed()}
          request={request}
          preset={{ ...(startsAt ? { startsAt } : {}), mode: 'IN_PERSON' }}
        />,
      );
      await user.click(screen.getByRole('radio', { name: '10:30 saatini seç' }));
      expect(screen.getByRole('radio', { name: 'Çevrimiçi' })).toBeChecked();
      await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
      expect(request).toHaveBeenCalledWith(expect.objectContaining({ mode: 'ONLINE' }));
    });

    it('elle seçilen biçim başka saat seçilince korunur', async () => {
      const request = vi.fn().mockResolvedValue({ ok: true, data: {} });
      const { user } = renderWithToasts(<SlotPicker list={mixed()} request={request} />);
      await user.click(screen.getByRole('radio', { name: '10:30 saatini seç' }));
      await user.click(screen.getByRole('radio', { name: 'Yüz yüze' }));
      await user.click(screen.getByRole('radio', { name: '11:00 saatini seç' }));
      expect(screen.getByRole('radio', { name: 'Yüz yüze' })).toBeChecked();
    });

    it('görülen saat de diğerleri de dolmuşsa boş durum bunu söyler ve "Mentor bul" kalır', () => {
      const empty = slotList({ slots: [] });
      const first = renderWithToasts(
        <SlotPicker
          list={empty}
          request={vi.fn()}
          preset={{ startsAt: '2026-11-12T07:00:00.000Z' }}
        />,
      );
      expect(screen.getByText('Gördüğün saat artık açık değil.')).toHaveAttribute('role', 'status');
      expect(screen.getByRole('link', { name: 'Mentor bul' })).toBeInTheDocument();
      first.unmount();
      renderWithToasts(<SlotPicker list={empty} request={vi.fn()} preset={{}} />);
      expect(screen.queryByText(/Gördüğün saat/)).not.toBeInTheDocument();
    });

    it('ipucu yoksa hiçbir saat seçili gelmez ve satır yazılmaz', () => {
      renderWithToasts(<SlotPicker list={slotList()} request={vi.fn()} preset={{}} />);
      expect(checkedTimes()).toEqual([]);
      expect(screen.queryByText(gone)).not.toBeInTheDocument();
    });
  });

  it('gün değişince saatler değişir ve seçim sıfırlanır', async () => {
    const { user } = renderWithToasts(<SlotPicker list={slotList()} request={vi.fn()} />);
    expect(screen.getAllByRole('radio', { name: /saatini seç/ })).toHaveLength(2);
    const days = screen
      .getAllByRole('radio')
      .filter((radio) => !/saatini seç/.test(radio.getAttribute('aria-label') ?? ''));
    await user.click(days[1]!);
    expect(screen.getAllByRole('radio', { name: /saatini seç/ })).toHaveLength(1);
  });

  it('sunucu SLOT_TAKEN dönerse katalog metniyle gösterir', async () => {
    const request = vi.fn().mockResolvedValue({ ok: false, errorCode: 'APPOINTMENT_SLOT_TAKEN' });
    const { user } = renderWithToasts(<SlotPicker list={slotList()} request={request} />);
    await user.click(screen.getByRole('radio', { name: '11:00 saatini seç' }));
    await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
    expect(await screen.findByText(/başkası tarafından alındı/)).toBeInTheDocument();
  });

  it.each([
    ['PAUSED', /ara vermiş/],
    ['CAPACITY_FULL', /kapasitesi dolu/],
    ['NO_AVAILABILITY', /henüz müsait saat eklememiş/],
  ] as const)('mentor talep almıyorsa (%s) sebebi yazılır, form çizilmez', (reason, text) => {
    renderWithToasts(
      <SlotPicker list={slotList({ slots: [], unavailableReason: reason })} request={vi.fn()} />,
    );
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'İsteği gönder' })).not.toBeInTheDocument();
  });

  it.each([
    ['REQUEST', 'Mesaj isteği gönder'],
    ['EXISTING', 'Mesaj gönder'],
  ] as const)('boş durumda yazılabiliyorsa birincil eylem mesajdır (%s)', (messageMode, label) => {
    renderWithToasts(
      <SlotPicker
        list={slotList({ slots: [], unavailableReason: 'NO_AVAILABILITY' })}
        request={vi.fn()}
        messageMode={messageMode}
      />,
    );
    const links = screen.getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([label, 'Mentor bul']);
    expect(links[0]).toHaveAttribute('href', '/mesajlar/yeni?kime=m1');
  });

  it('boş durumda yazılamıyorsa tek eylem "Mentor bul"dur ve mentor listesine gider', () => {
    renderWithToasts(
      <SlotPicker
        list={slotList({ slots: [], unavailableReason: 'NO_AVAILABILITY' })}
        request={vi.fn()}
      />,
    );
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent('Mentor bul');
    expect(links[0]).toHaveAttribute('href', '/mentorlar');
  });

  it('müsait saat kalmadıysa da aynı sıcak boş durum ve tek eylem görünür', () => {
    renderWithToasts(
      <SlotPicker list={slotList({ slots: [], unavailableReason: null })} request={vi.fn()} />,
    );
    expect(screen.getByText(/Önümüzdeki 3 hafta için müsait saat yok/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mentor bul' })).toHaveAttribute('href', '/mentorlar');
  });
});

const settingsView = (over: Partial<MentorSettingsView> = {}): MentorSettingsView => ({
  eligible: true,
  studentMentor: false,
  openAppointments: 0,
  settings: {
    monthlyCapacity: 6,
    sessionMinutes: 30,
    meetingModes: ['ONLINE'],
    inPersonNote: null,
    isActive: true,
    pausedUntil: null,
  },
  rules: [{ weekday: 2, startMinute: 600, endMinute: 720, mode: null }],
  ...over,
});
const settingsActions = () => ({
  saveSettings: vi.fn().mockResolvedValue({ ok: true, data: {} }),
  saveAvailability: vi.fn().mockResolvedValue({ ok: true, data: {} }),
  setPause: vi.fn().mockResolvedValue({ ok: true, data: {} }),
  setActive: vi.fn().mockResolvedValue({ ok: true, data: {} }),
});

describe('mentor ayarları', () => {
  it('öğrenci mentor: bırak/dön düğmesi vardır, "listede görün" anahtarı yoktur; bırakınca yalnız isActive gider', async () => {
    const actions = settingsActions();
    const { user } = renderUi(
      <MentorSettings
        initial={settingsView({ studentMentor: true, openAppointments: 2 })}
        actions={actions}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Öğrenci mentorsun' })).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Mentor listesinde görün' })).toBeNull();
    // Bekleyen/onaylı randevular iptal olmaz uyarısı sayıyla gösterilir.
    expect(screen.getByText(/2 randevun var.*iptal olmaz/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mentorluğu bırak' }));
    expect(actions.setActive).toHaveBeenCalledWith({ isActive: false });
    expect(actions.saveSettings).not.toHaveBeenCalled();
    expect(await screen.findByRole('heading', { name: 'Mentorluğu bıraktın' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mentorluğa dön' }));
    expect(actions.setActive).toHaveBeenLastCalledWith({ isActive: true });
    expect(await screen.findByRole('heading', { name: 'Öğrenci mentorsun' })).toBeInTheDocument();
  });

  it('öğrenci mentor müsaitlik kuralı yoksa listelenmek için saat eklemesi gerektiğini görür', () => {
    renderUi(
      <MentorSettings
        initial={settingsView({ studentMentor: true, rules: [] })}
        actions={settingsActions()}
      />,
    );
    expect(screen.getByText(/en az bir müsait saat ekle/)).toBeInTheDocument();
  });

  it('mezun mentorda bırak/dön bölümü yok, eski anahtar duruyor', () => {
    renderUi(<MentorSettings initial={settingsView()} actions={settingsActions()} />);
    expect(screen.queryByRole('button', { name: 'Mentorluğu bırak' })).toBeNull();
    expect(screen.getByRole('switch', { name: /Mentor listesinde görün/ })).toBeInTheDocument();
  });

  it('üç bölümün kaydı açık adlandırılır ve her düğme yalnız kendi bölümünü kaydeder', async () => {
    const actions = settingsActions();
    const { user } = renderUi(<MentorSettings initial={settingsView()} actions={actions} />);
    const general = screen.getByRole('button', { name: 'Genel ayarları kaydet' });
    const pause = screen.getByRole('button', { name: 'Ara verme durumunu kaydet' });
    const weekly = screen.getByRole('button', { name: 'Haftalık saatleri kaydet' });
    expect(general).toHaveClass('bg-primary');
    expect(pause).toHaveClass('bg-primary');
    expect(weekly).toHaveClass('bg-primary');
    await user.click(general);
    expect(actions.saveSettings).toHaveBeenCalledTimes(1);
    expect(actions.setPause).not.toHaveBeenCalled();
    expect(actions.saveAvailability).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Genel ayarları kaydet' })).toBeEnabled(),
    );
    await user.click(screen.getByRole('button', { name: 'Ara verme durumunu kaydet' }));
    expect(actions.setPause).toHaveBeenCalledWith({ pausedUntil: null });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Ara verme durumunu kaydet' })).toBeEnabled(),
    );
    await user.click(screen.getByRole('button', { name: 'Haftalık saatleri kaydet' }));
    expect(actions.saveAvailability).toHaveBeenCalledTimes(1);
    expect(actions.saveSettings).toHaveBeenCalledTimes(1);
    expect(actions.setPause).toHaveBeenCalledTimes(1);
  });
  it('uygun olmayan kullanıcıya sebep gösterilir', () => {
    renderUi(
      <MentorSettings
        initial={settingsView({ eligible: false, settings: null, rules: [] })}
        actions={settingsActions()}
      />,
    );
    expect(screen.getByText('Mentor olmak için henüz uygun değilsin')).toBeInTheDocument();
  });

  it('haftalık müsaitlik gün listesidir: her gün için anahtar; açık günün aralıkları görünür', () => {
    renderUi(<MentorSettings initial={settingsView()} actions={settingsActions()} />);
    expect(screen.getAllByRole('switch', { name: /günü müsait/ })).toHaveLength(7);
    expect(screen.getByRole('switch', { name: 'Salı günü müsait' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Pazartesi günü müsait' })).not.toBeChecked();
    expect(screen.getByDisplayValue('10:00')).toBeInTheDocument();
  });

  it('aralık alanları ve düğmeleri ekran okuyucuya hangi güne ve hangi aralığa ait olduğunu söyler', () => {
    renderUi(
      <MentorSettings
        initial={settingsView({
          rules: [
            { weekday: 1, startMinute: 540, endMinute: 720, mode: null },
            { weekday: 1, startMinute: 780, endMinute: 1020, mode: null },
            { weekday: 2, startMinute: 600, endMinute: 720, mode: null },
          ],
        })}
        actions={settingsActions()}
      />,
    );
    const first = screen.getByRole('group', { name: 'Pazartesi, 1. aralık' });
    expect(within(first).getByLabelText('Başlangıç')).toHaveValue('09:00');
    expect(
      within(first).getByRole('button', { name: 'Aralığı sil, Pazartesi 09:00–12:00' }),
    ).toBeInTheDocument();
    const second = screen.getByRole('group', { name: 'Pazartesi, 2. aralık' });
    expect(within(second).getByLabelText('Bitiş')).toHaveValue('17:00');
    expect(screen.getByRole('group', { name: 'Salı, 1. aralık' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Saat aralığı ekle, Salı' })).toBeInTheDocument();
    // Görünen ad etiketin başında kalır (WCAG 2.5.3).
    for (const button of screen.getAllByRole('button', { name: /^Aralığı sil/ }))
      expect(button).toHaveTextContent('Aralığı sil');
  });

  it('günü açıp aralık ekleyip kaydeder: dakikalar sözleşme biçiminde gider', async () => {
    const actions = settingsActions();
    const { user } = renderUi(
      <MentorSettings initial={settingsView({ rules: [] })} actions={actions} />,
    );
    await user.click(screen.getByRole('switch', { name: 'Pazartesi günü müsait' }));
    await user.click(screen.getByRole('button', { name: 'Haftalık saatleri kaydet' }));
    expect(actions.saveAvailability).toHaveBeenCalledWith({
      rules: [{ weekday: 1, startMinute: 540, endMinute: 720, mode: null }],
    });
    expect(await screen.findByText('Kaydedildi.')).toBeInTheDocument();
  });

  it('başarı iletisi sonraki doğrulama hatasında bayat kalmaz', async () => {
    const actions = settingsActions();
    const { user } = renderUi(<MentorSettings initial={settingsView()} actions={actions} />);
    await user.click(screen.getByRole('button', { name: 'Genel ayarları kaydet' }));
    expect(await screen.findByText('Kaydedildi.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText(/Aylık görüşme kapasitesi/));
    await user.type(screen.getByLabelText(/Aylık görüşme kapasitesi/), '99');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Genel ayarları kaydet' })).toBeEnabled(),
    );
    await user.click(screen.getByRole('button', { name: 'Genel ayarları kaydet' }));
    expect(screen.getByText('1 ile 40 arasında bir sayı gir.')).toBeInTheDocument();
    expect(screen.queryByText('Kaydedildi.')).toBeNull();
  });

  it('başarı iletisi ara verme doğrulama hatasında da bayat kalmaz', async () => {
    const actions = settingsActions();
    const { user } = renderUi(<MentorSettings initial={settingsView()} actions={actions} />);
    await user.click(screen.getByRole('button', { name: 'Haftalık saatleri kaydet' }));
    expect(await screen.findByText('Kaydedildi.')).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: /Müsait değilim/ }));
    await user.click(screen.getByRole('button', { name: 'Ara verme durumunu kaydet' }));
    expect(actions.setPause).not.toHaveBeenCalled();
    expect(screen.queryByText('Kaydedildi.')).toBeNull();
  });

  it('başarı iletisi haftalık saatlerde sonraki doğrulama hatasında da bayat kalmaz', async () => {
    const actions = settingsActions();
    const { user } = renderUi(<MentorSettings initial={settingsView()} actions={actions} />);
    await user.click(screen.getByRole('button', { name: 'Haftalık saatleri kaydet' }));
    expect(await screen.findByText('Kaydedildi.')).toBeInTheDocument();
    const tuesday = screen.getByRole('switch', { name: 'Salı günü müsait' }).closest('li')!;
    const end = within(tuesday).getByLabelText('Bitiş');
    await user.clear(end);
    await user.type(end, '08:00');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Haftalık saatleri kaydet' })).toBeEnabled(),
    );
    await user.click(screen.getByRole('button', { name: 'Haftalık saatleri kaydet' }));
    expect(
      within(tuesday).getByText(/Bitiş, başlangıçtan sonra olmalı\. Gece yarısını geçen/),
    ).toBeInTheDocument();
    expect(screen.queryByText('Kaydedildi.')).toBeNull();
    expect(actions.saveAvailability).toHaveBeenCalledTimes(1);
  });

  it('çakışan ve ters aralık sunucuya gitmeden alan hatası verir', async () => {
    const actions = settingsActions();
    const { user } = renderUi(
      <MentorSettings
        initial={settingsView({
          rules: [{ weekday: 1, startMinute: 540, endMinute: 720, mode: null }],
        })}
        actions={actions}
      />,
    );
    const monday = screen.getByRole('switch', { name: 'Pazartesi günü müsait' }).closest('li')!;
    await user.click(within(monday).getByRole('button', { name: 'Saat aralığı ekle, Pazartesi' })); // 13:00–17:00
    const starts = within(monday).getAllByLabelText('Başlangıç');
    await user.clear(starts[1]!);
    await user.type(starts[1]!, '11:00');
    await user.click(screen.getByRole('button', { name: 'Haftalık saatleri kaydet' }));
    expect(actions.saveAvailability).not.toHaveBeenCalled();
    expect(within(monday).getByText('Aynı gündeki aralıklar çakışamaz.')).toBeInTheDocument();
    expect(starts[1]).toHaveFocus();
    expect(starts[1]).toBeInvalid();
    expect(starts[1]).toHaveAccessibleDescription(/aralıklar çakışamaz/);
    const ends = within(monday).getAllByLabelText('Bitiş');
    await user.clear(ends[0]!);
    await user.type(ends[0]!, '08:00');
    await user.click(screen.getByRole('button', { name: 'Haftalık saatleri kaydet' }));
    expect(
      within(monday).getByText(/Bitiş, başlangıçtan sonra olmalı\. Gece yarısını geçen/),
    ).toBeInTheDocument();
    expect(ends[0]).toHaveFocus();
    expect(ends[0]).toBeInvalid();
    expect(ends[0]).toHaveAccessibleDescription(/Gece yarısını geçen saatler için iki aralık ekle/);
    expect(starts[0]).not.toBeInvalid();
  });

  it('Başlangıç ve Bitiş değişince yalnız değişen alanın hatası temizlenir', async () => {
    const actions = settingsActions();
    const { user } = renderUi(
      <MentorSettings
        initial={settingsView({
          rules: [
            { weekday: 1, startMinute: 540, endMinute: 720, mode: null },
            { weekday: 2, startMinute: 540, endMinute: 720, mode: null },
          ],
        })}
        actions={actions}
      />,
    );
    const monday = screen.getByRole('group', { name: 'Pazartesi, 1. aralık' });
    const tuesday = screen.getByRole('group', { name: 'Salı, 1. aralık' });
    const start = within(monday).getByLabelText('Başlangıç');
    const end = within(tuesday).getByLabelText('Bitiş');
    fireEvent.change(start, { target: { value: '' } });
    fireEvent.change(end, { target: { value: '08:00' } });
    await user.click(screen.getByRole('button', { name: 'Haftalık saatleri kaydet' }));
    expect(start).toBeInvalid();
    expect(end).toBeInvalid();
    expect(within(monday).getByText('Saatleri 5 dakikalık adımlarla gir.')).toBeInTheDocument();
    expect(within(tuesday).getByText(/Bitiş, başlangıçtan sonra olmalı/)).toBeInTheDocument();
    fireEvent.change(start, { target: { value: '10:00' } });
    expect(start).not.toHaveAttribute('aria-invalid', 'true');
    expect(end).toBeInvalid();
    fireEvent.change(end, { target: { value: '10:00' } });
    expect(end).not.toHaveAttribute('aria-invalid', 'true');
    expect(within(monday).queryByText('Saatleri 5 dakikalık adımlarla gir.')).toBeNull();
    expect(within(tuesday).queryByText(/Bitiş, başlangıçtan sonra olmalı/)).toBeNull();
    expect(actions.saveAvailability).not.toHaveBeenCalled();
  });

  it('yüz yüze seçilince yer notu zorunlu; geçersiz kapasite alan hatası verir', async () => {
    const actions = settingsActions();
    const { user } = renderUi(<MentorSettings initial={settingsView()} actions={actions} />);
    await user.click(screen.getByRole('checkbox', { name: 'Yüz yüze' }));
    await user.click(screen.getByRole('button', { name: 'Genel ayarları kaydet' }));
    expect(actions.saveSettings).not.toHaveBeenCalled();
    expect(screen.getByText('Yüz yüze için yer notu yaz.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Yüz yüze görüşme yeri/)).toHaveFocus();
    expect(screen.getByLabelText(/Yüz yüze görüşme yeri/)).toBeInvalid();
    const locationNote = screen.getByLabelText(/Yüz yüze görüşme yeri/);
    expect(locationNote).not.toHaveAttribute('maxlength');
    fireEvent.change(locationNote, { target: { value: 'İ'.repeat(301) } });
    await user.click(screen.getByRole('button', { name: 'Genel ayarları kaydet' }));
    expect(locationNote).toHaveValue('İ'.repeat(301));
    expect(locationNote).toHaveFocus();
    expect(locationNote).toHaveAccessibleDescription(/en fazla 300/);
    await user.clear(locationNote);
    await user.type(screen.getByLabelText(/Yüz yüze görüşme yeri/), 'Kampüs kafe');
    await user.clear(screen.getByLabelText(/Aylık görüşme kapasitesi/));
    await user.type(screen.getByLabelText(/Aylık görüşme kapasitesi/), '99');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Genel ayarları kaydet' })).toBeEnabled(),
    );
    await user.click(screen.getByRole('button', { name: 'Genel ayarları kaydet' }));
    expect(screen.getByText('1 ile 40 arasında bir sayı gir.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Aylık görüşme kapasitesi/)).toHaveFocus();
    await user.clear(screen.getByLabelText(/Aylık görüşme kapasitesi/));
    await user.type(screen.getByLabelText(/Aylık görüşme kapasitesi/), '5');
    await user.click(screen.getByRole('button', { name: 'Genel ayarları kaydet' }));
    expect(actions.saveSettings).toHaveBeenCalledWith({
      monthlyCapacity: 5,
      sessionMinutes: 30,
      meetingModes: ['ONLINE', 'IN_PERSON'],
      inPersonNote: 'Kampüs kafe',
      isActive: true,
      companyRankingVisible: true,
    });
  });

  it('mentor firma sıralamasındaki görünürlüğünü kapatıp kaydedebilir', async () => {
    const actions = settingsActions();
    const { user } = renderUi(<MentorSettings initial={settingsView()} actions={actions} />);
    await user.click(screen.getByRole('switch', { name: /Firmalar beni sıralamada görebilsin/ }));
    await user.click(screen.getByRole('button', { name: 'Genel ayarları kaydet' }));
    expect(actions.saveSettings).toHaveBeenCalledWith(
      expect.objectContaining({ companyRankingVisible: false }),
    );
  });

  it('kapasitede fazla basamak veya harf sessizce değiştirilip kaydedilmez', async () => {
    const actions = settingsActions();
    const { user } = renderUi(<MentorSettings initial={settingsView()} actions={actions} />);
    const capacity = screen.getByLabelText(/Aylık görüşme kapasitesi/);
    const save = screen.getByRole('button', { name: 'Genel ayarları kaydet' });
    for (const value of ['100', '4a']) {
      await user.clear(capacity);
      await user.type(capacity, value);
      await user.click(save);
      expect(actions.saveSettings).not.toHaveBeenCalled();
      expect(capacity).toHaveValue(value);
      expect(capacity).toBeInvalid();
      expect(capacity).toHaveFocus();
    }
  });

  it('sunucu kapasite alanını reddederse değer ve alan odağı korunur', async () => {
    const actions = settingsActions();
    vi.mocked(actions.saveSettings).mockResolvedValue({
      ok: false,
      errorCode: 'VALIDATION_INVALID',
      fieldErrors: { monthlyCapacity: 'VALIDATION_INVALID' },
    });
    const { user } = renderUi(<MentorSettings initial={settingsView()} actions={actions} />);
    const capacity = screen.getByLabelText(/Aylık görüşme kapasitesi/);
    await user.click(screen.getByRole('button', { name: 'Genel ayarları kaydet' }));
    await waitFor(() => expect(capacity).toHaveFocus());
    expect(capacity).toHaveValue('6');
    expect(capacity).toBeInvalid();
    expect(capacity).toHaveAccessibleDescription(/1 ile 40/);
  });

  it('müsait değilim: tarih seçilmeden kaydedilmez; açıkken tarih, kapatınca null gider', async () => {
    const actions = settingsActions();
    const { user } = renderUi(<MentorSettings initial={settingsView()} actions={actions} />);
    await user.click(screen.getAllByRole('switch', { name: /Müsait değilim/ })[0]!);
    await user.click(screen.getByRole('button', { name: 'Ara verme durumunu kaydet' }));
    expect(actions.setPause).not.toHaveBeenCalled();
    expect(screen.getByText('Geçerli bir tarih seç.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Şu tarihe kadar/), '2026-12-01');
    await user.click(screen.getByRole('button', { name: 'Ara verme durumunu kaydet' }));
    expect(actions.setPause).toHaveBeenCalledWith({
      pausedUntil: new Date('2026-12-01T23:59:00+03:00'),
    });
  });
});

/** Şimdiden `days` gün sonrasına 30 dakikalık randevu zamanı (yaklaşan/geçmiş ayrımı saate bağlıdır). */
const inDays = (days: number) => {
  const startsAt = new Date(Date.now() + days * 86_400_000);
  return { startsAt, endsAt: new Date(startsAt.getTime() + 30 * 60_000) };
};

type DetailAppointment = AppointmentView & { checkedAt: Date };

const view = (
  over: Partial<DetailAppointment> = {},
  actionOver: Partial<AppointmentView['actions']> = {},
): DetailAppointment => ({
  id: 'a1',
  status: 'REQUESTED',
  role: 'MENTOR',
  counterpart: { userId: 'u2', displayName: 'Deniz Aksoy' },
  startsAt: new Date('2026-11-12T07:00:00Z'),
  endsAt: new Date('2026-11-12T07:30:00Z'),
  checkedAt: new Date('2026-11-12T07:05:00Z'),
  mode: 'ONLINE',
  note: 'Staj hakkında soru',
  location: null,
  meetUrl: null,
  linkNeeded: false,
  expiresAt: new Date('2026-11-10T07:00:00Z'),
  decidedAt: null,
  cancelledBy: null,
  cancelReason: null,
  createdAt: new Date('2026-11-07T07:00:00Z'),
  actions: {
    canConfirm: true,
    confirmBlockedReason: null,
    canDecline: true,
    canCancel: false,
    canSetLink: false,
    canDownloadIcs: false,
    ...actionOver,
  },
  ...over,
});
const detailActions = () => ({
  respond: vi.fn().mockResolvedValue({ ok: true, data: {} }),
  cancel: vi.fn().mockResolvedValue({ ok: true, data: {} }),
  setMeetLink: vi.fn().mockResolvedValue({ ok: true, data: {} }),
});

/** Çizelge satırının okunan metni (baştaki işaret rakamı aria-hidden'dır, atılır). */
const stepText = (item: HTMLElement) => item.textContent!.replace(/^\d+/, '');

describe('randevu detayı', () => {
  it('"İşlem kaydedildi." sonraki pencere açılınca bayat kalmaz', async () => {
    const { user } = renderUi(<AppointmentDetail appointment={view()} actions={detailActions()} />);
    await user.click(screen.getByRole('button', { name: 'Onayla' }));
    expect(await screen.findByText('İşlem kaydedildi.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Reddet' }));
    expect(await screen.findByRole('dialog')).toBeVisible();
    expect(screen.queryByText('İşlem kaydedildi.')).toBeNull();
  });

  it('önceki hata, yeni pencere açılınca silinir', async () => {
    const actions = detailActions();
    actions.respond.mockResolvedValueOnce({ ok: false, errorCode: 'SERVER_UNEXPECTED' });
    const { user } = renderUi(<AppointmentDetail appointment={view()} actions={actions} />);
    await user.click(screen.getByRole('button', { name: 'Onayla' }));
    expect(await screen.findByText(/Beklenmeyen bir sorun/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Reddet' }));
    expect(await screen.findByRole('dialog')).toBeVisible();
    expect(screen.queryByText(/Beklenmeyen bir sorun/)).toBeNull();
  });

  it('biten onaylı görüşmede form birincil, yeniden istek ikincil ve ikisi alt çubuktadır', () => {
    renderUi(
      <AppointmentDetail
        appointment={view(
          {
            status: 'CONFIRMED',
            role: 'MENTEE',
            meetUrl: 'https://meet.example.com/feedback',
            checkedAt: new Date('2026-11-12T08:30:00Z'),
          },
          { canConfirm: false, canDecline: false, canCancel: false, canDownloadIcs: true },
        )}
        feedbackAvailable
        canRequestAgain
        actions={detailActions()}
      />,
    );
    const form = screen.getByRole('link', { name: 'Formu doldur' });
    const again = screen.getByRole('link', { name: 'Yeni randevu iste' });
    expect(form).toHaveClass('bg-primary');
    expect(again).not.toHaveClass('bg-primary');
    expect(form.closest('[data-action-bar]')).toContainElement(again);
    expect(screen.queryByRole('link', { name: 'Görüşmeye katıl' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Görüşme bitti' })).toBeVisible();
    expect(screen.getByRole('list', { name: 'Randevu yolu' })).toHaveTextContent(
      'Görüşme (tamamlandı)',
    );
  });

  it.each([
    { time: '06:55:00.000', joins: true },
    { time: '07:00:00.000', joins: true },
    { time: '07:15:00.000', joins: true },
    { time: '07:30:00.000', joins: true },
    { time: '07:30:00.001', joins: false },
  ])('katıl eylemi onaydan görüşmenin bitişine kadar görünür ($time)', ({ time, joins }) => {
    renderUi(
      <AppointmentDetail
        appointment={view(
          {
            status: 'CONFIRMED',
            meetUrl: 'https://meet.example.com/feedback',
            checkedAt: new Date(`2026-11-12T${time}Z`),
          },
          { canConfirm: false, canDecline: false },
        )}
        actions={detailActions()}
      />,
    );
    expect(Boolean(screen.queryByRole('link', { name: 'Görüşmeye katıl' }))).toBe(joins);
  });

  it('biten çevrimiçi görüşmede bağlantı bölümü tamamen kalkar', () => {
    renderUi(
      <AppointmentDetail
        appointment={view(
          { status: 'CONFIRMED', checkedAt: new Date('2026-11-12T07:30:00.001Z') },
          { canConfirm: false, canDecline: false },
        )}
        actions={detailActions()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Görüşme bitti' })).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Görüşme bağlantısı' })).toBeNull();
  });

  it('açık ayrıntı başlangıçta değil, bitiş anı geçince yenilenir', () => {
    vi.useFakeTimers();
    try {
      renderUi(
        <AppointmentDetail
          appointment={view(
            { status: 'CONFIRMED', checkedAt: new Date('2026-11-12T06:59:59.900Z') },
            { canConfirm: false, canDecline: false },
          )}
          actions={detailActions()}
        />,
      );

      act(() => vi.advanceTimersByTime(30 * 60_000 + 100));
      expect(router.refresh).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(1));
      expect(router.refresh).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('bitmiş görüşmede mentorun formu alt eylem çubuğundadır', () => {
    renderUi(
      <AppointmentDetail
        appointment={view(
          { status: 'CONFIRMED', role: 'MENTOR', checkedAt: new Date('2026-11-12T08:30:00Z') },
          { canConfirm: false, canDecline: false },
        )}
        actions={detailActions()}
        feedbackAvailable
      />,
    );

    const form = screen.getByRole('link', { name: 'Formu doldur' });
    expect(form.closest('[data-action-bar]')).not.toBeNull();
    expect(screen.queryByRole('link', { name: 'Yeni randevu iste' })).toBeNull();
  });

  it('bitmiş görüşmede ilk saatin beklemesi ile gönderilmiş yanıt birbirinden ayrılır', () => {
    const appointment = view(
      {
        status: 'CONFIRMED',
        checkedAt: new Date('2026-11-12T07:35:00Z'),
      },
      { canConfirm: false, canDecline: false },
    );
    const { rerender } = renderUi(
      <AppointmentDetail appointment={appointment} actions={detailActions()} feedbackNotReady />,
    );
    expect(screen.getByText('Form, görüşme bittikten bir saat sonra açılır.')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Formu doldur' })).toBeNull();
    rerender(
      <AppointmentDetail
        appointment={{ ...appointment, checkedAt: new Date('2026-11-12T09:00:00Z') }}
        actions={detailActions()}
        feedbackSubmitted
      />,
    );
    expect(screen.getByText('Yanıtın kaydedildi. Karşı tarafın yanıtı bekleniyor.')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Formu doldur' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Yeni randevu iste' })).toBeNull();
  });
  it('bekleyen talepte onay çalışır ve sunucu verisi yenilenir', async () => {
    const actions = detailActions();
    const { user } = renderUi(<AppointmentDetail appointment={view()} actions={actions} />);
    expect(screen.getByText('Yanıt bekliyor')).toBeInTheDocument();
    expect(screen.getByText('Staj hakkında soru')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Onayla' }));
    expect(actions.respond).toHaveBeenCalledWith({ decision: 'CONFIRM', appointmentId: 'a1' });
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  });

  it('kapasite doluysa onay düğmesi devre dışı ve sebebi yazar', () => {
    renderUi(
      <AppointmentDetail
        appointment={view({}, { canConfirm: false, confirmBlockedReason: 'CAPACITY_FULL' })}
        actions={detailActions()}
      />,
    );
    const button = screen.getByRole('button', { name: 'Onayla' });
    expect(button).toBeDisabled();
    expect(screen.getByText('Bu ayki kapasiten dolu; onaylayamazsın.')).toBeInTheDocument();
    expect(button).toHaveAccessibleDescription('Bu ayki kapasiten dolu; onaylayamazsın.');
  });

  it('zaman çizelgesi randevunun yolunu gösterir: şu anki adım işaretli, durum metni okunur', () => {
    renderUi(<AppointmentDetail appointment={view()} actions={detailActions()} />);
    const path = screen.getByRole('list', { name: 'Randevu yolu' });
    const items = within(path).getAllByRole('listitem');
    expect(items.map(stepText)).toEqual([
      'Talep (şu an burada)',
      'Mentor onayı (sırada)',
      'Görüşme (sırada)',
      'Geri bildirim (sırada)',
    ]);
    expect(items[0]).toHaveAttribute('aria-current', 'step');
    expect(items.filter((item) => item.hasAttribute('aria-current'))).toHaveLength(1);
    expect(screen.getByText('Bu talebe yanıt vermeni bekliyoruz.')).toBeInTheDocument();
  });

  it('talep eden için çizelge altındaki cümle yanıtın beklendiğini söyler', () => {
    renderUi(
      <AppointmentDetail appointment={view({ role: 'MENTEE' })} actions={detailActions()} />,
    );
    expect(screen.getByText('Talebin mentora iletildi; yanıtını bekliyoruz.')).toBeInTheDocument();
  });

  it('tamamlanan randevuda doldurulacak geri bildirim varsa son adım şu andır ve cümle çağırır', () => {
    renderUi(
      <AppointmentDetail
        appointment={view(
          { status: 'COMPLETED', role: 'MENTEE' },
          { canConfirm: false, canDecline: false },
        )}
        feedbackAvailable
        actions={detailActions()}
      />,
    );
    const items = within(screen.getByRole('list', { name: 'Randevu yolu' })).getAllByRole(
      'listitem',
    );
    expect(stepText(items[3]!)).toBe('Geri bildirim (şu an burada)');
    expect(
      screen.getByText('Görüşme nasıl geçti? Kısa bir geri bildirim bırakabilirsin.'),
    ).toBeInTheDocument();
  });

  it('reddedilen talepte çizelge orada durur, sonraki adımlar gösterilmez', () => {
    renderUi(
      <AppointmentDetail
        appointment={view(
          { status: 'DECLINED', cancelledBy: 'MENTOR' },
          { canConfirm: false, canDecline: false },
        )}
        actions={detailActions()}
      />,
    );
    const path = screen.getByRole('list', { name: 'Randevu yolu' });
    expect(within(path).getAllByRole('listitem').map(stepText)).toEqual([
      'Talep (tamamlandı)',
      'Mentor reddetti (burada durdu)',
    ]);
    expect(within(path).queryByText(/Görüşme/)).not.toBeInTheDocument();
  });

  it('süren çevrimiçi randevuda Meet bağlantısı bilgi kartının üstünde ve takvim ikincildir', () => {
    renderUi(
      <AppointmentDetail
        appointment={view(
          {
            status: 'CONFIRMED',
            meetUrl: 'https://meet.google.com/abc-defg-hij',
            decidedAt: new Date('2026-11-08T07:00:00Z'),
            expiresAt: null,
          },
          { canConfirm: false, canDecline: false, canDownloadIcs: true },
        )}
        actions={detailActions()}
      />,
    );
    const join = screen.getByRole('link', { name: 'Görüşmeye katıl' });
    const when = screen.getByText('Zaman');
    expect(join.compareDocumentPosition(when) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const ics = screen.getByRole('link', { name: 'Takvime ekle (.ics)' });
    expect(join.className).not.toBe(ics.className);
  });

  it('ret penceresi isteğe bağlı gerekçeyle gider', async () => {
    const actions = detailActions();
    const { user } = renderUi(<AppointmentDetail appointment={view()} actions={actions} />);
    await user.click(screen.getByRole('button', { name: 'Reddet' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Ret gerekçesi/), 'Takvimim dolu');
    await user.click(within(dialog).getByRole('button', { name: 'Reddet' }));
    expect(actions.respond).toHaveBeenCalledWith({
      decision: 'DECLINE',
      appointmentId: 'a1',
      reason: 'Takvimim dolu',
    });
  });

  it('ret gerekçesi kesilmez; sınırı aşınca pencerede korunur ve alana odaklanır', async () => {
    const actions = detailActions();
    const { user } = renderUi(<AppointmentDetail appointment={view()} actions={actions} />);
    await user.click(screen.getByRole('button', { name: 'Reddet' }));
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByLabelText(/Ret gerekçesi/);
    const tooLong = 'İ'.repeat(501);
    expect(input).not.toHaveAttribute('maxlength');
    fireEvent.change(input, { target: { value: tooLong } });
    await user.click(within(dialog).getByRole('button', { name: 'Reddet' }));
    expect(input).toHaveValue(tooLong);
    expect(input).toHaveFocus();
    expect(input).toHaveAccessibleDescription(/En az 3, en fazla 500/);
    expect(actions.respond).not.toHaveBeenCalled();
  });

  it('onaylı online randevuda link yoksa mentor elle ekler; http reddedilir, https gider', async () => {
    const actions = detailActions();
    const confirmed = view(
      { status: 'CONFIRMED', linkNeeded: true, expiresAt: null },
      {
        canConfirm: false,
        canDecline: false,
        canCancel: true,
        canSetLink: true,
        canDownloadIcs: true,
      },
    );
    const { user } = renderUi(<AppointmentDetail appointment={confirmed} actions={actions} />);
    expect(screen.getByText(/bağlantısı oluşturulamadı/)).toBeInTheDocument();
    await user.type(
      screen.getByRole('textbox', { name: /Görüşme bağlantısı/ }),
      'http://meet.example.com/abc',
    );
    const addLink = screen.getByRole('button', { name: 'Bağlantıyı ekle' });
    expect(addLink.closest('[data-action-bar]')).toBeInTheDocument();
    await user.click(addLink);
    expect(actions.setMeetLink).not.toHaveBeenCalled();
    expect(screen.getByText(/https ile başlamalı/)).toBeInTheDocument();
    await user.clear(screen.getByRole('textbox', { name: /Görüşme bağlantısı/ }));
    await user.type(
      screen.getByRole('textbox', { name: /Görüşme bağlantısı/ }),
      'https://meet.example.com/abc',
    );
    expect(screen.getByRole('textbox', { name: /Görüşme bağlantısı/ })).toHaveFocus();
    await user.click(addLink);
    expect(actions.setMeetLink).toHaveBeenCalledWith({
      appointmentId: 'a1',
      url: 'https://meet.example.com/abc',
    });
    expect(screen.getByRole('link', { name: 'Takvime ekle (.ics)' })).toHaveAttribute(
      'href',
      '/api/randevu/a1/ics',
    );
  });

  it('link varsa katılma bağlantısı güvenli açılır; talep eden için link yoksa bekleme metni', () => {
    const withLink = view(
      { status: 'CONFIRMED', meetUrl: 'https://meet.example.com/xyz', expiresAt: null },
      { canConfirm: false, canDecline: false },
    );
    const { rerender } = renderUi(
      <AppointmentDetail appointment={withLink} actions={detailActions()} />,
    );
    const link = screen.getByRole('link', { name: 'Görüşmeye katıl' });
    expect(link).toHaveAttribute('href', 'https://meet.example.com/xyz');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link.previousElementSibling).toHaveTextContent(/12 Kas.*10:00 – 10:30/);
    rerender(
      <AppointmentDetail
        appointment={view(
          { status: 'CONFIRMED', role: 'MENTEE', linkNeeded: true, expiresAt: null },
          { canConfirm: false, canDecline: false },
        )}
        actions={detailActions()}
      />,
    );
    expect(
      screen.getByText('Bağlantıyı mentorun ekleyecek; eklenince sana bildirim gelir.'),
    ).toBeInTheDocument();
    rerender(
      <AppointmentDetail
        appointment={view(
          {
            status: 'CONFIRMED',
            role: 'MENTEE',
            linkNeeded: false,
            expiresAt: null,
            checkedAt: new Date('2026-11-12T06:55:00Z'),
          },
          { canConfirm: false, canDecline: false },
        )}
        actions={detailActions()}
      />,
    );
    expect(
      screen.getByText('Bağlantı hazırlanıyor, onaydan sonra birkaç dakika içinde burada olur.'),
    ).toBeInTheDocument();
    rerender(
      <AppointmentDetail
        appointment={view(
          { status: 'CONFIRMED', role: 'MENTEE', linkNeeded: false, expiresAt: null },
          { canConfirm: false, canDecline: false },
        )}
        actions={detailActions()}
      />,
    );
    expect(screen.getByText('Bağlantı henüz yok.')).toBeInTheDocument();
  });

  it('etkinlik oluşturulmuşsa danışana bağlantı hazırlanıyor metni gösterilmez', () => {
    renderUi(
      <AppointmentDetail
        appointment={view(
          {
            status: 'CONFIRMED',
            role: 'MENTEE',
            linkNeeded: false,
            meetUrl: null,
            expiresAt: null,
            checkedAt: new Date('2026-11-12T06:55:00Z'),
          },
          { canConfirm: false, canDecline: false },
        )}
        actions={detailActions()}
        calendarEventCreated
      />,
    );

    expect(screen.getByText('Bağlantı henüz yok.')).toBeInTheDocument();
    expect(screen.queryByText(/Bağlantı hazırlanıyor/)).not.toBeInTheDocument();
  });

  it.each([
    { mode: 'ONLINE', calendarEventCreated: true, visible: true },
    { mode: 'ONLINE', calendarEventCreated: false, visible: false },
    { mode: 'IN_PERSON', calendarEventCreated: true, visible: false },
  ] as const)(
    'Google aktarım açıklaması yalnız etkinlikli çevrimiçi randevuda ($mode, $calendarEventCreated)',
    ({ mode, calendarEventCreated, visible }) => {
      renderUi(
        <AppointmentDetail
          appointment={view(
            {
              status: 'CONFIRMED',
              mode,
              meetUrl: mode === 'ONLINE' ? 'https://meet.example.com/xyz' : null,
            },
            { canConfirm: false, canDecline: false },
          )}
          actions={detailActions()}
          calendarEventCreated={calendarEventCreated}
        />,
      );
      expect(Boolean(screen.queryByText(/yalnız Google'a aktarılır/))).toBe(visible);
    },
  );

  it('yeni istek eylemi aynı mentorun formunu açar', () => {
    renderUi(
      <AppointmentDetail
        appointment={view(
          { status: 'CANCELLED', role: 'MENTEE' },
          { canConfirm: false, canDecline: false },
        )}
        actions={detailActions()}
        canRequestAgain
      />,
    );
    const link = screen.getByRole('link', { name: 'Yeni randevu iste' });
    expect(link).toHaveAttribute('href', '/randevu-al/u2');
    expect(link.closest('[data-action-bar]')).not.toBeNull();
  });

  it('iptal onay penceresinden sonra gider; sunucu hatası katalog metniyle gösterilir', async () => {
    const actions = {
      ...detailActions(),
      cancel: vi.fn().mockResolvedValue({ ok: false, errorCode: 'APPOINTMENT_NOT_CANCELLABLE' }),
    };
    const { user } = renderUi(
      <AppointmentDetail
        appointment={view(
          { status: 'CONFIRMED', expiresAt: null },
          { canConfirm: false, canDecline: false, canCancel: true },
        )}
        actions={actions}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Randevuyu iptal et' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Evet, iptal et' }),
    );
    expect(actions.cancel).toHaveBeenCalledWith({ appointmentId: 'a1' });
    expect(await screen.findByText('Bu randevu iptal edilemez.')).toBeInTheDocument();
  });
});

describe('randevularım', () => {
  const page = (items: AppointmentView[], nextCursor: string | null = null) => ({
    items,
    nextCursor,
  });
  it('durum rozeti, saat (İstanbul) ve açma bağlantısı; Giden sekmesi sunucudan yeniden listeler', async () => {
    const list = vi.fn().mockResolvedValue({
      ok: true,
      data: page([view({ id: 'b2', role: 'MENTEE', status: 'CONFIRMED' })]),
    });
    const { user } = renderUi(
      <MyAppointments initial={page([view()])} initialRole="MENTOR" showSettings list={list} />,
    );
    expect(screen.getByText('Yanıt bekliyor')).toBeInTheDocument();
    expect(screen.getByText('10:00 – 10:30')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Deniz Aksoy ile .* randevusunu aç/ })).toHaveAttribute(
      'href',
      '/randevular/a1',
    );
    expect(screen.getByRole('link', { name: 'Mentor ayarlarım' })).toHaveAttribute(
      'href',
      '/mentor/ayarlar',
    );
    await user.click(screen.getByRole('tab', { name: 'Giden' }));
    expect(list).toHaveBeenCalledWith({ role: 'MENTEE' });
    expect(await screen.findByText('Onaylandı')).toBeInTheDocument();
  });

  it('liste "Yaklaşan" ve "Geçmiş" bölümlerine ayrılır; her bölüm tek kartta çizgiyle ayrılmış satırlardır', () => {
    renderUi(
      <MyAppointments
        initial={page([
          view({ id: 'a1', status: 'CONFIRMED', ...inDays(3) }),
          view({ id: 'a2', status: 'REQUESTED', ...inDays(4), expiresAt: inDays(2).startsAt }),
          view({ id: 'a3', status: 'COMPLETED' }),
          view({ id: 'a4', status: 'DECLINED', ...inDays(5) }),
        ])}
        initialRole="MENTOR"
        showSettings={false}
        list={vi.fn()}
      />,
    );
    const upcoming = screen.getByRole('region', { name: 'Yaklaşan' });
    const past = screen.getByRole('region', { name: 'Geçmiş' });
    // Mentorun yanıtlayacağı istek ayrı gruptadır (kart 628).
    const requests = screen.getByRole('region', { name: 'Yanıt bekleyen istekler (1)' });
    expect(within(requests).getAllByRole('listitem')).toHaveLength(1);
    expect(within(upcoming).getAllByRole('listitem')).toHaveLength(1);
    expect(within(past).getAllByRole('listitem')).toHaveLength(2);
    // Kutu duvarı yok: bölümün listesi tek kart, satırlar bölücüyle ayrılır.
    const list = within(upcoming).getByRole('list');
    expect(list).toHaveClass('divide-y', 'rounded-card', 'shadow-card');
    // Başlık ve içerik genişliği: kabuk dolgusunu verir, sayfa kendi dolgusunu yazmaz.
    const container = screen.getByRole('heading', { level: 1 }).closest('.max-w-4xl');
    expect(container).toHaveClass('w-full', 'max-w-4xl');
    expect(container!.className).not.toMatch(/\bmx-auto\b|\bpx-\d/);
  });

  it('geçmiş bir tarihteki onaylı randevu "Geçmiş" bölümüne düşer; satırda tarih bloğu, kişi, saat aralığı ve tek eylem vardır', () => {
    renderUi(
      <MyAppointments
        initial={page([
          view({
            id: 'old',
            status: 'CONFIRMED',
            startsAt: new Date('2020-03-03T09:00:00Z'),
            endsAt: new Date('2020-03-03T09:30:00Z'),
          }),
        ])}
        initialRole="MENTOR"
        showSettings={false}
        list={vi.fn()}
      />,
    );
    expect(screen.queryByRole('region', { name: 'Yaklaşan' })).not.toBeInTheDocument();
    const past = screen.getByRole('region', { name: 'Geçmiş' });
    const row = within(past).getAllByRole('listitem')[0]!;
    expect(within(row).getByText('MAR')).toBeInTheDocument();
    expect(within(row).getByText('3')).toBeInTheDocument();
    expect(within(row).getByRole('heading', { level: 3 })).toBeInTheDocument();
    expect(within(row).getAllByRole('link')).toHaveLength(1);
    expect(
      within(row).getByRole('link', { name: /Deniz Aksoy ile 3 Mart 2020.* randevusunu aç/i }),
    ).toHaveAttribute('href', '/randevular/old');
  });

  it('boş durumlar yönlendirir', async () => {
    const list = vi.fn().mockResolvedValue({ ok: true, data: page([]) });
    const { user } = renderUi(
      <MyAppointments initial={page([])} initialRole="MENTOR" showSettings={false} list={list} />,
    );
    expect(screen.getByText('Gelen talep yok')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Mentor ayarlarım' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Giden' }));
    expect(await screen.findByText('Henüz randevu istemedin')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mentor bul' })).toHaveAttribute('href', '/mentorlar');
  });

  it('dizinde hiç mentor yokken boş Giden durumu "Mentor bul" ile boş sayfaya göndermez: deneyimlere yönlendirir', () => {
    renderUi(
      <MyAppointments
        initial={page([])}
        initialRole="MENTEE"
        showSettings={false}
        mentorsAvailable={false}
        list={vi.fn()}
      />,
    );
    expect(screen.getByText('Henüz mentor listelenmiyor')).toBeInTheDocument();
    expect(screen.queryByText('Henüz randevu istemedin')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Mentor bul' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Deneyimlere bak' })).toHaveAttribute(
      'href',
      '/deneyimler',
    );
  });

  it('mentor varken (varsayılan) Giden boş durumu bugünkü gibi "Mentor bul" der', () => {
    renderUi(
      <MyAppointments
        initial={page([])}
        initialRole="MENTEE"
        showSettings={false}
        list={vi.fn()}
      />,
    );
    expect(screen.getByText('Henüz randevu istemedin')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mentor bul' })).toHaveAttribute('href', '/mentorlar');
  });
});

it.each([
  ['APPOINTMENT_SLOT_TAKEN', /başkası tarafından alındı/],
  ['APPOINTMENT_MENTEE_OVERLAP', /O saatte başka bir randevun var/],
])(
  'inceleyici: %s sonrası eski seçimi bırakır ve sunucunun slot listesini yeniler',
  async (errorCode, message) => {
    const request = vi.fn().mockResolvedValue({ ok: false, errorCode });
    const { user } = renderWithToasts(<SlotPicker list={slotList()} request={request} />);
    await user.click(screen.getByRole('radio', { name: '11:00 saatini seç' }));
    await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('radio', { name: '11:00 saatini seç' })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'İsteği gönder' })).toBeEnabled(),
    );
    await user.click(screen.getByRole('button', { name: 'İsteği gönder' }));
    expect(request).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Önce bir saat seç.')).toBeVisible();
  },
);
it('inceleyici: bekleyen sekme geçişinde ikinci tıklama listeyi yanlış rolle etiketleyemez', async () => {
  let release!: (value: unknown) => void;
  const list = vi.fn().mockImplementation(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  const { user } = renderUi(
    <MyAppointments
      initial={{ items: [view()], nextCursor: null }}
      initialRole="MENTOR"
      showSettings
      list={list}
    />,
  );
  await user.click(screen.getByRole('tab', { name: 'Giden' }));
  await user.click(screen.getByRole('tab', { name: 'Gelen' }));
  await act(async () =>
    release({
      ok: true,
      data: { items: [view({ role: 'MENTEE', status: 'CONFIRMED' })], nextCursor: null },
    }),
  );
  expect(list).toHaveBeenCalledTimes(1);
  await waitFor(() =>
    expect(screen.getByRole('tab', { name: 'Giden' })).toHaveAttribute('aria-selected', 'true'),
  );
  expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Giden');
  expect(screen.getByText('Onaylandı')).toBeVisible();
});
it('inceleyici: sekme yükleme hatasında eski liste kendi başlığıyla kalır', async () => {
  const { user } = renderUi(
    <MyAppointments
      initial={{ items: [view()], nextCursor: null }}
      initialRole="MENTOR"
      showSettings
      list={vi.fn().mockResolvedValue({ ok: false, errorCode: 'SERVER_UNEXPECTED' })}
    />,
  );
  await user.click(screen.getByRole('tab', { name: 'Giden' }));
  await screen.findByRole('alert');
  expect(screen.getByRole('tab', { name: 'Gelen' })).toHaveAttribute('aria-selected', 'true');
});
it('inceleyici: sunucu uygun gördüğünde randevu detayında görüşme formuna giriş vardır', () => {
  renderUi(
    <AppointmentDetail
      appointment={view({ status: 'COMPLETED' })}
      actions={detailActions()}
      feedbackAvailable
    />,
  );
  expect(screen.getByRole('link', { name: 'Formu doldur' })).toHaveAttribute(
    'href',
    '/hesap/gorusme/a1',
  );
});

it('inceleyici: gün sonu 1440 dakikalık kural geçerli 00:00 alanıyla görünür ve aynı dakika ile kaydedilir', async () => {
  const actions = settingsActions();
  const { user } = renderUi(
    <MentorSettings
      initial={settingsView({
        rules: [{ weekday: 7, startMinute: 1380, endMinute: 1440, mode: null }],
      })}
      actions={actions}
    />,
  );
  expect(screen.getByLabelText('Bitiş')).toHaveValue('00:00');
  await user.click(screen.getByRole('button', { name: 'Haftalık saatleri kaydet' }));
  expect(actions.saveAvailability).toHaveBeenCalledWith({
    rules: [{ weekday: 7, startMinute: 1380, endMinute: 1440, mode: null }],
  });
});

describe('randevu detayı: başlık ve eylem sonrası odak', () => {
  it('başlık cümlesi tamamdır: "<ad> ile randevu"', () => {
    renderUi(<AppointmentDetail appointment={view()} actions={detailActions()} />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Deniz Aksoy ile randevu' }),
    ).toBeVisible();
  });
  it('onaydan sonra odak kalkan düğmeden sonuç metnine taşınır', async () => {
    const { user } = renderUi(<AppointmentDetail appointment={view()} actions={detailActions()} />);
    await user.click(screen.getByRole('button', { name: 'Onayla' }));
    const saved = await screen.findByText('İşlem kaydedildi.');
    await waitFor(() => expect(saved).toHaveFocus());
  });
  it('talep edenin iptalinden sonra da odak sonuç metnine taşınır', async () => {
    const mentee = view(
      { role: 'MENTEE' },
      { canConfirm: false, canDecline: false, canCancel: true },
    );
    const { user } = renderUi(<AppointmentDetail appointment={mentee} actions={detailActions()} />);
    await user.click(screen.getByRole('button', { name: 'Randevuyu iptal et' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Evet, iptal et' }),
    );
    const saved = await screen.findByText('İşlem kaydedildi.');
    await waitFor(() => expect(saved).toHaveFocus());
  });
  it('eylem başarısızsa odak hata metnine taşınır ve başarı metni görünmez', async () => {
    const actions = detailActions();
    actions.respond.mockResolvedValueOnce({ ok: false, errorCode: 'SERVER_UNEXPECTED' });
    const { user } = renderUi(<AppointmentDetail appointment={view()} actions={actions} />);
    await user.click(screen.getByRole('button', { name: 'Onayla' }));
    const failed = await screen.findByRole('alert');
    await waitFor(() => expect(failed).toHaveFocus());
    expect(screen.queryByText('İşlem kaydedildi.')).toBeNull();
  });
});

describe('randevu listesi: karşı tarafın fotoğrafı (kart 388 + 387)', () => {
  it('fotoğraf adresi varsa satırda küçük avatar olarak çıkar; yoksa baş harfler', () => {
    const withPhoto = view({ id: 'p1', ...inDays(2) });
    withPhoto.counterpart = {
      ...withPhoto.counterpart,
      photoSrc: '/api/profil-fotografi/u2?size=96&v=1',
    };
    const without = view({ id: 'p2', ...inDays(3) });
    const listPage = (items: AppointmentView[]) => ({ items, nextCursor: null });
    renderUi(
      <MyAppointments
        initial={listPage([withPhoto, without])}
        initialRole="MENTOR"
        showSettings={false}
        list={vi.fn()}
      />,
    );
    const rows = screen.getAllByRole('listitem');
    expect(rows[0]!.querySelector('img')?.getAttribute('src')).toContain(
      '/api/profil-fotografi/u2',
    );
    expect(rows[1]!.querySelector('img')).toBeNull();
    expect(rows[1]).toHaveTextContent('DA');
  });
});

it('sunucudan Bitiş alanına dönen hata doğru günün doğru alanına ve odağa taşınır', async () => {
  const actions = settingsActions();
  actions.saveAvailability.mockResolvedValueOnce({
    ok: false,
    errorCode: 'VALIDATION_INVALID',
    fieldErrors: { 'rules.1.endMinute': 'APPOINTMENT_AVAILABILITY_END_ORDER' },
  });
  const { user } = renderUi(
    <MentorSettings
      initial={settingsView({
        rules: [
          { weekday: 1, startMinute: 540, endMinute: 720, mode: null },
          { weekday: 3, startMinute: 780, endMinute: 1020, mode: null },
        ],
      })}
      actions={actions}
    />,
  );
  await user.click(screen.getByRole('button', { name: 'Haftalık saatleri kaydet' }));
  const wednesday = screen.getByRole('switch', { name: 'Çarşamba günü müsait' }).closest('li')!;
  const end = within(wednesday).getByLabelText('Bitiş');
  const start = within(wednesday).getByLabelText('Başlangıç');
  await waitFor(() => expect(end).toHaveFocus());
  expect(end).toBeInvalid();
  expect(end).toHaveAccessibleDescription(/Gece yarısını geçen saatler için iki aralık ekle/);
  expect(start).not.toBeInvalid();
});

describe('mentor hızlı yolu (kart 628)', () => {
  const bar = () => document.querySelector<HTMLElement>('[data-action-bar]');
  /** Yanıt süresi henüz dolmamış istek. */
  const open = { expiresAt: inDays(2).startsAt };

  it('bekleyen istekte Onayla ve Reddet telefonun eylem çubuğundadır; öğrencide çubuk yoktur', () => {
    const mentor = renderUi(<AppointmentDetail appointment={view()} actions={detailActions()} />);
    expect(within(bar()!).getByRole('button', { name: 'Onayla' })).toBeInTheDocument();
    expect(within(bar()!).getByRole('button', { name: 'Reddet' })).toBeInTheDocument();
    mentor.unmount();
    renderUi(
      <AppointmentDetail
        appointment={view({ role: 'MENTEE' }, { canConfirm: false, canDecline: false })}
        actions={detailActions()}
      />,
    );
    expect(bar()).toBeNull();
  });

  it('süresi dolmuş istekte sabit çubuk çizilmez', () => {
    renderUi(
      <AppointmentDetail
        appointment={view(
          {},
          { canConfirm: false, canDecline: false, confirmBlockedReason: 'EXPIRED' },
        )}
        actions={detailActions()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Onayla' })).toBeDisabled();
    expect(bar()).toBeNull();
  });

  it('mentor listesinde bekleyen istekler sayısıyla ayrı ve en üstte; devamı olabiliyorsa "+"', () => {
    const items = [
      view({ id: 'r1', ...inDays(3), ...open }),
      view({ id: 'r2', ...inDays(4), ...open }),
      view({ id: 'c1', status: 'CONFIRMED', ...inDays(1) }),
    ];
    const list = vi.fn();
    const first = renderUi(
      <MyAppointments
        initial={{ items, nextCursor: 'c1' }}
        initialRole="MENTOR"
        showSettings
        list={list}
      />,
    );
    const headings = screen.getAllByRole('heading', { level: 2 }).map((item) => item.textContent);
    expect(headings).toEqual(['Yanıt bekleyen istekler (2)', 'Yaklaşan']);
    first.unmount();
    renderUi(
      <MyAppointments
        initial={{ items: items.slice(0, 2), nextCursor: 'r2' }}
        initialRole="MENTOR"
        showSettings
        list={list}
      />,
    );
    expect(
      screen.getByRole('heading', { level: 2, name: 'Yanıt bekleyen istekler (2+)' }),
    ).toBeInTheDocument();
  });

  it('giden görünümünde istekler ayrılmaz', () => {
    renderUi(
      <MyAppointments
        initial={{ items: [view({ role: 'MENTEE', ...inDays(3), ...open })], nextCursor: null }}
        initialRole="MENTEE"
        showSettings={false}
        list={vi.fn()}
      />,
    );
    expect(screen.getAllByRole('heading', { level: 2 }).map((item) => item.textContent)).toEqual([
      'Yaklaşan',
    ]);
  });

  it('hızlı saat formu doldurur, ikinci dokunuş yinelemez; kayıt tek düğmeyle gider', async () => {
    const actions = settingsActions();
    const { user } = renderUi(
      <MentorSettings initial={settingsView({ rules: [] })} actions={actions} />,
    );
    const evening = screen.getByRole('button', { name: 'Hafta içi 18.00–20.00' });
    await user.click(evening);
    expect(screen.getByText('Saatler eklendi. Kaydetmeyi unutma.')).toBeInTheDocument();
    await user.click(evening);
    expect(screen.getByText('Bu saatler zaten açık.')).toBeInTheDocument();
    expect(actions.saveAvailability).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Haftalık saatleri kaydet' }));
    expect(actions.saveAvailability).toHaveBeenCalledWith({
      rules: [1, 2, 3, 4, 5].map((weekday) => ({
        weekday,
        startMinute: 1080,
        endMinute: 1200,
        mode: null,
      })),
    });
  });

  it('hızlı saat çakışan güne eklenmez, öbür günlerin saatleri korunur', async () => {
    const actions = settingsActions();
    const { user } = renderUi(
      <MentorSettings
        initial={settingsView({
          rules: [{ weekday: 1, startMinute: 660, endMinute: 780, mode: null }],
        })}
        actions={actions}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Hafta içi 12.00–13.30' }));
    await user.click(screen.getByRole('button', { name: 'Haftalık saatleri kaydet' }));
    const rules = actions.saveAvailability.mock.calls[0]![0].rules;
    expect(rules).toContainEqual({ weekday: 1, startMinute: 660, endMinute: 780, mode: null });
    expect(rules.filter((rule: { weekday: number }) => rule.weekday === 1)).toHaveLength(1);
    expect(rules).toHaveLength(5);
  });

  const notice = /İstediğin an Mentorluk ayarlarından kapatabilirsin/;
  const save = () => screen.getByRole('button', { name: 'Haftalık saatleri kaydet' });
  const companyRanking = () =>
    screen.getByRole('switch', { name: /Firmalar beni sıralamada görebilsin/ });
  const saturday = () => screen.getByRole('button', { name: 'Cumartesi 10.00–13.00' });
  /** Haftalık kaydın sunucudan dönen görünümü. */
  const saved = (companyRankingVisible: boolean) => ({
    ok: true,
    data: settingsView({ settings: { ...settingsView().settings!, companyRankingVisible } }),
  });

  it('ilk dolu kayıtta sonuç Kaydet ile aynı çubukta söylenir; satır firma görünürlüğü kapalı kurulur', async () => {
    const actions = settingsActions();
    const { user } = renderUi(
      <MentorSettings initial={settingsView({ settings: null, rules: [] })} actions={actions} />,
    );
    actions.saveAvailability.mockResolvedValueOnce(saved(false));
    // Boş kayıt satır kurmaz: bildirim de yoktur.
    expect(screen.queryByText(notice)).toBeNull();
    expect(save()).not.toHaveAttribute('aria-describedby');
    await user.click(saturday());
    expect(within(bar()!).getByText(notice)).toBeInTheDocument();
    expect(save()).toHaveAccessibleDescription(notice);
    expect(companyRanking()).toBeChecked();
    await user.click(save());
    await screen.findByText('Kaydedildi.');
    expect(screen.queryByText(notice)).toBeNull();
    // Kutu sunucuyla aynı: sonraki genel kayıt görünürlüğü kendiliğinden açmaz.
    expect(companyRanking()).not.toBeChecked();
  });

  it('ayar satırı varken bildirim çıkmaz', async () => {
    const actions = settingsActions();
    actions.saveAvailability.mockResolvedValueOnce(saved(true));
    const { user } = renderUi(
      <MentorSettings initial={settingsView({ rules: [] })} actions={actions} />,
    );
    await user.click(saturday());
    expect(screen.queryByText(notice)).toBeNull();
    await user.click(save());
    await screen.findByText('Kaydedildi.');
    expect(companyRanking()).toBeChecked();
  });

  const general = () => screen.getByRole('button', { name: 'Genel ayarları kaydet' });

  it.each([
    ['satır yokken başka sekmede açık tercihle kurulmuş', null],
    ['başka sekmede tercih açılmış', false],
  ])('%s ise haftalık kayıt kutuyu açar ve genel kayıt tercihi kapatmaz', async (_, initial) => {
    const actions = settingsActions();
    actions.saveAvailability.mockResolvedValueOnce(saved(true));
    const settings =
      initial === null ? null : { ...settingsView().settings!, companyRankingVisible: initial };
    const { user } = renderUi(
      <MentorSettings initial={settingsView({ settings, rules: [] })} actions={actions} />,
    );
    await user.click(saturday());
    await user.click(save());
    await screen.findByText('Kaydedildi.');
    expect(companyRanking()).toBeChecked();
    await user.click(general());
    expect(actions.saveSettings).toHaveBeenCalledWith(
      expect.objectContaining({ companyRankingVisible: true }),
    );
  });

  it('kaydedilmemiş firma tercihi haftalık kayıtla geri dönmez', async () => {
    const actions = settingsActions();
    actions.saveAvailability.mockResolvedValueOnce(saved(true));
    const { user } = renderUi(
      <MentorSettings initial={settingsView({ rules: [] })} actions={actions} />,
    );
    await user.click(companyRanking());
    await user.click(saturday());
    await user.click(save());
    await screen.findByText('Kaydedildi.');
    expect(companyRanking()).not.toBeChecked();
  });

  it('genel kayıttan sonra başka sekmede değişen tercih haftalık kayıtla kutuya gelir', async () => {
    const actions = settingsActions();
    actions.saveAvailability.mockResolvedValueOnce(saved(true));
    const { user } = renderUi(
      <MentorSettings initial={settingsView({ rules: [] })} actions={actions} />,
    );
    await user.click(companyRanking());
    await user.click(general());
    await screen.findByText('Kaydedildi.');
    await user.click(saturday());
    await user.click(save());
    await waitFor(() => expect(companyRanking()).toBeChecked());
  });

  it('“Mentorluğu bırak” satırı kurduktan sonra bildirim çıkmaz', async () => {
    const actions = settingsActions();
    const { user } = renderUi(
      <MentorSettings
        initial={settingsView({ studentMentor: true, settings: null, rules: [] })}
        actions={actions}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Mentorluğu bırak' }));
    await screen.findByRole('button', { name: /Mentorluğa dön/ });
    await user.click(saturday());
    expect(screen.queryByText(notice)).toBeNull();
  });

  it('sonraki sayfada yeniden gelen kayıt iki kez gösterilmez', async () => {
    const first = view({ id: 'r1', ...inDays(3), ...open });
    const list = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        items: [first, view({ id: 'r2', ...inDays(4), ...open })],
        nextCursor: null,
      },
    });
    const { user } = renderUi(
      <MyAppointments
        initial={{ items: [first], nextCursor: 'x' }}
        initialRole="MENTOR"
        showSettings
        list={list}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Daha fazla göster' }));
    await screen.findByRole('heading', { level: 2, name: 'Yanıt bekleyen istekler (2)' });
  });

  it('süresi dolmuş istek bekleyen grubuna girmez', () => {
    renderUi(
      <MyAppointments
        initial={{
          items: [
            view({ id: 'gecerli', ...inDays(3), ...open }),
            view({ id: 'dolmus', ...inDays(2), expiresAt: inDays(-1).startsAt }),
          ],
          nextCursor: null,
        }}
        initialRole="MENTOR"
        showSettings
        list={vi.fn()}
      />,
    );
    expect(screen.getAllByRole('heading', { level: 2 }).map((item) => item.textContent)).toEqual([
      'Yanıt bekleyen istekler (1)',
      'Geçmiş',
    ]);
  });
});

describe('mentor ayarları: kaydetme sonucu düğmesinin yanında (kart 660)', () => {
  const section = (heading: string) =>
    screen.getByRole('heading', { name: heading }).closest('section')!;
  const save = (name: string) => screen.getByRole('button', { name });
  const originalScroll = HTMLElement.prototype.scrollIntoView;
  const scrolled: string[] = [];
  beforeEach(() => {
    scrolled.length = 0;
    HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) {
      scrolled.push(this.textContent ?? '');
    };
  });
  afterEach(() => {
    HTMLElement.prototype.scrollIntoView = originalScroll;
  });

  it.each([
    ['Genel ayarlar', 'Genel ayarları kaydet'],
    ['Müsait değilim', 'Ara verme durumunu kaydet'],
    ['Haftalık müsaitlik', 'Haftalık saatleri kaydet'],
  ])('%s: ileti yalnız o bölümde ve tek canlı bölgede', async (heading, button) => {
    const { user } = renderUi(
      <MentorSettings initial={settingsView()} actions={settingsActions()} />,
    );
    await user.click(save(button));
    const message = await within(section(heading)).findByText('Kaydedildi.');
    expect(message).toHaveAttribute('role', 'status');
    expect(screen.getAllByText('Kaydedildi.')).toHaveLength(1);
    expect(screen.getAllByRole('status').filter((node) => node.textContent)).toHaveLength(1);
    // İleti düğmeden sonra gelir; haftalıkta sabit çubuğun içinde, düğmeden öncedir ve sayfa kaydırılmaz.
    const weekly = button === 'Haftalık saatleri kaydet';
    expect(Boolean(message.closest('[data-action-bar]'))).toBe(weekly);
    expect(
      Boolean(save(button).compareDocumentPosition(message) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(!weekly);
    expect(scrolled).toEqual(weekly ? [] : ['Kaydedildi.']);
  });

  it('öğrenci mentorun bırak/dön sonucu kendi kartındadır', async () => {
    const { user } = renderUi(
      <MentorSettings
        initial={settingsView({ studentMentor: true })}
        actions={settingsActions()}
      />,
    );
    await user.click(save('Mentorluğu bırak'));
    const card = (await screen.findByRole('heading', { name: 'Mentorluğu bıraktın' })).closest(
      'section',
    )!;
    expect(within(card).getByText('Mentorluğu bıraktın.', { selector: 'p' })).toBeInTheDocument();
  });

  it('başka bölümü kaydetmek önceki iletiyi kaldırır', async () => {
    const { user } = renderUi(
      <MentorSettings initial={settingsView()} actions={settingsActions()} />,
    );
    await user.click(save('Genel ayarları kaydet'));
    await within(section('Genel ayarlar')).findByText('Kaydedildi.');
    await user.click(save('Ara verme durumunu kaydet'));
    await within(section('Müsait değilim')).findByText('Kaydedildi.');
    expect(within(section('Genel ayarlar')).queryByText('Kaydedildi.')).toBeNull();
  });

  it.each([
    ['alan değişince', () => screen.getByRole('switch', { name: 'Salı günü müsait' })],
    ['aralık eklenince', () => screen.getByRole('button', { name: 'Saat aralığı ekle, Salı' })],
  ])('%s eski ileti kalmaz', async (_, target) => {
    const { user } = renderUi(
      <MentorSettings initial={settingsView()} actions={settingsActions()} />,
    );
    await user.click(save('Haftalık saatleri kaydet'));
    await screen.findByText('Kaydedildi.');
    await user.click(target());
    expect(screen.queryByText('Kaydedildi.')).toBeNull();
  });

  it('sunucu hatası da düğmenin yanında uyarı olarak çıkar', async () => {
    const actions = settingsActions();
    actions.setPause.mockResolvedValueOnce({ ok: false, errorCode: 'SERVER_UNEXPECTED' });
    const { user } = renderUi(<MentorSettings initial={settingsView()} actions={actions} />);
    await user.click(save('Ara verme durumunu kaydet'));
    const alert = await within(section('Müsait değilim')).findByRole('alert');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(scrolled).toEqual([alert.textContent]);
    expect(screen.queryByText('Kaydedildi.')).toBeNull();
  });

  // Yanıtı elle bırakılan kayıt (inceleme 661).
  const held = () => {
    let release!: (value: { ok: boolean; data?: object; errorCode?: string }) => void;
    const action = vi.fn().mockReturnValue(new Promise((resolve) => (release = resolve)));
    return {
      action,
      finish: () => act(async () => release({ ok: true, data: {} })),
      release: (value: Parameters<typeof release>[0]) => act(async () => release(value)),
    };
  };

  it('beklerken değişen taslağın yanına gecikmiş "Kaydedildi." yazılmaz', async () => {
    const request = held();
    const actions = { ...settingsActions(), saveSettings: request.action };
    const { user } = renderUi(<MentorSettings initial={settingsView()} actions={actions} />);
    const capacity = screen.getByLabelText(/Aylık görüşme kapasitesi/);
    await user.clear(capacity);
    await user.type(capacity, '5');
    await user.click(save('Genel ayarları kaydet'));
    await user.clear(capacity);
    await user.type(capacity, '7');
    await request.finish();
    expect(request.action).toHaveBeenCalledWith(expect.objectContaining({ monthlyCapacity: 5 }));
    expect(capacity).toHaveValue('7');
    expect(screen.queryByText('Kaydedildi.')).toBeNull();
  });

  it.each([
    ['gün anahtarı', () => screen.getByRole('switch', { name: 'Pazartesi günü müsait' })],
    ['aralık ekleme', () => screen.getByRole('button', { name: 'Saat aralığı ekle, Salı' })],
    ['hazır saat', () => screen.getByRole('button', { name: 'Cumartesi 10.00–13.00' })],
  ])('haftalık kayıt beklerken %s taslağı değiştirirse ileti çıkmaz', async (_, target) => {
    const request = held();
    const actions = { ...settingsActions(), saveAvailability: request.action };
    const { user } = renderUi(<MentorSettings initial={settingsView()} actions={actions} />);
    await user.click(save('Haftalık saatleri kaydet'));
    await user.click(target());
    await request.finish();
    expect(screen.queryByText('Kaydedildi.')).toBeNull();
  });

  it('beklerken başka bölümde yapılan değişiklik gönderilen bölümün iletisini engellemez', async () => {
    const request = held();
    const actions = { ...settingsActions(), saveSettings: request.action };
    const { user } = renderUi(<MentorSettings initial={settingsView()} actions={actions} />);
    await user.click(save('Genel ayarları kaydet'));
    await user.click(screen.getByRole('switch', { name: /Müsait değilim/ }));
    await request.finish();
    expect(within(section('Genel ayarlar')).getByText('Kaydedildi.')).toBeInTheDocument();
  });

  it('taslak değişse de gecikmiş hata gösterilir', async () => {
    const request = held();
    const actions = { ...settingsActions(), saveSettings: request.action };
    const { user } = renderUi(<MentorSettings initial={settingsView()} actions={actions} />);
    await user.click(save('Genel ayarları kaydet'));
    await user.type(screen.getByLabelText(/Aylık görüşme kapasitesi/), '0');
    await request.release({ ok: false, errorCode: 'SERVER_UNEXPECTED' });
    expect(within(section('Genel ayarlar')).getByRole('alert')).toBeInTheDocument();
  });

  it('bir kayıt sürerken diğer kaydetme düğmeleri kapalıdır ve sebebi duyurulur', async () => {
    const request = held();
    const actions = { ...settingsActions(), saveSettings: request.action };
    const { user } = renderUi(
      <MentorSettings initial={settingsView({ studentMentor: true })} actions={actions} />,
    );
    await user.click(save('Genel ayarları kaydet'));
    for (const name of [
      'Mentorluğu bırak',
      'Ara verme durumunu kaydet',
      'Haftalık saatleri kaydet',
    ]) {
      expect(save(name)).toBeDisabled();
      expect(save(name)).toHaveAccessibleDescription('Önceki kayıt sürüyor.');
    }
    // Kaydeden düğme kapalı değil, meşguldür (dönen simge).
    expect(screen.getByRole('button', { name: /Genel ayarları kaydet/ })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    await request.finish();
    for (const name of [
      'Mentorluğu bırak',
      'Ara verme durumunu kaydet',
      'Haftalık saatleri kaydet',
    ])
      expect(save(name)).toBeEnabled();
  });

  it('hazır saat notu eylem çubuğunun altında kalırsa görünür yere kaydırılır', async () => {
    const { user } = renderUi(
      <MentorSettings initial={settingsView({ rules: [] })} actions={settingsActions()} />,
    );
    await user.click(screen.getByRole('button', { name: 'Cumartesi 10.00–13.00' }));
    expect(scrolled).toHaveLength(1);
    expect(scrolled[0]).not.toBe('');
  });
});
