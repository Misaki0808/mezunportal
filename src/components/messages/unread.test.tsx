// @vitest-environment jsdom
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { renderUi } from '@/test/render';
import { refreshMessageUnreadCount, useMessageUnreadCount } from './unread';
const navigation = vi.hoisted(() => ({ path: '/mesajlar' }));
vi.mock('next/navigation', () => ({ usePathname: () => navigation.path }));
const fetchMock = vi.fn();
const Probe = ({ initial = 3, enabled = true }) => (
  <output>{useMessageUnreadCount(initial, enabled)}</output>
);
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({ unread: 7 }) });
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  navigation.path = '/mesajlar';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it('ilk sunucu sayısı,60 saniyede hafif GET; gizlide durur, odağa dönünce yeniler', async () => {
  const { unmount } = renderUi(<Probe />);
  expect(screen.getByRole('status')).toHaveTextContent('3');
  expect(fetchMock).not.toHaveBeenCalled();
  await act(async () => vi.advanceTimersByTimeAsync(60000));
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/mesajlar/okunmamis',
    expect.objectContaining({ cache: 'no-store', credentials: 'same-origin' }),
  );
  expect(screen.getByRole('status')).toHaveTextContent('7');
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  await act(async () => vi.advanceTimersByTimeAsync(120000));
  expect(fetchMock).toHaveBeenCalledTimes(1);
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  await act(async () => document.dispatchEvent(new Event('visibilitychange')));
  expect(fetchMock).toHaveBeenCalledTimes(2);
  unmount();
  await act(async () => vi.advanceTimersByTimeAsync(60000));
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
it('yanlış yanıt ve ağ hatasında sayı korunur, güncel sunucu sayısı yenilenir, kapalıysa0', async () => {
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ unread: 'sızıntı' }) });
  const { rerender } = renderUi(<Probe />);
  await act(async () => vi.advanceTimersByTimeAsync(60000));
  expect(screen.getByRole('status')).toHaveTextContent('3');
  fetchMock.mockRejectedValue(new Error('ağ'));
  await act(async () => vi.advanceTimersByTimeAsync(60000));
  expect(screen.getByRole('status')).toHaveTextContent('3');
  rerender(<Probe initial={9} />);
  expect(screen.getByRole('status')).toHaveTextContent('9');
  rerender(<Probe initial={9} enabled={false} />);
  expect(screen.getByRole('status')).toHaveTextContent('0');
});

it('sayfa gizlenirken bekleyen sayaç isteğini iptal eder, geri dönünce yenileyebilir', async () => {
  const { resolve, promise } = Promise.withResolvers<Response>();
  fetchMock.mockReturnValueOnce(promise);
  const { unmount } = renderUi(<Probe />);
  await act(async () => window.dispatchEvent(new Event('focus')));
  const signal: AbortSignal = fetchMock.mock.calls[0]![1].signal;
  expect(signal.aborted).toBe(false);
  act(() => window.dispatchEvent(new Event('pagehide')));
  expect(signal.aborted).toBe(true);
  await act(async () => resolve(Response.json({ unread: 99 })));
  expect(screen.getByRole('status')).toHaveTextContent('3');

  await act(async () => window.dispatchEvent(new Event('focus')));
  expect(screen.getByRole('status')).toHaveTextContent('7');
  const next: AbortSignal = fetchMock.mock.calls[1]![1].signal;
  unmount();
  expect(next.aborted).toBe(true);
});

it('sohbette okundu bildirimi 60 saniye beklemeden rozeti yeniler', async () => {
  renderUi(<Probe />);
  fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ unread: 0 }) });
  await act(async () => refreshMessageUnreadCount());
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('status')).toHaveTextContent('0');
});
