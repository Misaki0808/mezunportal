import { describe, expect, it } from 'vitest';

import {
  DEFAULT_THEME,
  THEME_COOKIE,
  THEME_COOKIE_MAX_AGE_SECONDS,
  parseTheme,
  readThemeFromCookieHeader,
  themeCookieString,
} from './theme';

describe('varsayılan tema', () => {
  it('çerezsiz ziyaretçi için koyudur (kullanıcı kararı, 15 Aralık)', () => {
    expect(DEFAULT_THEME).toBe('dark');
    expect(parseTheme(undefined)).toBe('dark');
    expect(readThemeFromCookieHeader(undefined)).toBe('dark');
  });
});

describe('parseTheme', () => {
  it.each(['system', 'light', 'dark'] as const)('geçerli değer %s aynen döner', (value) => {
    expect(parseTheme(value)).toBe(value);
  });

  it.each([
    undefined,
    null,
    '',
    'Dark',
    'DARK',
    ' dark',
    'auto',
    'sepia',
    '1',
    'dark;x',
    'system ',
  ])('geçersiz çerez (%j) varsayılan koyu olur', (value) => {
    expect(parseTheme(value)).toBe('dark');
  });
});

describe('readThemeFromCookieHeader', () => {
  it('çerez dizgisinden tercihi okur; sıra ve boşluk önemsiz', () => {
    expect(readThemeFromCookieHeader('a=1; theme=dark; b=2')).toBe('dark');
    expect(readThemeFromCookieHeader('theme=light')).toBe('light');
    expect(readThemeFromCookieHeader('b=2;theme=system')).toBe('system');
  });

  it('çerez yok ya da bozuk ise koyu; benzer ada kanmaz', () => {
    expect(readThemeFromCookieHeader('')).toBe('dark');
    expect(readThemeFromCookieHeader(null)).toBe('dark');
    expect(readThemeFromCookieHeader('theme=mor')).toBe('dark');
    expect(readThemeFromCookieHeader('mytheme=light; themes=light')).toBe('dark');
    expect(readThemeFromCookieHeader('theme')).toBe('dark');
  });

  it('açıkça seçilen açık ve sistem korunur', () => {
    expect(readThemeFromCookieHeader('theme=light')).toBe('light');
    expect(readThemeFromCookieHeader('a=1; theme=system')).toBe('system');
  });
});

describe('themeCookieString', () => {
  it('bir yıl, kök yol, SameSite=Lax; httpOnly değil (istemci yazar)', () => {
    const value = themeCookieString('dark', false);
    expect(value).toBe(
      `${THEME_COOKIE}=dark; Path=/; Max-Age=${THEME_COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`,
    );
    expect(THEME_COOKIE_MAX_AGE_SECONDS).toBe(31_536_000);
    expect(value).not.toMatch(/HttpOnly/i);
  });

  it('Secure yalnız https’te eklenir', () => {
    expect(themeCookieString('light', true)).toMatch(/; Secure$/);
    expect(themeCookieString('light', false)).not.toMatch(/Secure/);
  });

  it('yazılan çerez geri okununca aynı tercihi verir', () => {
    for (const theme of ['system', 'light', 'dark'] as const)
      expect(readThemeFromCookieHeader(themeCookieString(theme, false))).toBe(theme);
  });
});
