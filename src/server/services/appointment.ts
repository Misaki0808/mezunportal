import 'server-only';
import { hasRequestBlock } from './request-block';
import { requestedStudentSummary } from './feedback-summary';
import { photoSources } from './photo-presentation';
import { emitEvent } from './event';

import {
  APPOINTMENT_REQUEST_RATE_LIMIT,
  SLOT_HORIZON_DAYS,
  appointmentIdSchema,
  appointmentPageSchema,
  appointmentViewSchema,
  cancelAppointmentSchema,
  listMyAppointmentsSchema,
  listSlotsSchema,
  mentorSettingsViewSchema,
  requestAppointmentSchema,
  respondAppointmentSchema,
  saveAvailabilitySchema,
  saveMentorSettingsSchema,
  setMeetLinkSchema,
  setMentorActiveSchema,
  setPauseSchema,
  slotListSchema,
  type AppointmentPage,
  type AppointmentView,
  type CancelAppointmentInput,
  type ListMyAppointmentsInput,
  type ListSlotsInput,
  type MentorSettingsView,
  type RequestAppointmentInput,
  type RespondAppointmentInput,
  type SaveAvailabilityInput,
  type SaveMentorSettingsInput,
  type SetMeetLinkInput,
  type SetMentorActiveInput,
  type SetPauseInput,
  type SlotList,
  type AppointmentIdInput,
} from '@/contracts/appointment';
import { Prisma, type PrismaClient } from '@/generated/prisma/client';
import {
  codedConflict,
  codedForbidden,
  codedNotFound,
  codedValidation,
  isCodedError,
} from '@/lib/errors';

import type { CalendarPort } from '../external/calendar/types';
import { loadActor, type Actor } from '../permissions/actor';
import { errorForDenyReason } from '../permissions/guards';
import {
  canTransition,
  computeExpiresAt,
  hasCapacity,
  isCancellable,
  isExpired,
  needsImmediateReminder,
} from '../rules/appointmentLifecycle';
import { findSlot, monthKey } from '../rules/appointmentSlots';
import { evaluateAccess } from '../rules/authorization';
import { computeClassStanding } from '../rules/classYear';
import { studentMentorEligibility } from '../rules/profileCompletion';
import { buildIcs } from '../rules/ics';
import type { AppointmentNotice, AppointmentNotifier } from './appointment-notifier';
import { stageAppointmentNotices } from './notification-intent';
import { viewerUniversityIds } from './search';
import { confirmedInMonth, openAt, slotsOf, viewerBusyOf } from './appointment-slots';
import { ensureMentorProfile, setMentorProfileActive } from './mentor-status';
import { consumeRateLimit } from './rateLimit';
import { visibleMentorWhere } from './mentor-directory';
import { requireConsent } from './privacy';

/**
 * Randevu motoru (P1-10). Kimlik yalnız `userId`'dir (oturumdan); yetki işlemin içinde güncel veriyle yeniden yüklenir.
 * Durum değişikliği ve kapasite/çakışma denetimi TEK işlemdedir; çakışmanın son sözü veritabanı exclusion
 * constraint'idir. Bildirimler commit'ten SONRA en iyi gayretle gider. Takvim çağrısı istek içinde değil `appointment-jobs`
 * süpürmesinde yapılır (dış servis çökse de onay bozulmaz).
 */
export type AppointmentDeps = {
  db: PrismaClient;
  now?: () => Date;
  /** Kapalıysa `null`: online randevu yine onaylanır, mentor linki elle ekler. */
  calendar: CalendarPort | null;
  notifier: AppointmentNotifier;
};
export type Tx = Prisma.TransactionClient;
const TX = { timeout: 20_000, maxWait: 10_000 } as const;
export const nowOf = (deps: Pick<AppointmentDeps, 'now'>) => (deps.now ?? (() => new Date()))();
const DAY = 86_400_000;
const PAUSE_MAX_DAYS = 365;

// ---------------------------------------------------------------------------------------------
// Ortak yardımcılar
// ---------------------------------------------------------------------------------------------

/**
 * Askı/hesap silme/üyelik yazımları User satırını kilitler. Çoklu hedefte sıra sabittir.
 * `exclusive`: aynı kişiyi ilgilendiren iki randevu yazımı da sıraya girer (kart 649); satır eklemelerini bekletmez.
 */
export async function lockUsers(tx: Tx, userIds: readonly string[], { exclusive = false } = {}) {
  const strength = exclusive ? Prisma.sql`FOR NO KEY UPDATE` : Prisma.sql`FOR SHARE`;
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" IN (${Prisma.join([...new Set(userIds)])}) ORDER BY "id" ${strength}`;
}

async function requireMember(tx: Tx, userId: string, now: Date): Promise<Actor> {
  const actor = await loadActor(tx, userId, now);
  const access = evaluateAccess(actor?.facts ?? null, { action: 'directoryUse' });
  if (!access.allowed || !actor) {
    throw errorForDenyReason(access.allowed ? 'UNAUTHENTICATED' : access.reason);
  }
  return actor;
}

/** Postgres exclusion/unique ihlali Prisma'da kod taşımayabilir; kısıt adına bakılır. */
function constraintOf(error: unknown): string {
  if (error instanceof Prisma.PrismaClientKnownRequestError || error instanceof Error) {
    return `${(error as { code?: string }).code ?? ''} ${error.message}`;
  }
  return '';
}
const isOverlap = (error: unknown) => /no_overlap|23P01/.test(constraintOf(error));
/** Hangi exclusion kısıtı düştü: öğrencinin kendi randevusu mu, mentorun dolu saati mi? Öğrenci kodu bakana göredir. */
const overlapCode = (
  error: unknown,
  menteeCode: 'APPOINTMENT_MENTEE_OVERLAP' | 'APPOINTMENT_MENTEE_BUSY',
) =>
  /Appointment_mentee_no_overlap/.test(constraintOf(error)) ? menteeCode : 'APPOINTMENT_SLOT_TAKEN';

/**
 * Aynı kişi aynı saatte hem mentor hem danışan olamaz (kart 649). Veritabanı kısıtları yalnız aynı rolü tutar; bu yüzden
 * denetim iki tarafın satırı özel kilitliyken yapılır. `mentee`: isteyen o saatte mentorluk veriyor; `mentor`: mentor o
 * saatte randevu almış.
 */
async function otherRoleClash(
  tx: Tx,
  slot: { mentorId: string; menteeId: string; startsAt: Date; endsAt: Date },
  occupied: Prisma.AppointmentWhereInput,
) {
  const rows = await tx.appointment.findMany({
    where: {
      startsAt: { lt: slot.endsAt },
      endsAt: { gt: slot.startsAt },
      AND: [{ OR: [{ mentorId: slot.menteeId }, { menteeId: slot.mentorId }] }, occupied],
    },
    select: { mentorId: true },
  });
  return {
    mentee: rows.some((row) => row.mentorId === slot.menteeId),
    mentor: rows.some((row) => row.mentorId !== slot.menteeId),
  };
}
const isOpenRequestConflict = (error: unknown) =>
  /Appointment_one_open_request/.test(constraintOf(error)) ||
  (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002');

const appointmentSelect = {
  id: true,
  mentorId: true,
  menteeId: true,
  startsAt: true,
  endsAt: true,
  mode: true,
  menteeNote: true,
  location: true,
  status: true,
  expiresAt: true,
  decidedAt: true,
  decisionNote: true,
  meetUrl: true,
  calendarEventId: true,
  calendarFailedAt: true,
  calendarAttempts: true,
  reminderSentAt: true,
  cancelledById: true,
  cancelledBySystem: true,
  cancelReason: true,
  createdAt: true,
  mentor: { select: { id: true, name: true, email: true } },
  mentee: { select: { id: true, name: true, email: true } },
} satisfies Prisma.AppointmentSelect;
export type AppointmentRow = Prisma.AppointmentGetPayload<{ select: typeof appointmentSelect }>;
export { appointmentSelect };

function nameOf(row: AppointmentRow, viewerId: string) {
  return row.mentorId === viewerId ? row.mentee : row.mentor;
}

function toView(
  row: AppointmentRow,
  viewerId: string,
  now: Date,
  fullMonths: ReadonlySet<string>,
  photos = new Map<string, string>(),
): AppointmentView {
  const role = row.mentorId === viewerId ? ('MENTOR' as const) : ('MENTEE' as const);
  const counterpart = nameOf(row, viewerId);
  const requested = row.status === 'REQUESTED';
  const expired = requested && isExpired(row.expiresAt, now);
  const monthFull = fullMonths.has(monthKey(row.startsAt));
  const linkNeeded =
    row.status === 'CONFIRMED' &&
    row.mode === 'ONLINE' &&
    row.meetUrl === null &&
    row.calendarFailedAt !== null;
  const mentorCanAnswer = role === 'MENTOR' && requested && !expired;
  const confirmBlockedReason =
    role === 'MENTOR' && requested
      ? expired
        ? ('EXPIRED' as const)
        : monthFull
          ? ('CAPACITY_FULL' as const)
          : null
      : null;
  const cancellable =
    isCancellable(row.status, row.startsAt, now) &&
    (role === 'MENTEE' || row.status === 'CONFIRMED');
  return appointmentViewSchema.parse({
    id: row.id,
    status: row.status,
    role,
    counterpart: {
      userId: counterpart.id,
      displayName: counterpart.name,
      ...(photos.has(counterpart.id) ? { photoSrc: photos.get(counterpart.id)! } : {}),
    },
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    mode: row.mode,
    note: row.menteeNote,
    location: row.location,
    meetUrl: row.meetUrl,
    linkNeeded,
    expiresAt: requested ? row.expiresAt : null,
    decidedAt: row.decidedAt,
    cancelledBy: row.cancelledBySystem
      ? 'SYSTEM'
      : row.cancelledById === null
        ? null
        : row.cancelledById === row.mentorId
          ? 'MENTOR'
          : 'MENTEE',
    cancelReason: row.status === 'DECLINED' ? row.decisionNote : row.cancelReason,
    createdAt: row.createdAt,
    actions: {
      canConfirm: mentorCanAnswer && !monthFull,
      confirmBlockedReason,
      canDecline: mentorCanAnswer,
      canCancel: cancellable,
      canSetLink: role === 'MENTOR' && linkNeeded && row.startsAt.getTime() > now.getTime(),
      canDownloadIcs: row.status === 'CONFIRMED',
    },
  });
}

/** Bildirimleri commit'ten sonra gönderir; hata randevuyu etkilemez. */
export async function dispatchNotices(
  deps: Pick<AppointmentDeps, 'notifier'>,
  notices: AppointmentNotice[],
) {
  for (const notice of notices) {
    try {
      await deps.notifier.notify(notice);
    } catch {
      // En iyi gayret: kuyruk hatası randevu durumunu geri almaz (ayrıntı loglanmaz).
    }
  }
}

/**
 * Süresi dolan talebin tek geçişi (süpürme ve yeni talep aynı yoldan): EXPIRED ve iki tarafa bildirim kaydı. Çağıran iki
 * tarafı `lockUsers` ile kilitlemiş olur; dönen bildirimler işlemden sonra `dispatchNotices` ile gider.
 */
export async function expireRequest(tx: Tx, id: string, now: Date): Promise<AppointmentNotice[]> {
  await tx.$queryRaw`SELECT "id" FROM "Appointment" WHERE "id" = ${id} FOR UPDATE`;
  const row = await tx.appointment.findUnique({ where: { id }, select: appointmentSelect });
  // Yarış: mentor az önce yanıtladıysa dokunma.
  if (!row || row.status !== 'REQUESTED' || row.expiresAt.getTime() > now.getTime()) return [];
  await tx.appointment.update({ where: { id }, data: { status: 'EXPIRED' } });
  const notices = [noticeFor('expired', row, 'MENTEE'), noticeFor('expired', row, 'MENTOR')];
  await stageAppointmentNotices(tx, notices);
  return notices;
}

export function noticeFor(
  event: AppointmentNotice['event'],
  row: AppointmentRow,
  to: 'MENTOR' | 'MENTEE',
  extra: Partial<AppointmentNotice> = {},
): AppointmentNotice {
  const recipient = to === 'MENTOR' ? row.mentor : row.mentee;
  const counterpart = to === 'MENTOR' ? row.mentee : row.mentor;
  return {
    event,
    appointmentId: row.id,
    recipient: { userId: recipient.id, email: recipient.email },
    counterpartName: counterpart.name,
    startsAt: row.startsAt,
    mode: row.mode,
    meetUrl: row.meetUrl,
    location: row.location,
    ...extra,
  };
}

// ---------------------------------------------------------------------------------------------
// Mentor ayarları
// ---------------------------------------------------------------------------------------------

/**
 * Mentor olabilir mi? Mezun/akademisyen her zaman; öğrenci doğrulanmış üyeliğinde etkin sınıf 3 ve üstüyse (K-08, kart 572:
 * yayınlanmış deneyim şartı yok; sınıf her seferinde hesaplanır). `studentMentor` yalnız öğrenci üyeliğiyle mentor olanlar içindir.
 */
type MentorStanding = { eligible: boolean; studentMentor: boolean };
async function mentorStanding(tx: Tx, actor: Actor, now: Date): Promise<MentorStanding> {
  const verified = actor.facts.memberships.filter(
    (membership) => membership.verificationStatus === 'VERIFIED' && membership.endedAt === null,
  );
  if (verified.some((membership) => membership.role === 'ALUMNI' || membership.role === 'ACADEMIC'))
    return { eligible: true, studentMentor: false };
  const students = verified.filter((membership) => membership.role === 'STUDENT');
  if (students.length === 0) return { eligible: false, studentMentor: false };
  const rows = await tx.membership.findMany({
    where: { id: { in: students.map((membership) => membership.id) } },
    select: { entryYear: true, classOffset: true },
  });
  const eligible = rows.some(
    (row) => studentMentorEligibility(computeClassStanding(row, now)).eligible,
  );
  return { eligible, studentMentor: eligible };
}
async function settingsView(
  tx: Tx,
  userId: string,
  standing: MentorStanding,
  now: Date,
): Promise<MentorSettingsView> {
  const profile = await tx.mentorProfile.findUnique({ where: { userId } });
  const openAppointments = await tx.appointment.count({
    where: { mentorId: userId, status: { in: ['REQUESTED', 'CONFIRMED'] }, endsAt: { gt: now } },
  });
  const rules = await tx.availabilityRule.findMany({
    where: { mentorId: userId },
    orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }],
  });
  return mentorSettingsViewSchema.parse({
    eligible: standing.eligible,
    studentMentor: standing.studentMentor,
    openAppointments,
    settings: profile
      ? {
          monthlyCapacity: profile.monthlyCapacity,
          sessionMinutes: profile.sessionMinutes,
          meetingModes: profile.meetingModes,
          inPersonNote: profile.inPersonNote,
          isActive: profile.isActive,
          companyRankingVisible: profile.companyRankingVisible,
          pausedUntil: profile.pausedUntil,
        }
      : null,
    rules: rules.map((rule) => ({
      weekday: rule.weekday,
      startMinute: rule.startMinute,
      endMinute: rule.endMinute,
      mode: rule.mode,
    })),
  });
}

export async function getMyMentorSettings(
  deps: AppointmentDeps,
  userId: string,
): Promise<MentorSettingsView> {
  const now = nowOf(deps);
  return deps.db.$transaction(async (tx) => {
    const actor = await requireMember(tx, userId, now);
    return settingsView(tx, userId, await mentorStanding(tx, actor, now), now);
  }, TX);
}

export async function saveMentorSettings(
  deps: AppointmentDeps,
  userId: string,
  input: SaveMentorSettingsInput,
): Promise<MentorSettingsView> {
  const parsed = saveMentorSettingsSchema.parse(input);
  const now = nowOf(deps);
  return deps.db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const actor = await requireMember(tx, userId, now);
    const standing = await mentorStanding(tx, actor, now);
    if (!standing.eligible) throw codedForbidden('MENTOR_NOT_ELIGIBLE');
    const data = {
      isActive: parsed.isActive,
      ...(parsed.companyRankingVisible === undefined
        ? {}
        : { companyRankingVisible: parsed.companyRankingVisible }),
      monthlyCapacity: parsed.monthlyCapacity,
      sessionMinutes: parsed.sessionMinutes,
      meetingModes: parsed.meetingModes,
      inPersonNote: parsed.meetingModes.includes('IN_PERSON') ? parsed.inPersonNote : null,
    };
    await tx.mentorProfile.upsert({ where: { userId }, create: { userId, ...data }, update: data });
    return settingsView(tx, userId, standing, now);
  }, TX);
}

export async function saveAvailability(
  deps: AppointmentDeps,
  userId: string,
  input: SaveAvailabilityInput,
): Promise<MentorSettingsView> {
  const parsed = saveAvailabilitySchema.parse(input);
  const now = nowOf(deps);
  return deps.db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const actor = await requireMember(tx, userId, now);
    const standing = await mentorStanding(tx, actor, now);
    if (!standing.eligible) throw codedForbidden('MENTOR_NOT_ELIGIBLE');
    await tx.availabilityRule.deleteMany({ where: { mentorId: userId } });
    try {
      await tx.availabilityRule.createMany({
        data: parsed.rules.map((rule) => ({ mentorId: userId, ...rule })),
      });
    } catch {
      throw codedValidation('MENTOR_SETTINGS_INVALID');
    }
    if (parsed.rules.length) await ensureMentorProfile(tx, userId);
    return settingsView(tx, userId, standing, now);
  }, TX);
}

export async function setPause(
  deps: AppointmentDeps,
  userId: string,
  input: SetPauseInput,
): Promise<MentorSettingsView> {
  const parsed = setPauseSchema.parse(input);
  const now = nowOf(deps);
  if (
    parsed.pausedUntil !== null &&
    (parsed.pausedUntil.getTime() <= now.getTime() ||
      parsed.pausedUntil.getTime() > now.getTime() + PAUSE_MAX_DAYS * DAY)
  ) {
    throw codedValidation('VALIDATION_INVALID');
  }
  return deps.db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const actor = await requireMember(tx, userId, now);
    const updated = await tx.mentorProfile.updateMany({
      where: { userId },
      data: { pausedUntil: parsed.pausedUntil },
    });
    if (updated.count === 0) throw codedForbidden('MENTOR_NOT_ELIGIBLE');
    return settingsView(tx, userId, await mentorStanding(tx, actor, now), now);
  }, TX);
}

/**
 * "Mentorluğu bırak" / "Mentorluğa dön" (kart 572; öğrenci mentor, ama her uygun mentor için çalışır). Yalnız `isActive` değişir:
 * kapasite, süre ve müsaitlik kuralları korunur, bekleyen/onaylı randevular SESSİZCE İPTAL EDİLMEZ (mentor onları yanıtlar ya da
 * kendi iptal eder; mezun mentorun kapatma kuralıyla aynı). Ayar satırı hiç yoksa bırakma kapalı bir satır kurar
 * (`MENTOR_SETTINGS_DEFAULTS`); satır kapalı olduğu için listelenmez ve randevu almaz. Geri dönüş satırı açar; listelenmek için
 * öğrenci mentorun yine en az bir müsaitlik kuralı olmalıdır (`listedMentorUser`).
 */
export async function setMentorActive(
  deps: AppointmentDeps,
  userId: string,
  input: SetMentorActiveInput,
): Promise<MentorSettingsView> {
  const parsed = setMentorActiveSchema.parse(input);
  const now = nowOf(deps);
  return deps.db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const actor = await requireMember(tx, userId, now);
    const standing = await mentorStanding(tx, actor, now);
    if (!standing.eligible) throw codedForbidden('MENTOR_NOT_ELIGIBLE');
    await setMentorProfileActive(tx, userId, parsed.isActive);
    return settingsView(tx, userId, standing, now);
  }, TX);
}

// ---------------------------------------------------------------------------------------------
// Slotlar ve talep
// ---------------------------------------------------------------------------------------------

async function loadVisibleMentor(tx: Tx, actor: Actor, mentorId: string, now: Date) {
  if (mentorId === actor.userId || (await hasRequestBlock(tx, actor.userId, mentorId)))
    throw codedNotFound('RESOURCE_NOT_FOUND');
  const universityIds = await viewerUniversityIds(tx as unknown as PrismaClient, actor);
  const mentor = await tx.mentorProfile.findFirst({
    where: { ...visibleMentorWhere(universityIds, actor.userId, {}, now), userId: mentorId },
    select: {
      userId: true,
      monthlyCapacity: true,
      sessionMinutes: true,
      meetingModes: true,
      inPersonNote: true,
      pausedUntil: true,
      user: { select: { name: true } },
    },
  });
  if (!mentor) throw codedNotFound('RESOURCE_NOT_FOUND');
  return mentor;
}

export async function listSlots(
  deps: AppointmentDeps,
  userId: string,
  input: ListSlotsInput,
): Promise<SlotList> {
  const parsed = listSlotsSchema.parse(input);
  const now = nowOf(deps);
  return deps.db.$transaction(async (tx) => {
    const actor = await requireMember(tx, userId, now);
    const mentor = await loadVisibleMentor(tx, actor, parsed.mentorId, now);
    const viewerBusy = await viewerBusyOf(tx, userId, now);
    const { rules, slots, fullMonths } = await slotsOf(tx, mentor, now, { viewerBusy });
    const paused = mentor.pausedUntil !== null && mentor.pausedUntil.getTime() > now.getTime();
    const unavailableReason =
      slots.length > 0
        ? null
        : paused && mentor.pausedUntil!.getTime() > now.getTime() + SLOT_HORIZON_DAYS * DAY
          ? ('PAUSED' as const)
          : fullMonths.size > 0 && fullMonths.has(monthKey(now))
            ? ('CAPACITY_FULL' as const)
            : paused
              ? ('PAUSED' as const)
              : rules.length === 0
                ? ('NO_AVAILABILITY' as const)
                : null;
    return slotListSchema.parse({
      mentor: {
        userId: mentor.userId,
        displayName: mentor.user.name,
        sessionMinutes: mentor.sessionMinutes,
        inPersonNote: mentor.meetingModes.includes('IN_PERSON') ? mentor.inPersonNote : null,
      },
      slots,
      unavailableReason,
      emailShared: true,
    });
  }, TX);
}

export async function requestAppointment(
  deps: AppointmentDeps,
  userId: string,
  input: RequestAppointmentInput,
): Promise<AppointmentView> {
  const parsed = requestAppointmentSchema.parse(input);
  const now = nowOf(deps);
  let notices: AppointmentNotice[] = [];
  // Süresi dolmuş ama süpürülmemiş talepler: saat listede açıktır, veritabanı kısıtları ise onları hâlâ sayar. İsteyenin
  // ve hedef mentorunkiler aşağıda aynı işlemde kapatılır; öbür taraflar da baştan, tek sıralı kilitte alınır.
  const stale = await deps.db.appointment.findMany({
    where: {
      status: 'REQUESTED',
      expiresAt: { lte: now },
      OR: [{ menteeId: userId }, { mentorId: parsed.mentorId }],
    },
    select: { id: true, mentorId: true, menteeId: true, startsAt: true, endsAt: true },
  });
  const view = await deps.db.$transaction(async (tx) => {
    await lockUsers(
      tx,
      [userId, parsed.mentorId, ...stale.flatMap((row) => [row.mentorId, row.menteeId])],
      { exclusive: true },
    );
    const actor = await requireMember(tx, userId, now);
    // Onayla ortak kapasite kilidi: aynı mentorun exclusion yazımlarını serileştirir.
    await tx.$queryRaw`SELECT "userId" FROM "MentorProfile" WHERE "userId" = ${parsed.mentorId} FOR UPDATE`;
    const mentor = await loadVisibleMentor(tx, actor, parsed.mentorId, now);
    if (
      mentor.pausedUntil !== null &&
      mentor.pausedUntil.getTime() > now.getTime() &&
      mentor.pausedUntil.getTime() > parsed.startsAt.getTime()
    ) {
      throw codedConflict('APPOINTMENT_MENTOR_UNAVAILABLE');
    }
    // Ayın kapasitesi doluysa talep bile alınmaz (onayda yine denetlenir).
    if (
      !hasCapacity(
        await confirmedInMonth(tx, mentor.userId, parsed.startsAt),
        mentor.monthlyCapacity,
      )
    ) {
      throw codedConflict('APPOINTMENT_CAPACITY_FULL');
    }
    // Doluluk slotun zaman/biçim geçerliliğini değiştirmez; çakışan slot exclusion'dan hangi tarafın dolu olduğunu alır.
    const { slots, fullMonths } = await slotsOf(tx, mentor, now, {
      viewerBusy: [],
      excludeBusy: false,
    });
    if (fullMonths.has(monthKey(parsed.startsAt))) throw codedConflict('APPOINTMENT_CAPACITY_FULL');
    const slot = findSlot(slots, parsed.startsAt, parsed.mode);
    if (!slot) throw codedConflict('APPOINTMENT_SLOT_INVALID');
    const clash = await otherRoleClash(
      tx,
      { mentorId: mentor.userId, menteeId: userId, startsAt: slot.startsAt, endsAt: slot.endsAt },
      openAt(now),
    );
    if (clash.mentee) throw codedConflict('APPOINTMENT_MENTEE_OVERLAP');
    // Mentorun kendi aldığı randevu: isteyene göre o saat dolu.
    if (clash.mentor) throw codedConflict('APPOINTMENT_SLOT_TAKEN');
    await consumeRateLimit(
      tx,
      {
        name: 'appointment-request',
        limit: APPOINTMENT_REQUEST_RATE_LIMIT.maxRequests,
        windowMs: APPOINTMENT_REQUEST_RATE_LIMIT.windowSeconds * 1000,
      },
      userId,
      now,
    );
    // Yalnız bu talebi engelleyecek olanlar: aynı ikilinin açık talebi ya da yeni aralıkla çakışan satır.
    const expired: AppointmentNotice[] = [];
    for (const row of stale) {
      const samePair = row.menteeId === userId && row.mentorId === mentor.userId;
      const overlaps = row.startsAt < slot.endsAt && row.endsAt > slot.startsAt;
      if (samePair || overlaps) expired.push(...(await expireRequest(tx, row.id, now)));
    }
    let created: { id: string };
    try {
      created = await tx.appointment.create({
        data: {
          mentorId: mentor.userId,
          menteeId: userId,
          startsAt: slot.startsAt,
          endsAt: slot.endsAt,
          mode: parsed.mode,
          menteeNote: parsed.note ?? null,
          expiresAt: computeExpiresAt(now, slot.startsAt),
        },
        select: { id: true },
      });
    } catch (error) {
      if (isOverlap(error)) throw codedConflict(overlapCode(error, 'APPOINTMENT_MENTEE_OVERLAP'));
      if (isOpenRequestConflict(error)) throw codedConflict('APPOINTMENT_OPEN_REQUEST_EXISTS');
      throw error;
    }
    const row = await tx.appointment.findUniqueOrThrow({
      where: { id: created.id },
      select: appointmentSelect,
    });
    const requested = noticeFor('requested', row, 'MENTOR', { expiresAt: row.expiresAt });
    await stageAppointmentNotices(tx, [requested]);
    notices = [...expired, requested];
    return toView(row, userId, now, new Set());
  }, TX);
  emitEvent(deps.db, userId, { type: 'APPOINTMENT_REQUESTED', props: { mode: view.mode } });
  await dispatchNotices(deps, notices);
  const photos = await photoSources(deps.db, [view.counterpart.userId], { viewerId: userId }, now);
  return {
    ...view,
    counterpart: {
      ...view.counterpart,
      ...(photos.has(view.counterpart.userId)
        ? { photoSrc: photos.get(view.counterpart.userId)! }
        : {}),
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Yanıt, iptal, link
// ---------------------------------------------------------------------------------------------

export async function respondAppointment(
  deps: AppointmentDeps,
  userId: string,
  input: RespondAppointmentInput,
): Promise<AppointmentView> {
  const parsed = respondAppointmentSchema.parse(input);
  const now = nowOf(deps);
  const parties = await deps.db.appointment.findUnique({
    where: { id: parsed.appointmentId },
    select: { mentorId: true, menteeId: true },
  });
  let notices: AppointmentNotice[] = [];
  const view = await deps.db.$transaction(async (tx) => {
    await lockUsers(tx, [userId, ...(parties ? [parties.mentorId, parties.menteeId] : [])], {
      exclusive: parsed.decision === 'CONFIRM',
    });
    await requireMember(tx, userId, now);
    const peek = await tx.appointment.findUnique({
      where: { id: parsed.appointmentId },
      select: { mentorId: true },
    });
    if (!peek || peek.mentorId !== userId) throw codedNotFound('RESOURCE_NOT_FOUND');
    // Kilit sırası: mentor profili (kapasite sayımını serileştirir) → randevu satırı.
    const profile = await tx.$queryRaw<{ monthlyCapacity: number; inPersonNote: string | null }[]>`
      SELECT "monthlyCapacity", "inPersonNote" FROM "MentorProfile" WHERE "userId" = ${userId} FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "Appointment" WHERE "id" = ${parsed.appointmentId} FOR UPDATE`;
    const row = await tx.appointment.findUniqueOrThrow({
      where: { id: parsed.appointmentId },
      select: appointmentSelect,
    });
    if (row.status === 'EXPIRED') throw codedConflict('APPOINTMENT_EXPIRED');
    if (row.status !== 'REQUESTED') throw codedConflict('APPOINTMENT_NOT_REQUESTED');
    if (isExpired(row.expiresAt, now)) throw codedConflict('APPOINTMENT_EXPIRED');

    if (parsed.decision === 'DECLINE') {
      if (!canTransition('REQUESTED', 'DECLINED', 'MENTOR'))
        throw codedConflict('APPOINTMENT_NOT_REQUESTED');
      await tx.appointment.update({
        where: { id: row.id },
        data: { status: 'DECLINED', decidedAt: now, decisionNote: parsed.reason ?? null },
      });
      const next = await tx.appointment.findUniqueOrThrow({
        where: { id: row.id },
        select: appointmentSelect,
      });
      notices = [noticeFor('declined', next, 'MENTEE', { reason: parsed.reason ?? null })];
      await stageAppointmentNotices(tx, notices);
      return toView(next, userId, now, new Set());
    }

    // CONFIRM
    if (!canTransition('REQUESTED', 'CONFIRMED', 'MENTOR'))
      throw codedConflict('APPOINTMENT_NOT_REQUESTED');
    const capacity = profile[0]?.monthlyCapacity ?? 0;
    if (!hasCapacity(await confirmedInMonth(tx, userId, row.startsAt), capacity)) {
      throw codedConflict('APPOINTMENT_CAPACITY_FULL');
    }
    // Yalnız onaylı kayıt engeller: iki rolde bekleyen eski talepler birbirini kilitlemesin, ilk onaylanan kazansın.
    const clash = await otherRoleClash(tx, row, { status: 'CONFIRMED' });
    if (clash.mentor) throw codedConflict('APPOINTMENT_MENTOR_OVERLAP');
    if (clash.mentee) throw codedConflict('APPOINTMENT_MENTEE_BUSY');
    const immediateReminder = needsImmediateReminder(now, row.startsAt);
    try {
      await tx.appointment.update({
        where: { id: row.id },
        data: {
          status: 'CONFIRMED',
          decidedAt: now,
          location: row.mode === 'IN_PERSON' ? (profile[0]?.inPersonNote ?? null) : null,
          // Takvim kapalıysa link hemen "gerekli" olur; açıksa süpürme etkinliği oluşturur.
          ...(row.mode === 'ONLINE' && deps.calendar === null ? { calendarFailedAt: now } : {}),
          ...(immediateReminder ? { reminderSentAt: now } : {}),
        },
      });
    } catch (error) {
      if (isOverlap(error)) throw codedConflict(overlapCode(error, 'APPOINTMENT_MENTEE_BUSY'));
      throw error;
    }
    const next = await tx.appointment.findUniqueOrThrow({
      where: { id: row.id },
      select: appointmentSelect,
    });
    notices = [
      noticeFor('confirmed', next, 'MENTEE', { withReminder: immediateReminder }),
      ...(next.mode === 'ONLINE' && deps.calendar === null
        ? [noticeFor('linkNeeded', next, 'MENTOR')]
        : []),
    ];
    await stageAppointmentNotices(tx, notices);
    return toView(next, userId, now, new Set());
  }, TX);
  if (view.status === 'CONFIRMED')
    emitEvent(deps.db, userId, { type: 'APPOINTMENT_CONFIRMED', props: { mode: view.mode } });
  await dispatchNotices(deps, notices);
  const photos = await photoSources(deps.db, [view.counterpart.userId], { viewerId: userId }, now);
  return {
    ...view,
    counterpart: {
      ...view.counterpart,
      ...(photos.has(view.counterpart.userId)
        ? { photoSrc: photos.get(view.counterpart.userId)! }
        : {}),
    },
  };
}

export async function cancelAppointment(
  deps: AppointmentDeps,
  userId: string,
  input: CancelAppointmentInput,
): Promise<AppointmentView> {
  const parsed = cancelAppointmentSchema.parse(input);
  const now = nowOf(deps);
  const parties = await deps.db.appointment.findUnique({
    where: { id: parsed.appointmentId },
    select: { mentorId: true, menteeId: true },
  });
  let notices: AppointmentNotice[] = [];
  const view = await deps.db.$transaction(async (tx) => {
    await lockUsers(tx, [userId, ...(parties ? [parties.mentorId, parties.menteeId] : [])]);
    await requireMember(tx, userId, now);
    await tx.$queryRaw`SELECT "id" FROM "Appointment" WHERE "id" = ${parsed.appointmentId} FOR UPDATE`;
    const row = await tx.appointment.findUnique({
      where: { id: parsed.appointmentId },
      select: appointmentSelect,
    });
    if (!row || (row.mentorId !== userId && row.menteeId !== userId))
      throw codedNotFound('RESOURCE_NOT_FOUND');
    const actor = row.mentorId === userId ? ('MENTOR' as const) : ('MENTEE' as const);
    if (
      !isCancellable(row.status, row.startsAt, now) ||
      !canTransition(row.status, 'CANCELLED', actor)
    ) {
      throw codedConflict('APPOINTMENT_NOT_CANCELLABLE');
    }
    await tx.appointment.update({
      where: { id: row.id },
      data: { status: 'CANCELLED', cancelledById: userId, cancelReason: parsed.reason ?? null },
    });
    const next = await tx.appointment.findUniqueOrThrow({
      where: { id: row.id },
      select: appointmentSelect,
    });
    notices = [
      noticeFor('cancelled', next, actor === 'MENTOR' ? 'MENTEE' : 'MENTOR', {
        reason: parsed.reason ?? null,
      }),
    ];
    await stageAppointmentNotices(tx, notices);
    return toView(next, userId, now, new Set());
  }, TX);
  await dispatchNotices(deps, notices);
  // Etkinlik silme `appointment-jobs` süpürmesindedir (iptal edilmiş + etkinlik kimliği dolu satır); burada hızlı deneme.
  await tryDeleteEvent(deps, parsed.appointmentId);
  const photos = await photoSources(deps.db, [view.counterpart.userId], { viewerId: userId }, now);
  return {
    ...view,
    counterpart: {
      ...view.counterpart,
      ...(photos.has(view.counterpart.userId)
        ? { photoSrc: photos.get(view.counterpart.userId)! }
        : {}),
    },
  };
}

/** İptal edilmiş randevunun takvim etkinliğini siler; hata sessizdir (süpürme yeniden dener). */
export async function tryDeleteEvent(deps: AppointmentDeps, appointmentId: string): Promise<void> {
  if (!deps.calendar) return;
  try {
    const row = await deps.db.appointment.findUnique({
      where: { id: appointmentId },
      select: { status: true, calendarEventId: true },
    });
    if (!row || row.status !== 'CANCELLED' || !row.calendarEventId) return;
    await deps.calendar.deleteEvent(row.calendarEventId);
    await deps.db.appointment.updateMany({
      where: { id: appointmentId, calendarEventId: row.calendarEventId },
      data: { calendarEventId: null },
    });
  } catch {
    // Sonraki süpürmede yeniden denenir.
  }
}

export async function setMeetLink(
  deps: AppointmentDeps,
  userId: string,
  input: SetMeetLinkInput,
): Promise<AppointmentView> {
  const parsed = setMeetLinkSchema.parse(input);
  const now = nowOf(deps);
  const parties = await deps.db.appointment.findUnique({
    where: { id: parsed.appointmentId },
    select: { mentorId: true, menteeId: true },
  });
  let notices: AppointmentNotice[] = [];
  const view = await deps.db.$transaction(async (tx) => {
    await lockUsers(tx, [userId, ...(parties ? [parties.mentorId, parties.menteeId] : [])]);
    await requireMember(tx, userId, now);
    await tx.$queryRaw`SELECT "id" FROM "Appointment" WHERE "id" = ${parsed.appointmentId} FOR UPDATE`;
    const row = await tx.appointment.findUnique({
      where: { id: parsed.appointmentId },
      select: appointmentSelect,
    });
    if (!row || row.mentorId !== userId) throw codedNotFound('RESOURCE_NOT_FOUND');
    const needed =
      row.status === 'CONFIRMED' &&
      row.mode === 'ONLINE' &&
      row.meetUrl === null &&
      row.calendarFailedAt !== null &&
      row.startsAt.getTime() > now.getTime();
    if (!needed) throw codedConflict('APPOINTMENT_LINK_NOT_NEEDED');
    await tx.appointment.update({ where: { id: row.id }, data: { meetUrl: parsed.url } });
    const next = await tx.appointment.findUniqueOrThrow({
      where: { id: row.id },
      select: appointmentSelect,
    });
    notices = [noticeFor('linkAdded', next, 'MENTEE')];
    await stageAppointmentNotices(tx, notices);
    return toView(next, userId, now, new Set());
  }, TX);
  await dispatchNotices(deps, notices);
  const photos = await photoSources(deps.db, [view.counterpart.userId], { viewerId: userId }, now);
  return {
    ...view,
    counterpart: {
      ...view.counterpart,
      ...(photos.has(view.counterpart.userId)
        ? { photoSrc: photos.get(view.counterpart.userId)! }
        : {}),
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Okuma
// ---------------------------------------------------------------------------------------------

async function fullMonthsForRows(
  tx: Tx,
  rows: AppointmentRow[],
  viewerId: string,
): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  const mentorRows = rows.filter((row) => row.mentorId === viewerId && row.status === 'REQUESTED');
  if (mentorRows.length === 0) return out;
  const profile = await tx.mentorProfile.findUnique({
    where: { userId: viewerId },
    select: { monthlyCapacity: true },
  });
  const capacity = profile?.monthlyCapacity ?? 0;
  const full = new Set<string>();
  const seen = new Set<string>();
  for (const row of mentorRows) {
    const key = monthKey(row.startsAt);
    if (seen.has(key)) continue;
    seen.add(key);
    if (!hasCapacity(await confirmedInMonth(tx, viewerId, row.startsAt), capacity)) full.add(key);
  }
  out.set(viewerId, full);
  return out;
}

/**
 * Liste imleci: son kaydın kimliği, ilk sayfanın anı ve kaydın grubu. Grup sonradan yeniden hesaplanmaz; iki okuma arasında süre
 * dolsa ya da süpürme isteği `EXPIRED` yapsa da sırada bekleyen geçerli istekler atlanmaz.
 */
function parseListCursor(value: string, now: Date) {
  const match = /^(.+)~(\d{1,15})~([0-2])$/.exec(value);
  if (!match) return null;
  return {
    id: match[1]!,
    asOf: new Date(Math.min(Number(match[2]), now.getTime())),
    group: Number(match[3]),
  };
}

export async function listMyAppointments(
  deps: AppointmentDeps,
  userId: string,
  input: ListMyAppointmentsInput,
): Promise<AppointmentPage> {
  const parsed = listMyAppointmentsSchema.parse(input);
  const now = nowOf(deps);
  return deps.db.$transaction(async (tx) => {
    await requireMember(tx, userId, now);
    const scope: Prisma.AppointmentWhereInput = {
      ...(parsed.role === 'MENTOR' ? { mentorId: userId } : { menteeId: userId }),
      ...(parsed.statuses ? { status: { in: parsed.statuses } } : {}),
    };
    // İmleçteki kaydın sıralama anahtarı aynı katılımcı/durum kapsamında çözülür.
    // Başkasının, silinmiş ya da filtre dışındaki kaydıyla başka bir sayfa açılamaz.
    const after = parsed.cursor ? parseListCursor(parsed.cursor, now) : null;
    const cursor = after
      ? await tx.appointment.findFirst({
          where: { AND: [scope, { id: after.id }] },
          select: { id: true, startsAt: true },
        })
      : null;
    if (parsed.cursor && !cursor) return { items: [], nextCursor: null };
    // Grup sınırları bütün sayfalarda aynı ana göre hesaplanır.
    const asOf = after?.asOf ?? now;
    const cursorGroup = after?.group ?? 0;
    // Süresi dolmuş ama henüz süpürülmemiş istek yanıtlanamaz: öne alınmaz, yoksa ilk sayfayı doldurup geçerli isteği dışarı iter.
    const notAnswerable: Prisma.AppointmentWhereInput = {
      OR: [{ status: { not: 'REQUESTED' } }, { expiresAt: { lte: asOf } }],
    };
    const groups: { where: Prisma.AppointmentWhereInput; direction: 'asc' | 'desc' }[] = [
      { where: { status: 'REQUESTED', expiresAt: { gt: asOf } }, direction: 'asc' },
      { where: { AND: [notAnswerable, { startsAt: { gte: asOf } }] }, direction: 'asc' },
      { where: { AND: [notAnswerable, { startsAt: { lt: asOf } }] }, direction: 'desc' },
    ];
    const rows: { row: AppointmentRow; group: number }[] = [];
    for (const [index, group] of groups.entries()) {
      if (index < cursorGroup) continue;
      const rest: Prisma.AppointmentWhereInput =
        cursor && index === cursorGroup
          ? {
              OR: [
                {
                  startsAt:
                    group.direction === 'asc' ? { gt: cursor.startsAt } : { lt: cursor.startsAt },
                },
                { startsAt: cursor.startsAt, id: { gt: cursor.id } },
              ],
            }
          : {};
      // En çok üç sınırlı sorgu: bütün geçmişi belleğe almadan grup sınırını geçer.
      // Aynı saatte id artan yalnız kararlı eşitlik bağıdır; tarihin yerine kullanılmaz.
      const found = await tx.appointment.findMany({
        where: { AND: [scope, group.where, rest] },
        select: appointmentSelect,
        orderBy: [{ startsAt: group.direction }, { id: 'asc' }],
        take: parsed.limit + 1 - rows.length,
      });
      rows.push(...found.map((row) => ({ row, group: index })));
      if (rows.length > parsed.limit) break;
    }
    const page = rows.slice(0, parsed.limit);
    const items = page.map((entry) => entry.row);
    const last = page.at(-1);
    const full = (await fullMonthsForRows(tx, items, userId)).get(userId) ?? new Set<string>();
    const photos = await photoSources(
      tx,
      items.map((row) => nameOf(row, userId).id),
      { viewerId: userId },
      now,
    );
    return appointmentPageSchema.parse({
      items: items.map((row) => toView(row, userId, now, full, photos)),
      nextCursor:
        rows.length > parsed.limit && last
          ? `${last.row.id}~${asOf.getTime()}~${last.group}`
          : null,
    });
  }, TX);
}

async function loadParticipantRow(tx: Tx, userId: string, appointmentId: string) {
  const row = await tx.appointment.findUnique({
    where: { id: appointmentId },
    select: appointmentSelect,
  });
  if (!row || (row.mentorId !== userId && row.menteeId !== userId))
    throw codedNotFound('RESOURCE_NOT_FOUND');
  return row;
}

export async function getAppointment(
  deps: AppointmentDeps,
  userId: string,
  input: AppointmentIdInput,
): Promise<AppointmentDetailView> {
  const parsed = appointmentIdSchema.parse(input);
  const now = nowOf(deps);
  return deps.db.$transaction(async (tx) => {
    const actor = await requireMember(tx, userId, now);
    const row = await loadParticipantRow(tx, userId, parsed.appointmentId);
    const full = (await fullMonthsForRows(tx, [row], userId)).get(userId) ?? new Set<string>();
    const photos = await photoSources(tx, [nameOf(row, userId).id], { viewerId: userId }, now);
    const meetingEnded = row.status === 'CONFIRMED' && row.endsAt < now;
    const view: AppointmentDetailView = {
      ...toView(row, userId, now, full, photos),
      checkedAt: now,
      calendarEventCreated: Boolean(row.calendarEventId),
      canRequestAgain:
        row.menteeId === userId &&
        (meetingEnded ||
          row.status === 'CANCELLED' ||
          row.status === 'COMPLETED' ||
          row.status === 'EXPIRED' ||
          row.status === 'DECLINED') &&
        (await canRequestAgain(tx, actor, row.mentorId, now)),
    };
    if (row.mentorId === userId && row.status === 'REQUESTED') {
      return { ...view, studentSummary: await requestedStudentSummary(tx, userId, row.menteeId) };
    }
    return view;
  }, TX);
}

export type AppointmentDetailView = AppointmentView & {
  checkedAt: Date;
  calendarEventCreated: boolean;
  canRequestAgain: boolean;
};

async function canRequestAgain(tx: Tx, actor: Actor, mentorId: string, now: Date) {
  const mentor = await loadVisibleMentor(tx, actor, mentorId, now).catch((error: unknown) => {
    if (isCodedError(error) && error.code === 'RESOURCE_NOT_FOUND') return null;
    throw error;
  });
  if (!mentor || (mentor.pausedUntil && mentor.pausedUntil > now)) return false;

  const [used, pending] = await Promise.all([
    confirmedInMonth(tx, mentorId, now),
    tx.appointment.findFirst({
      where: { mentorId, menteeId: actor.userId, status: 'REQUESTED', expiresAt: { gt: now } },
      select: { id: true },
    }),
  ]);
  if (pending || !hasCapacity(used, mentor.monthlyCapacity)) return false;

  const { slots } = await slotsOf(tx, mentor, now, {
    viewerBusy: await viewerBusyOf(tx, actor.userId, now),
    limit: 1,
  });
  return slots.length > 0;
}

/** `.ics` içeriği: yalnız iki katılımcı, yalnız onaylı randevu. Katılımcı e-postası içermez. */
export async function getAppointmentIcs(
  deps: AppointmentDeps,
  userId: string,
  input: AppointmentIdInput,
): Promise<string> {
  const parsed = appointmentIdSchema.parse(input);
  const now = nowOf(deps);
  return deps.db.$transaction(async (tx) => {
    await requireMember(tx, userId, now);
    await requireConsent(tx, userId);
    const row = await loadParticipantRow(tx, userId, parsed.appointmentId);
    if (row.status !== 'CONFIRMED') throw codedNotFound('RESOURCE_NOT_FOUND');
    const counterpart = nameOf(row, userId);
    return buildIcs({
      uid: row.id,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      summary: `MezunPortal görüşmesi: ${counterpart.name}`,
      description: row.menteeNote ? `Not: ${row.menteeNote}` : null,
      location: row.mode === 'IN_PERSON' ? row.location : null,
      url: row.mode === 'ONLINE' ? row.meetUrl : null,
      now,
    });
  }, TX);
}
