// @vitest-environment jsdom
import { act } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { renderUi } from '@/test/render';
import { useVisiblePolling } from './use-visible-polling';
const refresh = vi.fn();
function ListRefresher({ desktopOnly }: { desktopOnly?: boolean }) {
  useVisiblePolling(refresh, { desktopOnly });
  return null;
}
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  refresh.mockReset();
});

it('mobilde gizli yan liste zamanlayıcı kurmaz; masaüstüne geçince başlar ve gizlenince durur', async () => {
  vi.useFakeTimers();
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  let desktop = false;
  const listeners = new Set<() => void>();
  const media = {
    get matches() {
      return desktop;
    },
    addEventListener: (_event: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_event: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => media),
  );
  const { unmount } = renderUi(<ListRefresher desktopOnly />);
  await act(async () => vi.advanceTimersByTimeAsync(6000));
  expect(refresh).not.toHaveBeenCalled();
  desktop = true;
  act(() => listeners.forEach((listener) => listener()));
  expect(refresh).toHaveBeenCalledTimes(1);
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(refresh).toHaveBeenCalledTimes(2);
  desktop = false;
  act(() => listeners.forEach((listener) => listener()));
  await act(async () => vi.advanceTimersByTimeAsync(6000));
  expect(refresh).toHaveBeenCalledTimes(2);
  visibility.mockReturnValue('hidden');
  desktop = true;
  act(() => listeners.forEach((listener) => listener()));
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(refresh).toHaveBeenCalledTimes(2);
  visibility.mockReturnValue('visible');
  act(() => document.dispatchEvent(new Event('visibilitychange')));
  expect(refresh).toHaveBeenCalledTimes(3);
  unmount();
  expect(listeners.size).toBe(0);
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(refresh).toHaveBeenCalledTimes(3);
});
it('gizli sekmede liste yenilemez, görünür olunca hemen döner ve kaldırılınca durur', async () => {
  vi.useFakeTimers();
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  const { unmount } = renderUi(<ListRefresher />);
  await act(async () => vi.advanceTimersByTimeAsync(6000));
  expect(refresh).not.toHaveBeenCalled();
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  act(() => document.dispatchEvent(new Event('visibilitychange')));
  expect(refresh).toHaveBeenCalledTimes(1);
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(refresh).toHaveBeenCalledTimes(2);
  unmount();
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(refresh).toHaveBeenCalledTimes(2);
});

it('yenileme sürerken görünürlük dönüşü ikinci istek başlatmaz ve hatada aralık artar', async () => {
  vi.useFakeTimers();
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  const pending = Promise.withResolvers<boolean>();
  refresh
    .mockReturnValueOnce(pending.promise)
    .mockReturnValueOnce(false)
    .mockReturnValueOnce(false)
    .mockReturnValueOnce(false)
    .mockReturnValue(true);
  const { unmount } = renderUi(<ListRefresher />);
  const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));
  await wait(3000);
  visibility.mockReturnValue('hidden');
  act(() => document.dispatchEvent(new Event('visibilitychange')));
  visibility.mockReturnValue('visible');
  act(() => document.dispatchEvent(new Event('visibilitychange')));
  await wait(6000);
  expect(refresh).toHaveBeenCalledTimes(1);
  await act(async () => pending.resolve(false));
  await wait(5999);
  expect(refresh).toHaveBeenCalledTimes(1);
  await wait(1);
  expect(refresh).toHaveBeenCalledTimes(2);
  await wait(11999);
  expect(refresh).toHaveBeenCalledTimes(2);
  await wait(1);
  expect(refresh).toHaveBeenCalledTimes(3);
  await wait(23999);
  expect(refresh).toHaveBeenCalledTimes(3);
  await wait(1);
  expect(refresh).toHaveBeenCalledTimes(4);
  await wait(29999);
  expect(refresh).toHaveBeenCalledTimes(4);
  await wait(1);
  expect(refresh).toHaveBeenCalledTimes(5);
  await wait(3000);
  expect(refresh).toHaveBeenCalledTimes(6);
  unmount();
});
