import { describe, expect, it } from 'vitest';

import { bookingHref, bookingPreset } from './booking-link';

describe('randevu formu bağlantısı', () => {
  it('görülen saati ve süzgeçteki biçimi taşır; ikisi de yoksa yalın adres kalır', () => {
    const time = new Date('2030-06-18T11:00:00Z');
    expect(bookingHref('m1')).toBe('/randevu-al/m1');
    expect(bookingHref('m1', null)).toBe('/randevu-al/m1');
    expect(bookingHref('m1', time)).toBe('/randevu-al/m1?saat=2030-06-18T11%3A00%3A00.000Z');
    expect(bookingHref('m1', time, 'IN_PERSON')).toBe(
      '/randevu-al/m1?saat=2030-06-18T11%3A00%3A00.000Z&bicim=IN_PERSON',
    );
  });

  it('bağlantının yazdığını okur', () => {
    const url = new URL(
      bookingHref('m1', new Date('2030-06-18T11:00:00Z'), 'ONLINE'),
      'http://localhost',
    );
    expect(bookingPreset(Object.fromEntries(url.searchParams))).toEqual({
      startsAt: '2030-06-18T11:00:00.000Z',
      mode: 'ONLINE',
    });
  });

  it.each([
    ['boş', {}],
    ['metin', { saat: 'yarın', bicim: 'telefon' }],
    ['yalnız gün', { saat: '2030-06-18' }],
    ['olmayan tarih', { saat: '2030-02-30T11:00:00.000Z' }],
    ['uzun kesir', { saat: `2030-06-18T11:00:00.000${'0'.repeat(150)}1Z` }],
    ['mikrosaniye', { saat: '2030-06-18T11:00:00.000001Z' }],
    ['kesirsiz', { saat: '2030-06-18T11:00:00Z' }],
    ['saniyesiz', { saat: '2030-06-18T11:00Z' }],
    ['küçük harfli biçim', { bicim: 'online' }],
    ['tekrarlanan', { saat: ['2030-06-18T11:00:00.000Z', 'x'], bicim: ['ONLINE', 'ONLINE'] }],
  ])('bozuk parametre yok sayılır: %s', (_, params) => {
    expect(bookingPreset(params)).toEqual({});
  });
});
