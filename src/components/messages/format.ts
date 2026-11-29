const ZONE = 'Europe/Istanbul';
const clock = new Intl.DateTimeFormat('tr-TR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: ZONE,
});
const day = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', timeZone: ZONE });
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE });

/** Liste satırı zamanı: bugünse saat, değilse gün ve ay (İstanbul saati). */
export function listTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  return dayKey.format(date) === dayKey.format(now) ? clock.format(date) : day.format(date);
}

/** Mesaj balonu saati. */
export function messageTime(iso: string): string {
  return clock.format(new Date(iso));
}

/** Gün ayırıcı başlığı için gün anahtarı (`YYYY-MM-DD`, İstanbul). */
export function dayOf(iso: string): string {
  return dayKey.format(new Date(iso));
}

export function dayLabel(iso: string): string {
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    weekday: 'long',
    timeZone: ZONE,
  }).format(new Date(iso));
}
