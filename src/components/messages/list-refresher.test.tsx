// @vitest-environment jsdom
import { act } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { renderUi } from '@/test/render';
import { ListRefresher } from './list-refresher';
const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  router.refresh.mockClear();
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
  const { unmount } = renderUi(<ListRefresher intervalMs={30000} desktopOnly />);
  await act(async () => vi.advanceTimersByTimeAsync(60000));
  expect(router.refresh).not.toHaveBeenCalled();
  desktop = true;
  act(() => listeners.forEach((listener) => listener()));
  expect(router.refresh).toHaveBeenCalledTimes(1);
  await act(async () => vi.advanceTimersByTimeAsync(30000));
  expect(router.refresh).toHaveBeenCalledTimes(2);
  desktop = false;
  act(() => listeners.forEach((listener) => listener()));
  await act(async () => vi.advanceTimersByTimeAsync(60000));
  expect(router.refresh).toHaveBeenCalledTimes(2);
  visibility.mockReturnValue('hidden');
  desktop = true;
  act(() => listeners.forEach((listener) => listener()));
  await act(async () => vi.advanceTimersByTimeAsync(30000));
  expect(router.refresh).toHaveBeenCalledTimes(2);
  visibility.mockReturnValue('visible');
  act(() => document.dispatchEvent(new Event('visibilitychange')));
  expect(router.refresh).toHaveBeenCalledTimes(3);
  unmount();
  expect(listeners.size).toBe(0);
  await act(async () => vi.advanceTimersByTimeAsync(30000));
  expect(router.refresh).toHaveBeenCalledTimes(3);
});
it('gizli sekmede liste yenilemez, görünür olunca hemen döner ve kaldırılınca durur', async () => {
  vi.useFakeTimers();
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  const { unmount } = renderUi(<ListRefresher intervalMs={30000} />);
  await act(async () => vi.advanceTimersByTimeAsync(60000));
  expect(router.refresh).not.toHaveBeenCalled();
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  act(() => document.dispatchEvent(new Event('visibilitychange')));
  expect(router.refresh).toHaveBeenCalledTimes(1);
  await act(async () => vi.advanceTimersByTimeAsync(30000));
  expect(router.refresh).toHaveBeenCalledTimes(2);
  unmount();
  await act(async () => vi.advanceTimersByTimeAsync(30000));
  expect(router.refresh).toHaveBeenCalledTimes(2);
});
