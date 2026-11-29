// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { renderWithToasts } from '@/test/render';
import { MessageSettings, type MessageSettingsActions } from './message-settings';
it('istek alma ayarı kaydedilen sunucu değerini alır; engel kaldırma yalnız seçili kişiyi siler', async () => {
  const initial = { requestsOpen: true, blocks: [{ userId: 'peer', name: 'Örnek Kişi' }] };
  const actions: MessageSettingsActions = {
    setOpen: vi.fn().mockResolvedValue({ ok: true, data: { ...initial, requestsOpen: false } }),
    unblock: vi.fn().mockResolvedValue({ ok: true, data: { userId: 'peer' } }),
  };
  renderWithToasts(<MessageSettings initial={initial} actions={actions} />);
  const toggle = screen.getByRole('switch');
  expect(toggle).toBeChecked();
  await act(async () => fireEvent.click(toggle));
  expect(actions.setOpen).toHaveBeenCalledWith({ open: false });
  expect(toggle).not.toBeChecked();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: /Örnek Kişi/ })));
  expect(actions.unblock).toHaveBeenCalledWith({ userId: 'peer' });
  expect(screen.queryByText('Örnek Kişi')).toBeNull();
});
it('ağ hatasında ayar değişmez ve engel listesi kalır', async () => {
  const actions: MessageSettingsActions = {
    setOpen: vi.fn().mockRejectedValue(new Error('ağ')),
    unblock: vi.fn(),
  };
  renderWithToasts(
    <MessageSettings initial={{ requestsOpen: true, blocks: [] }} actions={actions} />,
  );
  await act(async () => fireEvent.click(screen.getByRole('switch')));
  expect(screen.getByRole('switch')).toBeChecked();
  expect(await screen.findByText(/Beklenmeyen bir sorun/)).toBeVisible();
});
