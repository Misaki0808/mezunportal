'use client';

import { useEffect, useRef } from 'react';

import { MESSAGE_POLL_INTERVAL_MS } from '@/contracts/messaging';

export function useVisiblePolling(
  poll: () => boolean | void | Promise<boolean | void>,
  {
    intervalMs = MESSAGE_POLL_INTERVAL_MS,
    desktopOnly = false,
    enabled = true,
  }: { intervalMs?: number; desktopOnly?: boolean; enabled?: boolean } = {},
) {
  const inFlight = useRef(false);
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let interval = intervalMs;
    let active = true;
    const maxInterval = Math.max(intervalMs, 30_000);
    const media = desktopOnly ? window.matchMedia('(min-width: 64rem)') : null;
    const visible = () => document.visibilityState === 'visible' && (!media || media.matches);
    const stop = () => {
      clearTimeout(timer);
      timer = undefined;
    };
    const schedule = () => {
      stop();
      if (active && visible()) timer = setTimeout(() => void run(), interval);
    };
    async function run() {
      if (!active || !visible()) return;
      if (inFlight.current) {
        schedule();
        return;
      }
      stop();
      inFlight.current = true;
      let success = false;
      try {
        success = (await poll()) !== false;
      } catch {
        // İstek başarısızken bir sonraki turu daha seyrek çalıştır.
      } finally {
        inFlight.current = false;
        interval = success ? intervalMs : Math.min(interval * 2, maxInterval);
        schedule();
      }
    }
    const update = () => {
      if (visible()) void run();
      else stop();
    };
    schedule();
    document.addEventListener('visibilitychange', update);
    media?.addEventListener('change', update);
    return () => {
      active = false;
      stop();
      document.removeEventListener('visibilitychange', update);
      media?.removeEventListener('change', update);
    };
  }, [poll, intervalMs, desktopOnly, enabled]);
}
