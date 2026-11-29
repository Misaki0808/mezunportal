import { describe, expect, it } from 'vitest';
import { HAVUZ_PUBLICATION_DELAY_MS, requiresHavuzReview } from './havuz';

describe('Havuz yayın incelemesi', () => {
  it('tek bekleme süresi 15 dakikadır', () => {
    expect(HAVUZ_PUBLICATION_DELAY_MS).toBe(15 * 60 * 1000);
  });
  it.each([
    'TOPLANIYORUZ',
    'BULUŞALIM',
    'buluşuyoruz',
    'MEYDAN',
    'EYLEM',
    'YÜRÜYÜŞ',
    'boykot',
    'YÛRÛYÛŞ',
    'MEYDANDA',
    'eylemde',
    'yürüyüşe',
  ])('Türkçe eşleşme: %s', (text) => {
    expect(requiresHavuzReview(text)).toBe(true);
  });
  it('normal kampüs sorusunu ve sözcük ortasındaki benzer dizileri işaretlemez', () => {
    expect(requiresHavuzReview('Fen fakültesi nerede?')).toBe(false);
    expect(requiresHavuzReview('deneyimler nerede?')).toBe(false);
  });
});
