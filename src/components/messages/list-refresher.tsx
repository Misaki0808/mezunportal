'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/**
 * Sohbet listesinin periyodik yenilemesi (kart 582): yalnız sayfa görünürken sunucu çıktısını tazeler, sekme gizliyken durur,
 * görünür olunca hemen yeniler. Canlı bağlantı (websocket/SSE) yoktur. Açık sohbetin mesajları kendi hafif GET'iyle gelir.
 */
export function ListRefresher({
  intervalMs,
  desktopOnly = false,
}: {
  intervalMs: number;
  desktopOnly?: boolean;
}) {
  const router = useRouter();
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const media = desktopOnly ? window.matchMedia('(min-width: 64rem)') : null;
    const visible = () => document.visibilityState === 'visible' && (!media || media.matches);
    const start = () => {
      if (timer === undefined)
        timer = setInterval(() => {
          if (visible()) router.refresh();
        }, intervalMs);
    };
    const stop = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => {
      if (visible()) {
        router.refresh();
        start();
      } else stop();
    };
    if (visible()) start();
    document.addEventListener('visibilitychange', onVisibility);
    media?.addEventListener('change', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      media?.removeEventListener('change', onVisibility);
    };
  }, [router, intervalMs, desktopOnly]);
  return null;
}
