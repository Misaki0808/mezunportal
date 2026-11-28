/** İstanbul takvimi (UTC+3 sabit, yaz saati yok); saat çağırandan gelir. */
const OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Anın İstanbul günü (`YYYY-MM-DD`). */
export function istanbulDay(date: Date): string {
  return new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** İstanbul 00:00'ın UTC anı; takvim günüyle sıfırlanan sayaçların ortak başlangıcı. */
export function istanbulDayStart(date: Date): Date {
  return new Date(Math.floor((date.getTime() + OFFSET_MS) / DAY_MS) * DAY_MS - OFFSET_MS);
}
