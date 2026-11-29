// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { renderWithToasts } from '@/test/render';
import type { MessageTargetView } from '@/contracts/messaging';
import { ComposeForm, type ComposeActions } from './compose-form';

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
beforeEach(() => router.push.mockReset());
const target = (over: Partial<MessageTargetView> = {}): MessageTargetView => ({
  mode: 'REQUEST',
  target: { userId: 'peer', name: 'Örnek Kişi' },
  conversationId: null,
  ...over,
});

it('erişilemeyen kişide yazma alanı yok; mevcut sohbette bağlantı var', () => {
  const actions: ComposeActions = { start: vi.fn() };
  const { rerender } = renderWithToasts(
    <ComposeForm target={target({ mode: 'UNAVAILABLE', target: null })} actions={actions} />,
  );
  expect(screen.queryByRole('textbox')).toBeNull();
  rerender(
    <ComposeForm
      target={target({ mode: 'EXISTING', conversationId: 'existing' })}
      actions={actions}
    />,
  );
  expect(screen.getByRole('link', { name: 'Sohbeti aç' })).toHaveAttribute(
    'href',
    '/mesajlar/existing',
  );
  expect(screen.queryByRole('textbox')).toBeNull();
});
it('boş/500 üstü istek alan hatası verir; Unicode 500 karakter kırpılmadan gönderilir', async () => {
  const start = vi
    .fn<ComposeActions['start']>()
    .mockResolvedValue({ ok: true, data: { conversationId: 'created', mode: 'REQUEST' } });
  renderWithToasts(<ComposeForm target={target()} actions={{ start }} />);
  const input = screen.getByRole('textbox', { name: /Mesajın/ });
  const form = screen.getByRole('button', { name: 'İsteği gönder' }).closest('form')!;
  fireEvent.submit(form);
  expect(start).not.toHaveBeenCalled();
  expect(input).toBeInvalid();
  expect(input).toHaveFocus();
  fireEvent.change(input, { target: { value: '🙂'.repeat(501) } });
  fireEvent.submit(form);
  expect(start).not.toHaveBeenCalled();
  expect(input).toHaveValue('🙂'.repeat(501));
  fireEvent.change(input, { target: { value: ' 🙂'.trim().repeat(500) } });
  await act(async () => fireEvent.submit(form));
  expect(start).toHaveBeenCalledWith({ targetUserId: 'peer', body: '🙂'.repeat(500) });
  expect(router.push).toHaveBeenCalledWith('/mesajlar/created');
});
it('doğrudan mesaj 2000, çift gönderim tek eylem; ağ hatasında metin korunur', async () => {
  const gate = Promise.withResolvers<never>();
  const start = vi.fn<ComposeActions['start']>().mockReturnValue(gate.promise);
  renderWithToasts(<ComposeForm target={target({ mode: 'DIRECT' })} actions={{ start }} />);
  const input = screen.getByRole('textbox', { name: /Mesajın/ }),
    button = screen.getByRole('button', { name: 'Gönder' }),
    form = button.closest('form')!;
  fireEvent.change(input, { target: { value: 'a'.repeat(2001) } });
  fireEvent.submit(form);
  expect(start).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: 'e\u0301'.repeat(2000) } });
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(start).toHaveBeenCalledTimes(1);
  expect(start.mock.calls[0]![0].body).toBe('é'.repeat(2000));
  expect(button).toHaveAttribute('aria-busy', 'true');
  await act(async () => gate.reject(new Error('ağ')));
  expect(input).toHaveValue('e\u0301'.repeat(2000));
  expect(router.push).not.toHaveBeenCalled();
  expect(await screen.findByText(/Beklenmeyen bir sorun/)).toBeVisible();
});
