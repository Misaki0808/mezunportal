import type { MetadataRoute } from 'next';
import { getTranslations } from 'next-intl/server';

import { THEME_BROWSER_COLORS } from '@/lib/theme';

// “Ana ekrana ekle” ile uygulama gibi açılır (docs/design.md). Site koyu açıldığı için açılış ekranı ve başlık çubuğu da
// koyudur (açık zeminle başlayıp koyuya dönmesin); renkler globals.css token'larıdır.
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const t = await getTranslations({ locale: 'tr', namespace: 'metadata' });

  return {
    name: t('title'),
    short_name: t('title'),
    description: t('description'),
    lang: 'tr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: THEME_BROWSER_COLORS.dark,
    theme_color: THEME_BROWSER_COLORS.dark,
    icons: [
      { src: '/icons/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
