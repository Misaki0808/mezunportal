import 'server-only';

import { SLOT_HORIZON_DAYS } from '@/contracts/appointment';
import type { MeetingModeName } from '@/contracts/mentor-directory';
import type { Prisma } from '@/generated/prisma/client';

import { hasCapacity } from '../rules/appointmentLifecycle';
import { generateSlots, monthKey, monthRange } from '../rules/appointmentSlots';
import { CAPACITY_STATUSES } from './mentor-load';

/**
 * Mentorun seçilebilir saat hesabı. Randevu motoru (`appointment`) ve ana sayfa önerisi (`mentor-directory`) AYNI kuralı
 * kullansın diye ayrı modüldür: önerilen mentorun formu boş açılmaz. Yetki denetimi çağırana aittir.
 */
type Tx = Prisma.TransactionClient;
const DAY = 86_400_000;

export type SlotMentor = {
  userId: string;
  monthlyCapacity: number;
  sessionMinutes: number;
  meetingModes: readonly string[];
  pausedUntil: Date | null;
};

export async function confirmedInMonth(tx: Tx, mentorId: string, date: Date): Promise<number> {
  const { from, to } = monthRange(date);
  return tx.appointment.count({
    where: { mentorId, status: { in: [...CAPACITY_STATUSES] }, startsAt: { gte: from, lt: to } },
  });
}

/** Önümüzdeki ufuktaki takvim aylarından kapasitesi dolmuş olanlar. */
async function fullMonthsOf(tx: Tx, mentorId: string, monthlyCapacity: number, now: Date) {
  const full = new Set<string>();
  const seen = new Set<string>();
  for (let day = 0; day <= SLOT_HORIZON_DAYS + 1; day += 7) {
    const date = new Date(now.getTime() + day * DAY);
    const key = monthKey(date);
    if (seen.has(key)) continue;
    seen.add(key);
    if (!hasCapacity(await confirmedInMonth(tx, mentorId, date), monthlyCapacity)) full.add(key);
  }
  return full;
}

/** Randevu formunun gördüğü seçilebilir saatler: kurallar, açık randevular, kapasite ve ufuk. */
export async function slotsOf(tx: Tx, mentor: SlotMentor, now: Date, excludeBusy = true) {
  const rules = await tx.availabilityRule.findMany({ where: { mentorId: mentor.userId } });
  const busy = await (excludeBusy
    ? tx.appointment.findMany({
        where: {
          mentorId: mentor.userId,
          status: { in: ['REQUESTED', 'CONFIRMED'] },
          endsAt: { gt: now },
        },
        select: { startsAt: true, endsAt: true },
      })
    : Promise.resolve([]));
  const fullMonths = await fullMonthsOf(tx, mentor.userId, mentor.monthlyCapacity, now);
  return {
    rules,
    fullMonths,
    slots: generateSlots({
      rules: rules.map((rule) => ({
        weekday: rule.weekday,
        startMinute: rule.startMinute,
        endMinute: rule.endMinute,
        mode: rule.mode,
      })),
      sessionMinutes: mentor.sessionMinutes,
      meetingModes: mentor.meetingModes as MeetingModeName[],
      now,
      busy,
      pausedUntil: mentor.pausedUntil,
      fullMonths,
    }),
  };
}
