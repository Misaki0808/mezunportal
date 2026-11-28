'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/**
 * Sohbet listesinin periyodik yenilemesi (kart 582): yalnız sayfa görünürken sunucu çıktısını tazeler, sekme gizliyken durur,
 * görünür olunca hemen yeniler. Canlı bağlantı (websocket/SSE) yoktur. Açık sohbetin mesajları kendi hafif GET'iyle gelir.
 */
export function ListRefresher({ intervalMs }: { intervalMs: number }) {
  const router = useRouter();
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      if (timer === undefined) timer = setInterval(() => router.refresh(), intervalMs);
    };
    const stop = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        router.refresh();
        start();
      } else stop();
    };
    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [router, intervalMs]);
  return null;
}
