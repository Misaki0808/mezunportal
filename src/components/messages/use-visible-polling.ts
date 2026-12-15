'use client';

import { useEffect } from 'react';

import { MESSAGE_POLL_INTERVAL_MS } from '@/contracts/messaging';

export function useVisiblePolling(
  poll: () => void,
  {
    intervalMs = MESSAGE_POLL_INTERVAL_MS,
    desktopOnly = false,
    enabled = true,
  }: { intervalMs?: number; desktopOnly?: boolean; enabled?: boolean } = {},
) {
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const media = desktopOnly ? window.matchMedia('(min-width: 64rem)') : null;
    const visible = () => document.visibilityState === 'visible' && (!media || media.matches);
    const start = () => {
      if (timer === undefined)
        timer = setInterval(() => {
          if (visible()) poll();
        }, intervalMs);
    };
    const stop = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    };
    const update = () => {
      if (visible()) {
        poll();
        start();
      } else stop();
    };
    if (visible()) start();
    document.addEventListener('visibilitychange', update);
    media?.addEventListener('change', update);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', update);
      media?.removeEventListener('change', update);
    };
  }, [poll, intervalMs, desktopOnly, enabled]);
}
