'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { MESSAGE_UNREAD_POLL_INTERVAL_MS, messageUnreadSchema } from '@/contracts/messaging';

const UNREAD_CHANGED = 'message-unread-changed';
export function refreshMessageUnreadCount() {
  window.dispatchEvent(new Event(UNREAD_CHANGED));
}

/**
 * Gezinmedeki okunmamış mesaj sayısı (kart 582): sunucunun verdiği ilk sayı + 60 sn'de bir, odağa dönüşte ve sayfa değişince
 * küçük bir GET. Yalnız sayfa görünürken yenilenir; canlı bağlantı yoktur. Sayı süs bilgidir: ağ hatası sayfayı bozmaz.
 */
export function useMessageUnreadCount(initial: number, refreshEnabled: boolean): number {
  const pathname = usePathname();
  const [seen, setSeen] = useState(initial);
  const [fetched, setFetched] = useState<number | null>(null);
  // Sunucunun verdiği sayı değişince (yeni düzen çizimi) istemcinin getirdiği değer atılır.
  if (seen !== initial) {
    setSeen(initial);
    setFetched(null);
  }
  const first = useRef(true);

  useEffect(() => {
    if (!refreshEnabled) return;
    let request: AbortController | undefined;
    const cancel = () => request?.abort();
    async function refresh() {
      cancel();
      request = new AbortController();
      const { signal } = request;
      try {
        const response = await fetch('/api/mesajlar/okunmamis', {
          cache: 'no-store',
          credentials: 'same-origin',
          signal,
        });
        if (!response.ok) return;
        const parsed = messageUnreadSchema.safeParse(await response.json());
        if (!signal.aborted && parsed.success) setFetched(parsed.data.unread);
      } catch {
        // Rozet süs bilgidir; bir sonraki fırsatta yenilenir.
      }
    }
    if (first.current) first.current = false;
    else void refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const timer = setInterval(onVisible, MESSAGE_UNREAD_POLL_INTERVAL_MS);
    window.addEventListener('focus', onVisible);
    window.addEventListener(UNREAD_CHANGED, onVisible);
    window.addEventListener('pagehide', cancel);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancel();
      clearInterval(timer);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener(UNREAD_CHANGED, onVisible);
      window.removeEventListener('pagehide', cancel);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [pathname, refreshEnabled]);

  return refreshEnabled ? (fetched ?? initial) : 0;
}
