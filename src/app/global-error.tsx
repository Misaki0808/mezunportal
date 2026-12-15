'use client';

import Link from 'next/link';
import { useState } from 'react';
import { BrandLogo } from '@/components/brand/logo';
import { DEFAULT_THEME, THEMES, THEME_COOKIE, readThemeFromCookieHeader } from '@/lib/theme';
import messages from '../../messages/tr.json';
import './globals.css';

// Kök hata belgesi sunucudan gelirse bu sabit betik, gövde çizilmeden önce çalışır.
const themeBeforePaint = `(() => {
  for (const part of document.cookie.split(';')) {
    const at = part.indexOf('=');
    if (at < 0 || part.slice(0, at).trim() !== ${JSON.stringify(THEME_COOKIE)}) continue;
    const theme = part.slice(at + 1).trim();
    if (${JSON.stringify(THEMES)}.includes(theme)) document.documentElement.dataset.theme = theme;
    break;
  }
})();`;

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = messages.errorBoundary;
  // Next.js bu ekranı tarayıcıda kurduğunda belge ilk render'da çerezdeki temayı alır.
  const [theme] = useState(() =>
    typeof document === 'undefined' ? DEFAULT_THEME : readThemeFromCookieHeader(document.cookie),
  );
  return (
    <html lang="tr" data-theme={theme} suppressHydrationWarning>
      <head>
        <script>{themeBeforePaint}</script>
      </head>
      <body>
        <header className="border-b border-border px-5 py-4">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center"
            aria-label={messages.nav.brand}
          >
            <BrandLogo className="h-7 w-auto" />
          </Link>
        </header>
        <main className="mx-auto max-w-xl px-5 py-16">
          <h1 className="text-3xl font-semibold">{t.title}</h1>
          <p className="mt-4 text-fg-muted">{t.description}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              className="min-h-11 rounded-control bg-primary px-5 font-semibold text-on-primary"
              onClick={reset}
            >
              {t.retry}
            </button>
            <Link
              className="inline-flex min-h-11 items-center rounded-control border border-border px-5"
              href="/"
            >
              {t.home}
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
