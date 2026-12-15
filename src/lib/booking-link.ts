/**
 * Randevu formu bağlantısı. `saat` kullanıcının gördüğü ilk açık saat, `bicim` süzgeçte seçili tek görüşme biçimidir.
 * İkisi de yalnız ÖN SEÇİM ipucudur: form saati sunucunun ürettiği listede arar, talep sunucuda yeniden doğrulanır.
 */
import { z } from 'zod';

import { MEETING_MODES, type MeetingModeName } from '@/contracts/mentor-directory';

export type BookingPreset = { startsAt?: string; mode?: MeetingModeName };

export function bookingHref(
  mentorId: string,
  startsAt?: Date | null,
  mode?: MeetingModeName,
): string {
  const params = new URLSearchParams();
  if (startsAt) params.set('saat', new Date(startsAt).toISOString());
  if (mode) params.set('bicim', mode);
  const query = params.toString();
  return `/randevu-al/${mentorId}${query ? `?${query}` : ''}`;
}

/** Yalnız `bookingHref`in yazdığı biçim (milisaniye, UTC): uzun kesir yuvarlanıp listedeki bir saate dönüşmesin. */
const presetTime = z.iso.datetime({ precision: 3 });
const presetMode = z.enum(MEETING_MODES);

/** Bozuk, tekrarlanmış ya da tanınmayan değer hata vermez, yok sayılır. */
export function bookingPreset(
  params: Record<string, string | string[] | undefined>,
): BookingPreset {
  const time = presetTime.safeParse(params.saat);
  const mode = presetMode.safeParse(params.bicim);
  return {
    ...(time.success ? { startsAt: time.data } : {}),
    ...(mode.success ? { mode: mode.data } : {}),
  };
}
