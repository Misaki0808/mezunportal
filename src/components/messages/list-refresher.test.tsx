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
  router.refresh.mockClear();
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
