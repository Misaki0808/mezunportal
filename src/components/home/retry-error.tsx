'use client';

import { useRouter } from 'next/navigation';

import { ErrorState } from '@/components/ui';
import type { ErrorCode } from '@/lib/errors';

/** Ana sayfa kartı içi okuma hatası: kodlu metin ve "Tekrar dene". Odak, yenilemede kalan `focusId` başlığına taşınır. */
export function RetryError({ errorCode, focusId }: { errorCode: ErrorCode; focusId: string }) {
  const router = useRouter();
  return (
    <ErrorState
      className="py-4"
      errorCode={errorCode}
      onRetry={() => {
        document.getElementById(focusId)?.focus();
        router.refresh();
      }}
    />
  );
}
