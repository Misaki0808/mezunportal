import { expect, it, vi } from 'vitest';

import { THEME_BROWSER_COLORS } from '@/lib/theme';

vi.mock('next-intl/server', () => ({ getTranslations: async () => (key: string) => key }));

import manifest from './manifest';

it('ana ekrana eklenen uygulama koyu açılır: açılış ve başlık rengi varsayılan tema (kart 662)', async () => {
  const result = await manifest();
  expect(result.background_color).toBe(THEME_BROWSER_COLORS.dark);
  expect(result.theme_color).toBe(THEME_BROWSER_COLORS.dark);
});
