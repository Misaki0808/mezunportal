import 'server-only';

import { SLOT_HORIZON_DAYS } from '@/contracts/appointment';
import type { MeetingModeName } from '@/contracts/mentor-directory';
import type { Prisma } from '@/generated/prisma/client';

import { hasCapacity } from '../rules/appointmentLifecycle';
import { generateSlots, monthKey, monthRange, type BusyInterval } from '../rules/appointmentSlots';
import { approvedCountsThisMonth, CAPACITY_STATUSES } from './mentor-load';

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

/** Ufuktaki takvim ayları: anahtar ve o aydan bir an. */
function horizonMonths(now: Date): Map<string, Date> {
  const months = new Map<string, Date>();
  for (let day = 0; day <= SLOT_HORIZON_DAYS + 1; day += 7) {
    const date = new Date(now.getTime() + day * DAY);
    if (!months.has(monthKey(date))) months.set(monthKey(date), date);
  }
  return months;
}

/** Mentor başına kapasitesi dolmuş ufuk ayları; sorgu sayısı ay sayısıdır, mentor sayısı değil. */
async function fullMonthsOf(tx: Tx, mentors: readonly SlotMentor[], now: Date) {
  const ids = mentors.map((mentor) => mentor.userId);
  const full = new Map(ids.map((id) => [id, new Set<string>()]));
  for (const [key, date] of horizonMonths(now)) {
    const used = await approvedCountsThisMonth(tx, ids, date);
    for (const mentor of mentors)
      if (!hasCapacity(used.get(mentor.userId) ?? 0, mentor.monthlyCapacity))
        full.get(mentor.userId)!.add(key);
  }
  return full;
}

function byMentor<T extends { mentorId: string }>(rows: readonly T[]) {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const list = grouped.get(row.mentorId);
    if (list) list.push(row);
    else grouped.set(row.mentorId, [row]);
  }
  return grouped;
}

/** Saati tutan randevu: onaylı ya da süresi dolmamış talep. */
export const openAt = (now: Date) =>
  ({
    OR: [{ status: 'CONFIRMED' }, { status: 'REQUESTED', expiresAt: { gt: now } }],
  }) satisfies Prisma.AppointmentWhereInput;

/**
 * Bakan kişinin kendi açık randevuları, iki rolde de: aldığı ve (mentorsa) verdiği. Bu aralıklarla kesişen saat ona
 * hiçbir mentorda açık görünmez, çünkü kişi aynı anda iki görüşmede olamaz. Tek sorgu.
 */
export function viewerBusyOf(
  tx: Pick<Tx, 'appointment'>,
  viewerId: string,
  now: Date,
): Promise<BusyInterval[]> {
  return tx.appointment.findMany({
    where: {
      endsAt: { gt: now },
      AND: [{ OR: [{ menteeId: viewerId }, { mentorId: viewerId }] }, openAt(now)],
    },
    select: { startsAt: true, endsAt: true },
  });
}

type Booked = BusyInterval & { mentorId: string; menteeId: string };

/** Mentorun dolu aralıkları: verdiği görüşmeler ve kendi aldığı randevular. */
function busyByMentor(rows: readonly Booked[], ids: ReadonlySet<string>) {
  const busy = new Map<string, BusyInterval[]>();
  const add = (id: string, interval: BusyInterval) => {
    const list = busy.get(id);
    if (list) list.push(interval);
    else busy.set(id, [interval]);
  };
  for (const row of rows) {
    if (ids.has(row.mentorId)) add(row.mentorId, row);
    if (ids.has(row.menteeId)) add(row.menteeId, row);
  }
  return busy;
}

type SlotOptions = {
  /** `viewerBusyOf` sonucu. Zorunlu: unutulursa karttaki ya da formdaki saat gönderilince reddedilir. */
  viewerBusy: readonly BusyInterval[];
  /** `false` yalnız talep doğrulamasında: dolu saati veritabanı kısıtı reddeder ve hata kodu ondan çıkar. */
  excludeBusy?: boolean;
  /** Yalnız bu biçimlerden birinde açık saatler. Biçimi boş kural mentorun bütün biçimlerine açıktır. */
  modes?: readonly MeetingModeName[];
  /** Mentor başına yalnız bu kadar en yakın saat üretilir. */
  limit?: number;
};

/**
 * Randevu formunun gördüğü seçilebilir saatler: kurallar, açık randevular, kapasite ve ufuk. Toplu çalışır (dizin
 * kartları): sorgu sayısı mentor sayısıyla büyümez.
 */
export async function slotsByMentor(
  tx: Tx,
  mentors: readonly SlotMentor[],
  now: Date,
  { viewerBusy, excludeBusy = true, modes, limit }: SlotOptions,
) {
  const ids = mentors.map((mentor) => mentor.userId);
  const rules = await tx.availabilityRule.findMany({ where: { mentorId: { in: ids } } });
  const booked = excludeBusy
    ? await tx.appointment.findMany({
        where: {
          endsAt: { gt: now },
          AND: [{ OR: [{ mentorId: { in: ids } }, { menteeId: { in: ids } }] }, openAt(now)],
        },
        select: { mentorId: true, menteeId: true, startsAt: true, endsAt: true },
      })
    : [];
  const fullMonths = await fullMonthsOf(tx, mentors, now);
  const rulesOf = byMentor(rules);
  const busyOf = busyByMentor(booked, new Set(ids));
  return new Map(
    mentors.map((mentor) => {
      const own = rulesOf.get(mentor.userId) ?? [];
      const full = fullMonths.get(mentor.userId)!;
      const offered = mentor.meetingModes as MeetingModeName[];
      return [
        mentor.userId,
        {
          rules: own,
          fullMonths: full,
          slots: generateSlots({
            rules: own.map((rule) => ({
              weekday: rule.weekday,
              startMinute: rule.startMinute,
              endMinute: rule.endMinute,
              mode: rule.mode,
            })),
            sessionMinutes: mentor.sessionMinutes,
            meetingModes: modes ? offered.filter((mode) => modes.includes(mode)) : offered,
            now,
            busy: [...(busyOf.get(mentor.userId) ?? []), ...viewerBusy],
            pausedUntil: mentor.pausedUntil,
            fullMonths: full,
            limit,
          }),
        },
      ] as const;
    }),
  );
}

/** Tek mentor için `slotsByMentor`. */
export async function slotsOf(tx: Tx, mentor: SlotMentor, now: Date, options: SlotOptions) {
  return (await slotsByMentor(tx, [mentor], now, options)).get(mentor.userId)!;
}
