// @vitest-environment jsdom
import { act, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NOTIFICATION_CATALOG, NOTIFICATION_TYPES } from '@/contracts/notifications';
import { renderWithToasts } from '@/test/render';
import { NotificationPreferencesForm } from './preferences-form';

describe('bildirim tercih ekranı', () => {
  const initial = {
    items: [
      { type: 'ACCOUNT_SECURITY' as const, enabled: true, mandatory: true },
      { type: 'CONTACT_REQUEST' as const, enabled: true, mandatory: false },
    ],
  };
  it('çift gönderim tek istektir ve ağ hatasında tercih korunur', async () => {
    const gate = Promise.withResolvers<{ ok: true; data: typeof initial }>();
    const save = vi.fn(() => gate.promise);
    const { user } = renderWithToasts(
      <NotificationPreferencesForm initial={initial} save={save} />,
    );
    const toggle = screen.getByRole('switch', { name: /İletişim talepleri/ });
    await user.click(toggle);
    const button = screen.getByRole('button', { name: 'Tercihleri kaydet' });
    fireEvent.submit(button.closest('form')!);
    fireEvent.submit(button.closest('form')!);
    expect(save).toHaveBeenCalledTimes(1);
    expect(button).toHaveAttribute('aria-busy', 'true');
    await act(async () => gate.reject(new Error('ağ')));
    expect(toggle).not.toBeChecked();
    expect(await screen.findByText(/Beklenmeyen bir sorun/)).toBeVisible();
  });
  it('türler anlamlı gruplarda toplanır; ilan eşleşmesi kapalı gelir (kart 664)', () => {
    const all = {
      items: NOTIFICATION_TYPES.map((type) => ({
        type,
        enabled: NOTIFICATION_CATALOG[type].defaultEnabled,
        mandatory: NOTIFICATION_CATALOG[type].mandatory,
      })),
    };
    renderWithToasts(<NotificationPreferencesForm initial={all} save={vi.fn()} />);
    const headings = screen.getAllByRole('heading', { level: 2 }).map((node) => node.textContent);
    expect(headings).toEqual([
      'Mentorluk ve görüşmeler',
      'Mesajlar ve iletişim',
      'İlanlar ve staj',
      'Profilin ve paylaşımların',
      'Güvenlik',
    ]);
    const jobs = within(screen.getByRole('region', { name: 'İlanlar ve staj' }));
    expect(jobs.getByRole('switch', { name: /Sana uyan yeni ilanlar/ })).not.toBeChecked();
    expect(jobs.getByRole('switch', { name: /Verdiğin ilanlar/ })).toBeChecked();
    // Her tür tek bir grupta, tam bir kez görünür.
    expect(screen.getAllByRole('switch')).toHaveLength(NOTIFICATION_TYPES.length);
  });
  it('güvenlik bildirimi kapatılamaz ve nedeni görünür', () => {
    renderWithToasts(<NotificationPreferencesForm initial={initial} save={vi.fn()} />);
    expect(screen.getByRole('switch', { name: /Hesap ve güvenlik/ })).toBeDisabled();
    expect(screen.getByText('Hesap güvenliği için bu bildirim kapatılamaz.')).toBeVisible();
  });
  it('değişikliği kaydetmeden göndermez; kapalı tercihi açıkça iletir', async () => {
    const save = vi.fn().mockResolvedValue({
      ok: true,
      data: { items: [initial.items[0], { ...initial.items[1], enabled: false }] },
    });
    const { user } = renderWithToasts(
      <NotificationPreferencesForm initial={initial} save={save} />,
    );
    await user.click(screen.getByRole('switch', { name: /İletişim talepleri/ }));
    expect(save).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Tercihleri kaydet' }));
    expect(save).toHaveBeenCalledWith({ items: [{ type: 'CONTACT_REQUEST', enabled: false }] });
    expect(await screen.findByText('Bildirim tercihlerin kaydedildi.')).toBeVisible();
  });
  describe('yalnız değişen anahtar gider (kart 676)', () => {
    const all = {
      items: NOTIFICATION_TYPES.map((type) => ({
        type,
        enabled: NOTIFICATION_CATALOG[type].defaultEnabled,
        mandatory: NOTIFICATION_CATALOG[type].mandatory,
      })),
    };
    const answer = (items: typeof all.items) =>
      vi.fn().mockResolvedValue({ ok: true, data: { items } });
    it('iletişim talebini değiştirmek, dokunulmayan ilan eşleşmesini kapalı olarak göndermez', async () => {
      const save = answer(all.items);
      const { user } = renderWithToasts(<NotificationPreferencesForm initial={all} save={save} />);
      expect(screen.getByRole('switch', { name: /Sana uyan yeni ilanlar/ })).not.toBeChecked();
      await user.click(screen.getByRole('switch', { name: /İletişim talepleri/ }));
      await user.click(screen.getByRole('button', { name: 'Tercihleri kaydet' }));
      expect(save).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledWith({ items: [{ type: 'CONTACT_REQUEST', enabled: false }] });
    });
    it('ilan eşleşmesini açıkça açan kişi için yalnız o anahtar gider; geri alınan değişiklik gitmez', async () => {
      const save = answer(all.items);
      const { user } = renderWithToasts(<NotificationPreferencesForm initial={all} save={save} />);
      const match = screen.getByRole('switch', { name: /Sana uyan yeni ilanlar/ });
      await user.click(match);
      await user.click(screen.getByRole('switch', { name: /İletişim talepleri/ }));
      await user.click(screen.getByRole('switch', { name: /İletişim talepleri/ }));
      await user.click(screen.getByRole('button', { name: 'Tercihleri kaydet' }));
      expect(save).toHaveBeenCalledWith({ items: [{ type: 'JOB_MATCH', enabled: true }] });
    });
    it('hiçbir şey değişmediyse sunucuya gidilmez, yine de kaydedildi bilgisi görünür', async () => {
      const save = vi.fn();
      const { user } = renderWithToasts(<NotificationPreferencesForm initial={all} save={save} />);
      await user.click(screen.getByRole('button', { name: 'Tercihleri kaydet' }));
      expect(save).not.toHaveBeenCalled();
      expect(await screen.findByText('Bildirim tercihlerin kaydedildi.')).toBeVisible();
    });
    it('kayıttan sonra kayıtlı hâl yeni başlangıçtır: aynı ekranda ikinci kayıt yalnız yeni farkı gönderir', async () => {
      const afterFirst = all.items.map((item) =>
        item.type === 'CONTACT_REQUEST' ? { ...item, enabled: false } : item,
      );
      const save = answer(afterFirst);
      const { user } = renderWithToasts(<NotificationPreferencesForm initial={all} save={save} />);
      await user.click(screen.getByRole('switch', { name: /İletişim talepleri/ }));
      await user.click(screen.getByRole('button', { name: 'Tercihleri kaydet' }));
      await screen.findByText('Bildirim tercihlerin kaydedildi.');
      await user.click(screen.getByRole('switch', { name: /Mesaj hatırlatmaları/ }));
      await user.click(screen.getByRole('button', { name: 'Tercihleri kaydet' }));
      expect(save).toHaveBeenLastCalledWith({
        items: [{ type: 'MESSAGE_REMINDER', enabled: false }],
      });
    });
  });
});
