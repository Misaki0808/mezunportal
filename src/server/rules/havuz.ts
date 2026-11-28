/** Yeni soru ve yanıtların herkese açılmadan önce beklediği süre. */
export const HAVUZ_PUBLICATION_DELAY_MS = 15 * 60 * 1000;

/** Eşleşme bir suçlama değildir: içerik, bölüm yöneticisinin incelemesine gider. */
export const HAVUZ_REVIEW_TERMS = [
  'toplaniyoruz',
  'bulusalim',
  'bulusuyoruz',
  'meydan',
  'eylem',
  'yuruyus',
  'boykot',
] as const;

/** Türkçe I/İ ve aksan farkları birleştirilir; kısmi sözcük eşleşmesi yapılmaz. */
export function requiresHavuzReview(text: string): boolean {
  const normalized = text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('tr-TR')
    .replaceAll('ı', 'i');
  const words = normalized.match(/\p{L}+/gu) ?? [];
  return words.some((word) => (HAVUZ_REVIEW_TERMS as readonly string[]).includes(word));
}
