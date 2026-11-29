import { expect, it } from 'vitest';
import { istanbulDay, istanbulDayStart } from './istanbul-day';

it.each([
  ['2026-11-28T20:59:59.999Z', '2026-11-28', '2026-11-27T21:00:00.000Z'],
  ['2026-11-28T21:00:00.000Z', '2026-11-29', '2026-11-28T21:00:00.000Z'],
  ['2026-11-28T23:59:59.999Z', '2026-11-29', '2026-11-28T21:00:00.000Z'],
  ['2026-12-31T21:00:00.000Z', '2027-01-01', '2026-12-31T21:00:00.000Z'],
  ['2028-02-29T21:00:00.000Z', '2028-03-01', '2028-02-29T21:00:00.000Z'],
])('İstanbul günü ve başlangıcı: %s', (iso, day, start) => {
  const date = new Date(iso);
  expect(istanbulDay(date)).toBe(day);
  expect(istanbulDayStart(date).toISOString()).toBe(start);
  expect(istanbulDayStart(istanbulDayStart(date))).toEqual(istanbulDayStart(date));
});
