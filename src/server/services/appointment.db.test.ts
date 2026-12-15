import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { isCodedError } from '@/lib/errors';
import { createTestPrisma } from '@/test/db';
import {
  addMembership,
  addGrant,
  createInstitution,
  createUser,
  grantRequiredConsents,
  type Institution,
} from '@/test/fixtures';

import { createFakeCalendar, type FakeCalendar } from '../external/calendar/fake';
import {
  cancelAppointment,
  getAppointment,
  getAppointmentIcs,
  getMyMentorSettings,
  listMyAppointments,
  listSlots,
  requestAppointment,
  respondAppointment,
  saveAvailability,
  saveMentorSettings,
  setMeetLink,
  setMentorActive,
  setPause,
  type AppointmentDeps,
} from './appointment';
import { createRecordingNotifier } from './appointment-notifier';
import { companyMentorRanking } from './company-mentors';
import { countPendingRequests } from './home';
import { correctMembership } from './admin-users';
import { loadActor } from '../permissions/actor';
import { searchMentors } from './mentor-directory';
import { approvedCountsThisMonth } from './mentor-load';
import { settleEvents } from './event';

const db = createTestPrisma();
afterAll(() => db.$disconnect());

// 2030-06-17 pazartesi 09:00 İstanbul. Çarşamba 10:00 yerel = 07:00Z.
const NOW = new Date('2030-06-17T06:00:00Z');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const WED_10 = new Date('2030-06-19T07:00:00Z');
const WED_1030 = new Date('2030-06-19T07:30:00Z');
const WED_11 = new Date('2030-06-19T08:00:00Z');
const NEXT_WED_10 = new Date('2030-06-26T07:00:00Z');

let inst: Institution;
beforeAll(async () => {
  inst = await createInstitution(db);
});

async function expectCode(promise: Promise<unknown>, code: string) {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(isCodedError(error), `kodlu hata bekleniyordu (${code}); gelen: ${String(error)}`).toBe(
    true,
  );
  expect(isCodedError(error) && error.code).toBe(code);
}

type Harness = {
  deps: AppointmentDeps;
  notifier: ReturnType<typeof createRecordingNotifier>;
  calendar: FakeCalendar | null;
};
function harness(options: { calendar?: FakeCalendar | null; now?: Date } = {}): Harness {
  const notifier = createRecordingNotifier();
  const calendar = options.calendar === undefined ? createFakeCalendar() : options.calendar;
  return { deps: { db, now: () => options.now ?? NOW, calendar, notifier }, notifier, calendar };
}

async function person(
  role: 'STUDENT' | 'ALUMNI' | 'ACADEMIC' = 'STUDENT',
  departmentId = inst.deptA1,
  name?: string,
  entryYear = 2024,
) {
  const userId = await createUser(db, name ? { name } : {});
  await addMembership(db, {
    userId,
    departmentId,
    role,
    ...(role === 'ALUMNI' ? { graduationYear: 2021 } : role === 'STUDENT' ? { entryYear } : {}),
  });
  return userId;
}

/** Çarşamba 10:00–12:00 müsait, 30 dk, online (ve istenirse yüz yüze) mentor. */
async function mentorWith(
  options: {
    capacity?: number;
    modes?: ('ONLINE' | 'IN_PERSON')[];
    rules?: { weekday: number; startMinute: number; endMinute: number }[];
  } = {},
) {
  const userId = await person('ALUMNI');
  const h = harness();
  const modes = options.modes ?? ['ONLINE'];
  await saveMentorSettings(h.deps, userId, {
    monthlyCapacity: options.capacity ?? 4,
    sessionMinutes: 30,
    meetingModes: modes,
    inPersonNote: modes.includes('IN_PERSON') ? 'Bina A, kat 2, oda 204' : null,
    isActive: true,
  });
  await saveAvailability(h.deps, userId, {
    rules: (options.rules ?? [{ weekday: 3, startMinute: 600, endMinute: 720 }]).map((rule) => ({
      ...rule,
      mode: null,
    })),
  });
  return userId;
}
const dbRow = (id: string) => db.appointment.findUniqueOrThrow({ where: { id } });
const ask = (
  h: Harness,
  mentee: string,
  mentorId: string,
  startsAt = WED_10,
  mode: 'ONLINE' | 'IN_PERSON' = 'ONLINE',
  note?: string,
) => requestAppointment(h.deps, mentee, { mentorId, startsAt, mode, ...(note ? { note } : {}) });

// =============================================================================================
describe('mentor ayarları', () => {
  it('mezun/akademisyen mentor olabilir; öğrenci 3. sınıfa gelmeden olamaz; doğrulanmamış kullanamaz', async () => {
    const h = harness();
    const base = {
      monthlyCapacity: 4,
      sessionMinutes: 30 as const,
      meetingModes: ['ONLINE' as const],
      inPersonNote: null,
      isActive: true,
    };
    for (const role of ['ALUMNI', 'ACADEMIC'] as const) {
      const userId = await person(role);
      expect((await getMyMentorSettings(h.deps, userId)).eligible).toBe(true);
      expect((await saveMentorSettings(h.deps, userId, base)).settings).toMatchObject({
        monthlyCapacity: 4,
        isActive: true,
      });
    }
    // NOW = Haziran 2030 → akademik yıl 2029: 2028 girişli 2. sınıftır (mentor olamaz).
    const student = await person('STUDENT', inst.deptA1, undefined, 2028);
    expect((await getMyMentorSettings(h.deps, student)).eligible).toBe(false);
    await expectCode(saveMentorSettings(h.deps, student, base), 'MENTOR_NOT_ELIGIBLE');
    await expectCode(saveAvailability(h.deps, student, { rules: [] }), 'MENTOR_NOT_ELIGIBLE');
    await expectCode(setPause(h.deps, student, { pausedUntil: null }), 'MENTOR_NOT_ELIGIBLE');
    expect(await db.mentorProfile.count({ where: { userId: student } })).toBe(0);
    const unverified = await createUser(db);
    await addMembership(db, {
      userId: unverified,
      departmentId: inst.deptA1,
      role: 'ALUMNI',
      status: 'PENDING',
      graduationYear: 2020,
    });
    await expectCode(saveMentorSettings(h.deps, unverified, base), 'AUTH_NOT_VERIFIED');
    await expectCode(getMyMentorSettings(h.deps, randomUUID()), 'AUTH_UNAUTHENTICATED');
  });

  it('yüz yüze not yoksa sözleşme reddeder; yüz yüze kapatılınca not temizlenir; ayar güncellenebilir', async () => {
    const h = harness();
    const userId = await person('ACADEMIC');
    await expect(
      saveMentorSettings(h.deps, userId, {
        monthlyCapacity: 2,
        sessionMinutes: 20,
        meetingModes: ['IN_PERSON'],
        inPersonNote: null,
        isActive: true,
      }),
    ).rejects.toThrow();
    const both = await saveMentorSettings(h.deps, userId, {
      monthlyCapacity: 2,
      sessionMinutes: 20,
      meetingModes: ['IN_PERSON', 'ONLINE'],
      inPersonNote: 'Ofis 12',
      isActive: true,
    });
    expect(both.settings?.inPersonNote).toBe('Ofis 12');
    const online = await saveMentorSettings(h.deps, userId, {
      monthlyCapacity: 5,
      sessionMinutes: 15,
      meetingModes: ['ONLINE'],
      inPersonNote: 'Ofis 12',
      isActive: false,
    });
    expect(online.settings).toMatchObject({
      inPersonNote: null,
      monthlyCapacity: 5,
      sessionMinutes: 15,
      isActive: false,
    });
  });

  it('haftalık müsaitlik yerine konur; çakışma doğrulama/DB tarafından reddedilir', async () => {
    const h = harness();
    const userId = await person('ALUMNI');
    const first = await saveAvailability(h.deps, userId, {
      rules: [
        { weekday: 1, startMinute: 540, endMinute: 600, mode: null },
        { weekday: 3, startMinute: 600, endMinute: 720, mode: 'ONLINE' },
      ],
    });
    expect(first.rules).toHaveLength(2);
    const replaced = await saveAvailability(h.deps, userId, {
      rules: [{ weekday: 5, startMinute: 600, endMinute: 660, mode: null }],
    });
    expect(replaced.rules).toEqual([{ weekday: 5, startMinute: 600, endMinute: 660, mode: null }]);
    expect(await db.availabilityRule.count({ where: { mentorId: userId } })).toBe(1);
    await expect(
      saveAvailability(h.deps, userId, {
        rules: [
          { weekday: 1, startMinute: 540, endMinute: 660, mode: null },
          { weekday: 1, startMinute: 600, endMinute: 700, mode: null },
        ],
      }),
    ).rejects.toThrow();
    expect((await getMyMentorSettings(h.deps, userId)).rules).toHaveLength(1); // başarısız yazım eskiyi bozmaz
    // DB kısıtı doğrudan da çakışmayı reddeder
    await expect(
      db.availabilityRule.createMany({
        data: [{ mentorId: userId, weekday: 5, startMinute: 630, endMinute: 700 }],
      }),
    ).rejects.toThrow(/no_overlap/);
    await expect(
      db.availabilityRule.create({
        data: { mentorId: userId, weekday: 2, startMinute: 541, endMinute: 600 },
      }),
    ).rejects.toThrow(/shape_check/);
  });

  it('müsait değilim: gelecek tarih, en çok 365 gün; null kapatır; profil yoksa mentor değil', async () => {
    const h = harness();
    const userId = await mentorWith();
    const until = new Date(NOW.getTime() + 10 * DAY);
    expect((await setPause(h.deps, userId, { pausedUntil: until })).settings?.pausedUntil).toEqual(
      until,
    );
    expect(
      (await setPause(h.deps, userId, { pausedUntil: null })).settings?.pausedUntil,
    ).toBeNull();
    await expectCode(
      setPause(h.deps, userId, { pausedUntil: new Date(NOW.getTime() - 1000) }),
      'VALIDATION_INVALID',
    );
    await expectCode(
      setPause(h.deps, userId, { pausedUntil: new Date(NOW.getTime() + 366 * DAY) }),
      'VALIDATION_INVALID',
    );
    const noProfile = await person('ALUMNI');
    await expectCode(setPause(h.deps, noProfile, { pausedUntil: until }), 'MENTOR_NOT_ELIGIBLE');
  });
});

// =============================================================================================
// Kart 572: öğrenci mentor. NOW = Haziran 2030 → akademik yıl 2029: 2027 girişli 3., 2029 girişli 1. sınıftır.
describe('öğrenci mentor (kart 572)', () => {
  const THIRD = 2027;
  const SECOND = 2028;
  const FIRST = 2029;
  const base = {
    monthlyCapacity: 6,
    sessionMinutes: 30 as const,
    meetingModes: ['ONLINE' as const],
    inPersonNote: null,
    isActive: true,
  };
  const wedRules = { rules: [{ weekday: 3, startMinute: 600, endMinute: 720, mode: null }] };
  /** Ayarları ve çarşamba müsaitliği tamam öğrenci mentor. */
  async function studentMentor(entryYear = THIRD) {
    const userId = await person('STUDENT', inst.deptA1, undefined, entryYear);
    const h = harness();
    await saveMentorSettings(h.deps, userId, base);
    await saveAvailability(h.deps, userId, wedRules);
    return userId;
  }

  it('3. sınıf deneyimsiz öğrenci mentordur; 2. sınıf ve 1. sınıf değildir', async () => {
    const h = harness();
    const third = await person('STUDENT', inst.deptA1, undefined, THIRD);
    expect(await db.experience.count({ where: { authorId: third } })).toBe(0);
    expect(await getMyMentorSettings(h.deps, third)).toMatchObject({
      eligible: true,
      studentMentor: true,
      settings: null,
    });
    expect((await saveMentorSettings(h.deps, third, base)).settings).toMatchObject({
      isActive: true,
    });
    for (const entryYear of [SECOND, FIRST]) {
      const lower = await person('STUDENT', inst.deptA1, undefined, entryYear);
      expect(await getMyMentorSettings(h.deps, lower)).toMatchObject({
        eligible: false,
        studentMentor: false,
      });
      await expectCode(saveMentorSettings(h.deps, lower, base), 'MENTOR_NOT_ELIGIBLE');
      await expectCode(setMentorActive(h.deps, lower, { isActive: false }), 'MENTOR_NOT_ELIGIBLE');
      expect(await db.mentorProfile.count({ where: { userId: lower } })).toBe(0);
    }
    // Mezun mentor öğrenci sayılmaz.
    expect(await getMyMentorSettings(h.deps, await person('ALUMNI'))).toMatchObject({
      eligible: true,
      studentMentor: false,
    });
  });

  it('sınıf hesaplanır: Eylül akademik yılı değişince 2. sınıf kendiliğinden mentor olur', async () => {
    const userId = await person('STUDENT', inst.deptA1, undefined, SECOND);
    const june = harness();
    const september = harness({ now: new Date('2030-09-02T09:00:00Z') });
    expect((await getMyMentorSettings(june.deps, userId)).eligible).toBe(false);
    expect((await getMyMentorSettings(september.deps, userId)).eligible).toBe(true);
  });

  it('bırakan öğrenci mentor listeden ve randevudan çıkar; dönünce ayarlar ve saatler duruyor', async () => {
    const h = harness();
    const mentor = await studentMentor();
    const mentee = await person('STUDENT', inst.deptA1, undefined, FIRST);
    expect((await listSlots(h.deps, mentee, { mentorId: mentor })).slots.length).toBeGreaterThan(0);

    const left = await setMentorActive(h.deps, mentor, { isActive: false });
    expect(left.settings).toMatchObject({ isActive: false, monthlyCapacity: 6 });
    expect(left.rules).toHaveLength(1);
    await expectCode(listSlots(h.deps, mentee, { mentorId: mentor }), 'RESOURCE_NOT_FOUND');
    await expectCode(ask(h, mentee, mentor), 'RESOURCE_NOT_FOUND');

    const back = await setMentorActive(h.deps, mentor, { isActive: true });
    expect(back.settings).toMatchObject({ isActive: true, monthlyCapacity: 6 });
    expect(back.rules).toHaveLength(1);
    expect((await ask(h, mentee, mentor)).status).toBe('REQUESTED');
  });

  it('hiç ayar kaydetmemiş öğrenci mentor bırakabilir (kapalı satır kurulur, listelenmez); bırakmak randevuyu iptal etmez', async () => {
    const h = harness();
    const bare = await person('STUDENT', inst.deptA1, undefined, THIRD);
    expect(await db.mentorProfile.count({ where: { userId: bare } })).toBe(0);
    expect((await setMentorActive(h.deps, bare, { isActive: false })).settings).toMatchObject({
      isActive: false,
    });
    expect(await db.mentorProfile.findUniqueOrThrow({ where: { userId: bare } })).toMatchObject({
      isActive: false,
    });

    const mentor = await studentMentor();
    const mentee = await person('STUDENT', inst.deptA1, undefined, FIRST);
    const requested = await ask(h, mentee, mentor);
    const left = await setMentorActive(h.deps, mentor, { isActive: false });
    expect(left.openAppointments).toBe(1);
    // Bekleyen randevu sessizce iptal edilmez; mentor yine yanıtlayabilir.
    expect((await dbRow(requested.id)).status).toBe('REQUESTED');
    await respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: requested.id });
    expect((await dbRow(requested.id)).status).toBe('CONFIRMED');
  });

  it('saat açan mentorun ayar satırı yoksa açık kurulur; boş kayıt kurmaz, kapalı satır açılmaz (kart 628)', async () => {
    const h = harness();
    const mentee = await person('STUDENT', inst.deptA1, undefined, FIRST);
    const alumnus = await person('ALUMNI');
    await saveAvailability(h.deps, alumnus, { rules: [] });
    expect(await db.mentorProfile.count({ where: { userId: alumnus } })).toBe(0);
    await expectCode(listSlots(h.deps, mentee, { mentorId: alumnus }), 'RESOURCE_NOT_FOUND');

    const saved = await saveAvailability(h.deps, alumnus, wedRules);
    expect(saved.settings).toMatchObject({
      isActive: true,
      monthlyCapacity: 4,
      sessionMinutes: 30,
      meetingModes: ['ONLINE'],
    });
    expect((await listSlots(h.deps, mentee, { mentorId: alumnus })).slots.length).toBeGreaterThan(
      0,
    );

    await setMentorActive(h.deps, alumnus, { isActive: false });
    expect((await saveAvailability(h.deps, alumnus, wedRules)).settings?.isActive).toBe(false);
    await expectCode(listSlots(h.deps, mentee, { mentorId: alumnus }), 'RESOURCE_NOT_FOUND');
  });

  it('saat kaydının kurduğu satır firma sıralamasında görünmez; var olan firma tercihi değişmez', async () => {
    const h = harness();
    const viewer = await person();
    const ranked = async () =>
      (await companyMentorRanking(db, viewer, inst.deptA1)).map((row) => row.id);
    const fresh = await person('ALUMNI');
    await saveAvailability(h.deps, fresh, wedRules);
    expect(await db.mentorProfile.findUniqueOrThrow({ where: { userId: fresh } })).toMatchObject({
      isActive: true,
      companyRankingVisible: false,
    });
    expect(await ranked()).not.toContain(fresh);
    // Ayar kaydıyla açık seçim yapan mentor görünür; sonraki saat kaydı tercihi korur.
    const chosen = await mentorWith();
    await saveAvailability(h.deps, chosen, wedRules);
    expect(await ranked()).toContain(chosen);
    const block = { blockerId: chosen, blockedId: viewer };
    await db.messageBlock.create({ data: block });
    expect(await ranked()).not.toContain(chosen);
    await db.messageBlock.delete({ where: { blockerId_blockedId: block } });
    expect(await ranked()).toContain(chosen);
  });

  it('süresi dolmuş istekler ilk sayfayı doldurup geçerli isteği dışarı itemez, sayaca girmez', async () => {
    const h = harness();
    const mentor = await mentorWith();
    const expired: string[] = [];
    for (let index = 0; index < 20; index += 1) {
      const startsAt = new Date(NOW.getTime() + DAY + index * HOUR);
      const row = await db.appointment.create({
        data: {
          mentorId: mentor,
          menteeId: await person(),
          startsAt,
          endsAt: new Date(startsAt.getTime() + HOUR / 2),
          mode: 'ONLINE',
          status: 'REQUESTED',
          expiresAt: new Date(NOW.getTime() - HOUR),
        },
      });
      expired.push(row.id);
    }
    const valid = await ask(h, await person(), mentor);
    for (const statuses of [['REQUESTED' as const], undefined]) {
      const input = { role: 'MENTOR' as const, ...(statuses ? { statuses } : {}) };
      const first = await listMyAppointments(h.deps, mentor, input);
      expect(first.items[0]!.id).toBe(valid.id);
      const second = await listMyAppointments(h.deps, mentor, {
        ...input,
        cursor: first.nextCursor!,
      });
      expect([...first.items, ...second.items].map((item) => item.id)).toEqual([
        valid.id,
        ...expired,
      ]);
    }
    expect(await countPendingRequests(db, mentor, NOW)).toBe(1);
  });

  /** İki geçerli istek: ilki bir saat sonra, ikincisi verilen süre sonra dolar. */
  async function twoRequests(secondTtl: number) {
    const h = harness();
    const mentor = await mentorWith();
    const first = await ask(h, await person(), mentor);
    const second = await ask(h, await person(), mentor, WED_1030);
    for (const [id, ttl] of [
      [first.id, HOUR],
      [second.id, secondTtl],
    ] as const) {
      await db.appointment.update({
        where: { id },
        data: { expiresAt: new Date(NOW.getTime() + ttl) },
      });
    }
    return { h, mentor, first: first.id, second: second.id };
  }

  it.each([
    ['ilkinin süresi dolsa da', DAY, false],
    ['süpürme ilkini EXPIRED yapsa da', DAY, true],
    ['ikisinin de süresi dolsa da', HOUR, false],
  ])('iki okuma arasında %s sıradaki istek atlanmaz', async (_, secondTtl, swept) => {
    const { h, mentor, first, second } = await twoRequests(secondTtl);
    const input = { role: 'MENTOR' as const, limit: 1 };
    const opened = await listMyAppointments(h.deps, mentor, input);
    expect(opened.items.map((item) => item.id)).toEqual([first]);
    if (swept) await db.appointment.update({ where: { id: first }, data: { status: 'EXPIRED' } });
    const later = harness({ now: new Date(NOW.getTime() + 2 * HOUR) });
    const next = await listMyAppointments(later.deps, mentor, {
      ...input,
      cursor: opened.nextCursor!,
    });
    // Sayfa sınırları ilk okumanın anına göredir.
    expect(next.items.map((item) => item.id)).toEqual([second]);
  });

  it('imleçteki uzak gelecek anı şimdiye çekilir', async () => {
    const { h, mentor, first, second } = await twoRequests(DAY);
    const forged = await listMyAppointments(h.deps, mentor, {
      role: 'MENTOR',
      cursor: `${first}~999999999999999~0`,
    });
    expect(forged.items.map((item) => item.id)).toEqual([second]);
  });

  it('gelen kutusu sorgusu yalnız kendi mentorluk randevularını verir; bekleyenler önce', async () => {
    const h = harness();
    const [first, second] = [await mentorWith(), await mentorWith()];
    const mentee = await person();
    const request = await ask(h, mentee, first);
    const inbox = {
      role: 'MENTOR' as const,
      statuses: ['REQUESTED' as const, 'CONFIRMED' as const],
    };
    expect((await listMyAppointments(h.deps, first, inbox)).items.map((item) => item.id)).toEqual([
      request.id,
    ]);
    expect((await listMyAppointments(h.deps, second, inbox)).items).toEqual([]);
    expect((await listMyAppointments(h.deps, mentee, inbox)).items).toEqual([]);
  });

  it('müsaitliksiz öğrenci mentordan randevu alınamaz; mezun mentor kuralsız da listelenir', async () => {
    const h = harness();
    const mentee = await person('STUDENT', inst.deptA1, undefined, FIRST);
    const bare = await person('STUDENT', inst.deptA1, undefined, THIRD);
    await saveMentorSettings(h.deps, bare, base);
    await expectCode(listSlots(h.deps, mentee, { mentorId: bare }), 'RESOURCE_NOT_FOUND');
    await saveAvailability(h.deps, bare, wedRules);
    expect((await listSlots(h.deps, mentee, { mentorId: bare })).slots.length).toBeGreaterThan(0);
    // Kuralı silince yine listelenmez.
    await saveAvailability(h.deps, bare, { rules: [] });
    await expectCode(listSlots(h.deps, mentee, { mentorId: bare }), 'RESOURCE_NOT_FOUND');
    const alumnus = await person('ALUMNI');
    await saveMentorSettings(h.deps, alumnus, base);
    expect((await listSlots(h.deps, mentee, { mentorId: alumnus })).slots).toHaveLength(0);
  });

  it('3. sınıf öğrenci başka 3. sınıf öğrenci mentordan randevu alabilir; 1-2. sınıf da alabilir; kendinden alamaz', async () => {
    const h = harness();
    const mentorA = await studentMentor();
    const mentorB = await studentMentor();
    expect((await ask(h, mentorA, mentorB, WED_11)).status).toBe('REQUESTED');
    for (const [entryYear, startsAt] of [
      [FIRST, WED_10],
      [SECOND, WED_1030],
    ] as const) {
      const lower = await person('STUDENT', inst.deptA1, undefined, entryYear);
      expect((await ask(h, lower, mentorA, startsAt)).status).toBe('REQUESTED');
    }
    await expectCode(ask(h, mentorA, mentorA), 'RESOURCE_NOT_FOUND');
  });
});

// =============================================================================================
describe('slotlar', () => {
  it('yalnız görünür mentorun slotları; e-posta paylaşımı bildirimi; yüz yüze notu', async () => {
    const h = harness();
    const mentor = await mentorWith({ modes: ['ONLINE', 'IN_PERSON'] });
    const student = await person();
    const list = await listSlots(h.deps, student, { mentorId: mentor });
    expect(list.emailShared).toBe(true);
    expect(list.mentor).toMatchObject({
      userId: mentor,
      sessionMinutes: 30,
      inPersonNote: 'Bina A, kat 2, oda 204',
    });
    expect(list.slots.slice(0, 4).map((slot) => slot.startsAt.toISOString())).toEqual([
      WED_10.toISOString(),
      WED_1030.toISOString(),
      WED_11.toISOString(),
      '2030-06-19T08:30:00.000Z',
    ]);
    expect(list.slots[0]!.modes).toEqual(['ONLINE', 'IN_PERSON']);
    expect(list.unavailableReason).toBeNull();
    expect(JSON.stringify(list)).not.toMatch(/@/);
  });

  it('görünmeyen mentor (başka üniversite, pasif, kendisi, olmayan) RESOURCE_NOT_FOUND', async () => {
    const h = harness();
    const other = await createInstitution(db);
    const foreign = await person('ALUMNI', other.deptA1);
    await saveMentorSettings(h.deps, foreign, {
      monthlyCapacity: 2,
      sessionMinutes: 30,
      meetingModes: ['ONLINE'],
      inPersonNote: null,
      isActive: true,
    });
    const inactive = await person('ALUMNI');
    await saveMentorSettings(h.deps, inactive, {
      monthlyCapacity: 2,
      sessionMinutes: 30,
      meetingModes: ['ONLINE'],
      inPersonNote: null,
      isActive: false,
    });
    const mentor = await mentorWith();
    const student = await person();
    for (const target of [foreign, inactive, randomUUID()]) {
      await expectCode(listSlots(h.deps, student, { mentorId: target }), 'RESOURCE_NOT_FOUND');
    }
    await expectCode(listSlots(h.deps, mentor, { mentorId: mentor }), 'RESOURCE_NOT_FOUND');
  });

  it('dolu slot çıkar; duraklatma ve dolu kapasite sebep döner; müsaitlik yoksa NO_AVAILABILITY', async () => {
    const h = harness();
    const mentor = await mentorWith();
    const a = await person();
    const b = await person();
    await ask(h, a, mentor, WED_1030);
    const slots = (await listSlots(h.deps, b, { mentorId: mentor })).slots.map((slot) =>
      slot.startsAt.toISOString(),
    );
    expect(slots).not.toContain(WED_1030.toISOString());
    expect(slots).toContain(WED_10.toISOString());
    expect(slots).toContain(WED_11.toISOString());

    const paused = await mentorWith();
    await setPause(h.deps, paused, { pausedUntil: new Date(NOW.getTime() + 30 * DAY) });
    expect(await listSlots(h.deps, b, { mentorId: paused })).toMatchObject({
      slots: [],
      unavailableReason: 'PAUSED',
    });

    const empty = await mentorWith({ rules: [] });
    expect(await listSlots(h.deps, b, { mentorId: empty })).toMatchObject({
      slots: [],
      unavailableReason: 'NO_AVAILABILITY',
    });
  });
});

// =============================================================================================
describe('bildirim ve hesap silme kilit sırası', () => {
  it('karşı taraf silinirken yanıt kullanıcı kilidinde bekler ve randevuyu kilitlemez', async () => {
    const h = harness(),
      mentor = await mentorWith(),
      student = await person();
    const request = await ask(h, student, mentor, NEXT_WED_10);
    const locked = Promise.withResolvers<void>(),
      release = Promise.withResolvers<void>();
    const deletion = db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${student} FOR UPDATE`;
        locked.resolve();
        await release.promise;
        await tx.appointment.update({
          where: { id: request.id },
          data: { status: 'CANCELLED', cancelledBySystem: true },
        });
      },
      { timeout: 15000 },
    );
    await locked.promise;
    const response = respondAppointment(h.deps, mentor, {
      appointmentId: request.id,
      decision: 'CONFIRM',
    });
    let waiting = false;
    try {
      for (let i = 0; i < 100; i++) {
        const rows = await db.$queryRaw<
          { waiting: boolean }[]
        >`SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND pid <> pg_backend_pid() AND wait_event_type='Lock' AND query LIKE '%FROM "User"%' AND query LIKE '%FOR NO KEY UPDATE%') AS waiting`;
        if (rows[0]?.waiting) {
          waiting = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    } finally {
      release.resolve();
    }
    expect(waiting).toBe(true);
    await expect(deletion).resolves.toBeUndefined();
    await expect(response).rejects.toMatchObject({ code: 'APPOINTMENT_NOT_REQUESTED' });
  });
});

describe('talep', () => {
  it('slota talep: REQUESTED, D11 son tarihi, mentora bildirim; görünümde e-posta yok', async () => {
    const h = harness();
    const mentor = await mentorWith();
    const student = await person('STUDENT', inst.deptA1, 'Öğrenci Ayşe');
    const view = await ask(
      h,
      student,
      mentor,
      NEXT_WED_10,
      'ONLINE',
      'CV konusunda konuşmak istiyorum',
    );
    expect(view).toMatchObject({
      status: 'REQUESTED',
      role: 'MENTEE',
      mode: 'ONLINE',
      note: 'CV konusunda konuşmak istiyorum',
    });
    // talep + 72 saat (başlangıç çok uzakta)
    expect(view.expiresAt).toEqual(new Date(NOW.getTime() + 72 * HOUR));
    expect(view.actions).toMatchObject({
      canCancel: true,
      canConfirm: false,
      canSetLink: false,
      canDownloadIcs: false,
    });
    expect(JSON.stringify(view)).not.toMatch(/@/);
    const intent = await db.notificationIntent.findFirstOrThrow({
      where: { userId: mentor, kind: 'appointment' },
    });
    expect(intent.payload).toMatchObject({
      type: 'appointment',
      event: 'requested',
      appointmentId: view.id,
    });
    expect(JSON.stringify(intent.payload)).not.toContain('Öğrenci Ayşe');
    expect(h.notifier.notices).toHaveLength(1);
    expect(h.notifier.notices[0]).toMatchObject({
      event: 'requested',
      counterpartName: 'Öğrenci Ayşe',
      recipient: { userId: mentor },
    });
    // başlangıca yakın slot: 12 saat önce sınırı daha erken
    const close = await ask(h, await person(), mentor, WED_10);
    expect(close.expiresAt).toEqual(new Date(WED_10.getTime() - 12 * HOUR));
  });

  it('üretilmeyen slot, yanlış biçim, 24 saatten yakın zaman geçersiz', async () => {
    const h = harness();
    const mentor = await mentorWith();
    const student = await person();
    for (const [startsAt, mode] of [
      [new Date(WED_10.getTime() + 60_000), 'ONLINE'], // gridde değil
      [new Date('2030-06-19T06:00:00Z'), 'ONLINE'], // müsaitlik dışı saat (09:00)
      [new Date('2030-06-20T07:00:00Z'), 'ONLINE'], // müsait olmayan gün
      [WED_10, 'IN_PERSON'], // mentor yüz yüze sunmuyor
      [new Date('2030-06-17T07:00:00Z'), 'ONLINE'], // geçmiş/yakın
    ] as const) {
      await expectCode(ask(h, student, mentor, startsAt, mode), 'APPOINTMENT_SLOT_INVALID');
    }
    expect(await db.appointment.count({ where: { menteeId: student } })).toBe(0);
  });

  it('duraklatılmış mentora talep APPOINTMENT_MENTOR_UNAVAILABLE', async () => {
    const h = harness();
    const mentor = await mentorWith();
    await setPause(h.deps, mentor, { pausedUntil: new Date(NOW.getTime() + 30 * DAY) });
    await expectCode(ask(h, await person(), mentor), 'APPOINTMENT_MENTOR_UNAVAILABLE');
  });

  it('ayın kapasitesi dolduysa o aya talep APPOINTMENT_CAPACITY_FULL (slot da listelenmez)', async () => {
    const h = harness();
    const mentor = await mentorWith({ capacity: 1 });
    const first = await ask(h, await person(), mentor, NEXT_WED_10);
    await respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: first.id });
    const other = await person();
    const later = new Date(NEXT_WED_10.getTime() + 30 * 60_000);
    await expectCode(ask(h, other, mentor, later), 'APPOINTMENT_CAPACITY_FULL');
    const listed = (await listSlots(h.deps, other, { mentorId: mentor })).slots.map((slot) =>
      slot.startsAt.getTime(),
    );
    expect(listed).not.toContain(later.getTime());
    // Temmuz ayı henüz boş
    expect(listed).toContain(new Date('2030-07-03T07:00:00Z').getTime());
  });

  it('aynı mentora yanıt bekleyen ikinci talep reddedilir; sonuçlanınca yenisi açılabilir', async () => {
    const h = harness();
    const mentor = await mentorWith();
    const student = await person();
    const first = await ask(h, student, mentor, WED_10);
    await expectCode(ask(h, student, mentor, WED_11), 'APPOINTMENT_OPEN_REQUEST_EXISTS');
    await cancelAppointment(h.deps, student, { appointmentId: first.id });
    await expect(ask(h, student, mentor, WED_11)).resolves.toMatchObject({ status: 'REQUESTED' });
  });

  it('çakışmada kod hangi tarafın dolu olduğunu söyler: öğrencinin kendi randevusu / mentorun saati', async () => {
    const h = harness();
    const m1 = await mentorWith();
    const m2 = await mentorWith();
    const student = await person();
    await ask(h, student, m1, WED_10);
    await expectCode(ask(h, student, m2, WED_10), 'APPOINTMENT_MENTEE_OVERLAP');
    await expectCode(ask(h, await person(), m1, WED_10), 'APPOINTMENT_SLOT_TAKEN');
  });

  it.each(['REQUESTED', 'CONFIRMED'] as const)(
    'öğrencinin kendi randevusuyla (%s) çakışan saat ona listelenmez, başkasına listelenir; iptalde geri gelir',
    async (status) => {
      const h = harness();
      const m1 = await mentorWith();
      const m2 = await mentorWith();
      // 10.15 başlayan slot 10.00–10.30 randevusuyla kısmen çakışır; 10.45 başlayan çakışmaz.
      const offset = await mentorWith({
        rules: [{ weekday: 3, startMinute: 615, endMinute: 720 }],
      });
      const student = await person();
      const other = await person();
      const first = async (viewer: string, mentorId: string) =>
        (await listSlots(h.deps, viewer, { mentorId })).slots[0]!.startsAt;
      const booked = await ask(h, student, m1, WED_10);
      if (status === 'CONFIRMED')
        await respondAppointment(h.deps, m1, { appointmentId: booked.id, decision: 'CONFIRM' });

      expect(await first(student, m2)).toEqual(WED_1030);
      expect(await first(other, m2)).toEqual(WED_10);
      expect(await first(student, offset)).toEqual(new Date(WED_10.getTime() + 45 * 60_000));
      expect(await first(other, offset)).toEqual(new Date(WED_10.getTime() + 15 * 60_000));

      await cancelAppointment(h.deps, student, { appointmentId: booked.id });
      expect(await first(student, m2)).toEqual(WED_10);
    },
  );

  it('süresi dolan talep saati kapatmaz (süpürme henüz koşmamış olsa da)', async () => {
    const h = harness();
    const m1 = await mentorWith();
    const m2 = await mentorWith();
    const student = await person();
    const booked = await ask(h, student, m1, WED_10);
    const list = async () => (await listSlots(h.deps, student, { mentorId: m2 })).slots;
    expect((await list())[0]!.startsAt).toEqual(WED_1030);
    await db.appointment.update({ where: { id: booked.id }, data: { expiresAt: NOW } });
    expect((await list())[0]!.startsAt).toEqual(WED_10);
  });

  it('hız sınırı: 24 saatte 10 talep; 11. RATE_LIMITED ve kayıt yazılmaz', async () => {
    const h = harness();
    const student = await person();
    const times = [0, 1, 2, 3].flatMap((slot) =>
      [0, 7, 14].map((week) => new Date(WED_10.getTime() + week * DAY + slot * 30 * 60_000)),
    );
    for (let index = 0; index < 10; index += 1) {
      const mentor = await mentorWith({
        rules: [{ weekday: 3, startMinute: 600, endMinute: 720 }],
      });
      await ask(h, student, mentor, times[index]!);
    }
    const mentor = await mentorWith();
    await expectCode(ask(h, student, mentor), 'RATE_LIMITED');
    expect(await db.appointment.count({ where: { menteeId: student } })).toBe(10);
  });

  it('yetkisiz: doğrulanmamış, askıdaki öğrenci ve kendi kendine', async () => {
    const h = harness();
    const mentor = await mentorWith();
    const unverified = await createUser(db);
    await addMembership(db, {
      userId: unverified,
      departmentId: inst.deptA1,
      role: 'STUDENT',
      status: 'PENDING',
      entryYear: 2024,
    });
    await expectCode(ask(h, unverified, mentor), 'AUTH_NOT_VERIFIED');
    const suspended = await person();
    await db.user.update({ where: { id: suspended }, data: { banned: true } });
    await expectCode(ask(h, suspended, mentor), 'AUTH_ACCOUNT_SUSPENDED');
    await expectCode(ask(h, mentor, mentor), 'RESOURCE_NOT_FOUND');
  });

  it('EŞZAMANLI: aynı slota birden çok öğrenci — yalnız biri alır, kalanı APPOINTMENT_SLOT_TAKEN (exclusion)', async () => {
    const h = harness();
    const mentor = await mentorWith();
    const students = await Promise.all(Array.from({ length: 6 }, () => person()));
    const results = await Promise.allSettled(
      students.map((student) => ask(h, student, mentor, WED_10)),
    );
    const ok = results.filter((result) => result.status === 'fulfilled');
    expect(ok).toHaveLength(1);
    for (const result of results) {
      if (result.status === 'rejected')
        expect((result.reason as { code: string }).code).toBe('APPOINTMENT_SLOT_TAKEN');
    }
    expect(await db.appointment.count({ where: { mentorId: mentor, status: 'REQUESTED' } })).toBe(
      1,
    );
  });

  it('EŞZAMANLI: aynı öğrenciden aynı mentora çift tıklama — tek talep', async () => {
    const h = harness();
    const mentor = await mentorWith();
    const student = await person();
    const results = await Promise.allSettled([
      ask(h, student, mentor, WED_10),
      ask(h, student, mentor, WED_11),
      ask(h, student, mentor, WED_1030),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await db.appointment.count({ where: { menteeId: student } })).toBe(1);
  });
});

// =============================================================================================
describe('yanıt', () => {
  async function requested(
    options: {
      capacity?: number;
      modes?: ('ONLINE' | 'IN_PERSON')[];
      mode?: 'ONLINE' | 'IN_PERSON';
      startsAt?: Date;
      calendar?: FakeCalendar | null;
    } = {},
  ) {
    const h = harness({ calendar: options.calendar });
    const mentor = await mentorWith({ capacity: options.capacity, modes: options.modes });
    const mentee = await person('STUDENT', inst.deptA1, 'Öğrenci Can');
    const view = await ask(
      h,
      mentee,
      mentor,
      options.startsAt ?? NEXT_WED_10,
      options.mode ?? 'ONLINE',
    );
    return { h, mentor, mentee, id: view.id };
  }

  it('talep ve onay yalnız tür ve görüşme biçimiyle birer metrik olayı üretir', async () => {
    const { h, mentor, mentee, id } = await requested();
    await respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: id });
    await expectCode(
      respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: id }),
      'APPOINTMENT_NOT_REQUESTED',
    );
    await settleEvents();
    const events = await db.event.findMany({
      where: {
        userId: { in: [mentor, mentee] },
        type: { in: ['APPOINTMENT_REQUESTED', 'APPOINTMENT_CONFIRMED'] },
      },
      select: { type: true, userId: true, props: true },
    });
    expect(events).toHaveLength(2);
    expect(events).toEqual(
      expect.arrayContaining([
        { type: 'APPOINTMENT_REQUESTED', userId: mentee, props: { mode: 'ONLINE' } },
        { type: 'APPOINTMENT_CONFIRMED', userId: mentor, props: { mode: 'ONLINE' } },
      ]),
    );
  });

  it('onay: CONFIRMED, karar anı, öğrenciye bildirim; takvim açıkken link süpürmeyle gelir', async () => {
    const { h, mentor, id } = await requested();
    const view = await respondAppointment(h.deps, mentor, {
      decision: 'CONFIRM',
      appointmentId: id,
    });
    expect(view).toMatchObject({
      status: 'CONFIRMED',
      role: 'MENTOR',
      decidedAt: NOW,
      linkNeeded: false,
    });
    expect(view.actions).toMatchObject({
      canCancel: true,
      canDownloadIcs: true,
      canConfirm: false,
    });
    expect(h.notifier.notices.at(-1)).toMatchObject({
      event: 'confirmed',
      counterpartName: 'Test Kullanıcı',
    });
    expect(await dbRow(id)).toMatchObject({
      status: 'CONFIRMED',
      calendarFailedAt: null,
      meetUrl: null,
    });
  });

  it('takvim KAPALIYSA online onay yine olur, link hemen "gerekli" ve mentora bildirim gider', async () => {
    const { h, mentor, id } = await requested({ calendar: null });
    const view = await respondAppointment(h.deps, mentor, {
      decision: 'CONFIRM',
      appointmentId: id,
    });
    expect(view).toMatchObject({ status: 'CONFIRMED', linkNeeded: true, meetUrl: null });
    expect(view.actions.canSetLink).toBe(true);
    expect(h.notifier.notices.map((n) => n.event)).toEqual([
      'requested',
      'confirmed',
      'linkNeeded',
    ]);
  });

  it('yüz yüze onayda yer notu randevuya kopyalanır; sonradan ayar değişse de randevu değişmez', async () => {
    const { h, mentor, id } = await requested({ modes: ['IN_PERSON'], mode: 'IN_PERSON' });
    const view = await respondAppointment(h.deps, mentor, {
      decision: 'CONFIRM',
      appointmentId: id,
    });
    expect(view.location).toBe('Bina A, kat 2, oda 204');
    expect(view.linkNeeded).toBe(false);
    await saveMentorSettings(h.deps, mentor, {
      monthlyCapacity: 4,
      sessionMinutes: 30,
      meetingModes: ['IN_PERSON'],
      inPersonNote: 'Yeni oda',
      isActive: true,
    });
    expect((await dbRow(id)).location).toBe('Bina A, kat 2, oda 204');
  });

  it('ret: DECLINED, gerekçe öğrenciye gider; tekrar yanıtlanamaz', async () => {
    const { h, mentor, mentee, id } = await requested();
    const view = await respondAppointment(h.deps, mentor, {
      decision: 'DECLINE',
      appointmentId: id,
      reason: 'O hafta seyahatteyim',
    });
    expect(view.status).toBe('DECLINED');
    expect(h.notifier.notices.at(-1)).toMatchObject({
      event: 'declined',
      reason: 'O hafta seyahatteyim',
      recipient: { userId: mentee },
    });
    expect((await getAppointment(h.deps, mentee, { appointmentId: id })).cancelReason).toBe(
      'O hafta seyahatteyim',
    );
    await expectCode(
      respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: id }),
      'APPOINTMENT_NOT_REQUESTED',
    );
  });

  it('yalnız randevunun mentoru yanıtlar; öğrenci ve yabancı RESOURCE_NOT_FOUND', async () => {
    const { h, mentee, id } = await requested();
    const stranger = await mentorWith();
    await expectCode(
      respondAppointment(h.deps, mentee, { decision: 'CONFIRM', appointmentId: id }),
      'RESOURCE_NOT_FOUND',
    );
    await expectCode(
      respondAppointment(h.deps, stranger, { decision: 'CONFIRM', appointmentId: id }),
      'RESOURCE_NOT_FOUND',
    );
    await expectCode(
      respondAppointment(h.deps, stranger, { decision: 'CONFIRM', appointmentId: randomUUID() }),
      'RESOURCE_NOT_FOUND',
    );
    expect((await dbRow(id)).status).toBe('REQUESTED');
  });

  it('yanıt süresi dolduysa APPOINTMENT_EXPIRED; süpürme EXPIRED yapmışsa da', async () => {
    const { h, mentor, id } = await requested();
    const late = { ...h.deps, now: () => new Date(NOW.getTime() + 72 * HOUR) };
    await expectCode(
      respondAppointment(late, mentor, { decision: 'CONFIRM', appointmentId: id }),
      'APPOINTMENT_EXPIRED',
    );
    await db.appointment.update({ where: { id }, data: { status: 'EXPIRED' } });
    await expectCode(
      respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: id }),
      'APPOINTMENT_EXPIRED',
    );
  });

  it('KAPASİTE: ayın kapasitesi dolunca onay APPOINTMENT_CAPACITY_FULL; düğme sebebi görünümde; ret serbest', async () => {
    const h = harness();
    const mentor = await mentorWith({ capacity: 1 });
    const [a, b] = [await person(), await person()];
    const first = await ask(h, a, mentor, NEXT_WED_10);
    const second = await ask(h, b, mentor, new Date(NEXT_WED_10.getTime() + 30 * 60_000));
    await respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: first.id });
    const list = await listMyAppointments(h.deps, mentor, {
      role: 'MENTOR',
      statuses: ['REQUESTED'],
    });
    expect(list.items[0]!.actions).toMatchObject({
      canConfirm: false,
      confirmBlockedReason: 'CAPACITY_FULL',
      canDecline: true,
    });
    await expectCode(
      respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: second.id }),
      'APPOINTMENT_CAPACITY_FULL',
    );
    expect((await dbRow(second.id)).status).toBe('REQUESTED');
    await expect(
      respondAppointment(h.deps, mentor, { decision: 'DECLINE', appointmentId: second.id }),
    ).resolves.toMatchObject({ status: 'DECLINED' });
  });

  it('kapasite takvim ayına göredir: ay sonu/ay başı farklı sayılır', async () => {
    const h = harness();
    const mentor = await mentorWith({
      capacity: 1,
      rules: [
        { weekday: 3, startMinute: 600, endMinute: 660 },
        { weekday: 1, startMinute: 600, endMinute: 660 },
      ],
    });
    const students = [await person(), await person()];
    // 2030-06-26 çarşamba (haziran) ve 2030-07-03 çarşamba (temmuz)
    const june = await ask(h, students[0]!, mentor, NEXT_WED_10);
    const july = await ask(h, students[1]!, mentor, new Date('2030-07-03T07:00:00Z'));
    await respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: june.id });
    await expect(
      respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: july.id }),
    ).resolves.toMatchObject({ status: 'CONFIRMED' });
  });

  it('EŞZAMANLI onaylar: kapasite 1 iken iki talep aynı anda onaylanırsa yalnız biri geçer', async () => {
    const h = harness();
    const mentor = await mentorWith({ capacity: 1 });
    const views = [];
    for (let index = 0; index < 3; index += 1) {
      views.push(
        await ask(h, await person(), mentor, new Date(NEXT_WED_10.getTime() + index * 30 * 60_000)),
      );
    }
    const results = await Promise.allSettled(
      views.map((view) =>
        respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: view.id }),
      ),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of results)
      if (r.status === 'rejected')
        expect((r.reason as { code: string }).code).toBe('APPOINTMENT_CAPACITY_FULL');
    expect(await db.appointment.count({ where: { mentorId: mentor, status: 'CONFIRMED' } })).toBe(
      1,
    );
  });

  it('onay hatırlatma anından sonra gelirse hatırlatma onayla birlikte gider, süpürme tekrar göndermez', async () => {
    const { h, mentor, id } = await requested({ startsAt: WED_10 });
    // Başlangıca 20 saat kala onay
    const lateNow = new Date(WED_10.getTime() - 20 * HOUR);
    await db.appointment.update({
      where: { id },
      data: { expiresAt: new Date(WED_10.getTime() - 12 * HOUR) },
    });
    const late = { ...h.deps, now: () => lateNow };
    await respondAppointment(late, mentor, { decision: 'CONFIRM', appointmentId: id });
    expect(h.notifier.notices.at(-1)).toMatchObject({ event: 'confirmed', withReminder: true });
    expect((await dbRow(id)).reminderSentAt).toEqual(lateNow);
  });
});

// =============================================================================================
describe('iptal ve link', () => {
  async function confirmed(options: { calendar?: FakeCalendar | null } = {}) {
    const h = harness({ calendar: options.calendar });
    const mentor = await mentorWith();
    const mentee = await person();
    const view = await ask(h, mentee, mentor, NEXT_WED_10);
    await respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: view.id });
    return { h, mentor, mentee, id: view.id };
  }

  it('öğrenci talebini geri çeker; mentor bekleyen talebi iptal edemez (reddeder)', async () => {
    const h = harness();
    const mentor = await mentorWith();
    const mentee = await person();
    const view = await ask(h, mentee, mentor, NEXT_WED_10);
    await expectCode(
      cancelAppointment(h.deps, mentor, { appointmentId: view.id }),
      'APPOINTMENT_NOT_CANCELLABLE',
    );
    const cancelled = await cancelAppointment(h.deps, mentee, {
      appointmentId: view.id,
      reason: 'Vazgeçtim',
    });
    expect(cancelled).toMatchObject({
      status: 'CANCELLED',
      cancelledBy: 'MENTEE',
      cancelReason: 'Vazgeçtim',
    });
    expect(h.notifier.notices.at(-1)).toMatchObject({
      event: 'cancelled',
      recipient: { userId: mentor },
    });
    await expectCode(
      cancelAppointment(h.deps, mentee, { appointmentId: view.id }),
      'APPOINTMENT_NOT_CANCELLABLE',
    );
  });

  it('mentor gerekçeyle iptal ettiğinde öğrenciye uygulama içi bildirim ve e-posta niyeti oluşur', async () => {
    const { h, mentor, mentee, id } = await confirmed();
    const reason = 'Dersim uzadı';
    expect(await cancelAppointment(h.deps, mentor, { appointmentId: id, reason })).toMatchObject({
      status: 'CANCELLED',
      cancelledBy: 'MENTOR',
      cancelReason: reason,
    });
    expect(h.notifier.notices.at(-1)).toMatchObject({
      event: 'cancelled',
      appointmentId: id,
      recipient: { userId: mentee },
      reason,
    });
    expect(
      await db.inAppNotification.count({
        where: { userId: mentee, kind: 'appointmentCancelled', refId: id },
      }),
    ).toBe(1);
    expect(
      await db.notificationIntent.findUnique({
        where: { key: `appointment:cancelled:${id}:${mentee}` },
      }),
    ).toMatchObject({
      userId: mentee,
      kind: 'appointment',
      payload: {
        type: 'appointment',
        event: 'cancelled',
        appointmentId: id,
      },
    });
  });

  it('onaylı randevu iki taraftan da iptal edilir; başlamışsa edilmez; yabancı göremez', async () => {
    const a = await confirmed();
    expect(await cancelAppointment(a.h.deps, a.mentor, { appointmentId: a.id })).toMatchObject({
      status: 'CANCELLED',
      cancelledBy: 'MENTOR',
    });
    const b = await confirmed();
    expect(
      await cancelAppointment(b.h.deps, b.mentee, { appointmentId: b.id, reason: 'Sınavım çıktı' }),
    ).toMatchObject({ cancelledBy: 'MENTEE' });
    const c = await confirmed();
    const stranger = await person();
    await expectCode(
      cancelAppointment(c.h.deps, stranger, { appointmentId: c.id }),
      'RESOURCE_NOT_FOUND',
    );
    const started = { ...c.h.deps, now: () => new Date(NEXT_WED_10.getTime() + 1) };
    await expectCode(
      cancelAppointment(started, c.mentee, { appointmentId: c.id }),
      'APPOINTMENT_NOT_CANCELLABLE',
    );
    expect((await dbRow(c.id)).status).toBe('CONFIRMED');
  });

  it('dolu slot listede/talepte yok; iptal slotu serbest bırakır (exclusion yalnız bekleyen/onaylıyı tutar)', async () => {
    const a = await confirmed();
    const other = await person();
    await expectCode(ask(a.h, other, a.mentor, NEXT_WED_10), 'APPOINTMENT_SLOT_TAKEN');
    await cancelAppointment(a.h.deps, a.mentee, { appointmentId: a.id });
    await expect(ask(a.h, other, a.mentor, NEXT_WED_10)).resolves.toMatchObject({
      status: 'REQUESTED',
    });
  });

  it('elle link: yalnız mentor, yalnız takvim linki üretemediyse; https; öğrenciye bildirim', async () => {
    const { h, mentor, mentee, id } = await confirmed({ calendar: null });
    await expectCode(
      setMeetLink(h.deps, mentee, { appointmentId: id, url: 'https://meet.example.com/x' }),
      'RESOURCE_NOT_FOUND',
    );
    await expect(
      setMeetLink(h.deps, mentor, { appointmentId: id, url: 'http://meet.example.com/x' }),
    ).rejects.toThrow();
    const view = await setMeetLink(h.deps, mentor, {
      appointmentId: id,
      url: 'https://meet.example.com/x',
    });
    expect(view).toMatchObject({ meetUrl: 'https://meet.example.com/x', linkNeeded: false });
    expect(h.notifier.notices.at(-1)).toMatchObject({
      event: 'linkAdded',
      meetUrl: 'https://meet.example.com/x',
    });
    await expectCode(
      setMeetLink(h.deps, mentor, { appointmentId: id, url: 'https://meet.example.com/y' }),
      'APPOINTMENT_LINK_NOT_NEEDED',
    );
  });

  it('link gerekmiyorsa (bekleyen, iptal, takvim henüz denemede) eklenemez', async () => {
    const h = harness();
    const mentor = await mentorWith();
    const mentee = await person();
    const view = await ask(h, mentee, mentor, NEXT_WED_10);
    await expectCode(
      setMeetLink(h.deps, mentor, { appointmentId: view.id, url: 'https://meet.example.com/x' }),
      'APPOINTMENT_LINK_NOT_NEEDED',
    );
    await respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: view.id }); // takvim açık: süpürme bekleniyor
    await expectCode(
      setMeetLink(h.deps, mentor, { appointmentId: view.id, url: 'https://meet.example.com/x' }),
      'APPOINTMENT_LINK_NOT_NEEDED',
    );
  });
});

// =============================================================================================
describe('okuma', () => {
  it('iş sırası: yanıt bekleyen → yaklaşan → geçmiş; eşit tarih ve üç grup arasında imleç kayıpsızdır', async () => {
    const mentor = await mentorWith({ capacity: 40 });
    const h = harness();
    const definitions = [
      { id: 'ff2650000000000000000001', status: 'COMPLETED', offset: -10 * DAY },
      { id: 'ee2650000000000000000002', status: 'COMPLETED', offset: -HOUR },
      { id: 'dd2650000000000000000003', status: 'COMPLETED', offset: -HOUR },
      { id: 'cc2650000000000000000004', status: 'CONFIRMED', offset: 0 },
      { id: 'bb2650000000000000000005', status: 'CONFIRMED', offset: HOUR },
      { id: '01265000-0000-4000-8000-000000000006', status: 'REQUESTED', offset: 2 * DAY },
      { id: '00265000-0000-4000-8000-000000000007', status: 'REQUESTED', offset: DAY },
    ] as const;
    for (const row of definitions) {
      const startsAt = new Date(NOW.getTime() + row.offset);
      await db.appointment.create({
        data: {
          id: row.id,
          mentorId: mentor,
          menteeId: await person(),
          startsAt,
          endsAt: new Date(startsAt.getTime() + 30 * 60_000),
          mode: 'ONLINE',
          status: row.status,
          expiresAt: new Date(startsAt.getTime() - HOUR),
          decidedAt: row.status === 'REQUESTED' ? null : new Date(startsAt.getTime() - HOUR),
        },
      });
    }
    const expected = [
      definitions[6].id,
      definitions[5].id,
      definitions[3].id,
      definitions[4].id,
      definitions[2].id,
      definitions[1].id,
      definitions[0].id,
    ];
    expect(
      (await listMyAppointments(h.deps, mentor, { role: 'MENTOR' })).items.map((row) => row.id),
    ).toEqual(expected);
    // Her sınırı kes: aynı saatli iki geçmiş kayıt ve iki grup geçişi dahil.
    for (const limit of [1, 2, 3, 4]) {
      const ids: string[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < definitions.length + 1; page++) {
        const result = await listMyAppointments(h.deps, mentor, { role: 'MENTOR', limit, cursor });
        ids.push(...result.items.map((row) => row.id));
        if (!result.nextCursor) break;
        cursor = result.nextCursor;
      }
      expect(ids, `limit=${limit}`).toEqual(expected);
    }
    const stranger = await person();
    // Gerçek bir imleç: başkası, öbür rol ya da filtre dışı kayıt onunla sayfa açamaz.
    const borrowed = (await listMyAppointments(h.deps, mentor, { role: 'MENTOR', limit: 1 }))
      .nextCursor!;
    expect(
      (await listMyAppointments(h.deps, stranger, { role: 'MENTOR', cursor: borrowed })).items,
    ).toEqual([]);
    for (const cursor of [borrowed, expected[0], 'olmayan-imlec']) {
      expect(
        (
          await listMyAppointments(h.deps, mentor, {
            role: 'MENTOR',
            statuses: ['COMPLETED'],
            cursor,
          })
        ).items,
      ).toEqual([]);
    }
    expect(
      (await listMyAppointments(h.deps, mentor, { role: 'MENTEE', cursor: borrowed })).items,
    ).toEqual([]);
    expect(
      (
        await listMyAppointments(h.deps, mentor, { role: 'MENTOR', statuses: ['COMPLETED'] })
      ).items.map((row) => row.id),
    ).toEqual(expected.slice(4));
  });
  it('liste yalnız kendi randevuları; rol ve durum süzgeci; sayfalama; karşı taraf adı, e-posta yok', async () => {
    const h = harness();
    const mentor = await mentorWith({ capacity: 10 });
    const mentee = await person('STUDENT', inst.deptA1, 'Öğrenci Deniz');
    const stranger = await person();
    const ids: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      const m = await person();
      ids.push((await ask(h, m, mentor, new Date(NEXT_WED_10.getTime() + index * 30 * 60_000))).id);
    }
    const own = await ask(h, mentee, await mentorWith(), NEXT_WED_10);
    const asMentor = await listMyAppointments(h.deps, mentor, { role: 'MENTOR', limit: 2 });
    expect(asMentor.items).toHaveLength(2);
    expect(asMentor.nextCursor).not.toBeNull();
    const rest = await listMyAppointments(h.deps, mentor, {
      role: 'MENTOR',
      limit: 2,
      cursor: asMentor.nextCursor!,
    });
    expect([...asMentor.items, ...rest.items].map((i) => i.id).sort()).toEqual([...ids].sort());
    expect(asMentor.items.every((item) => item.role === 'MENTOR')).toBe(true);
    expect(JSON.stringify(asMentor)).not.toMatch(/@/);
    const asMentee = await listMyAppointments(h.deps, mentee, { role: 'MENTEE' });
    expect(asMentee.items.map((i) => i.id)).toEqual([own.id]);
    expect(asMentee.items[0]!.counterpart.userId).not.toBe(mentee);
    expect((await listMyAppointments(h.deps, stranger, { role: 'MENTEE' })).items).toEqual([]);
    expect(
      (await listMyAppointments(h.deps, mentor, { role: 'MENTOR', statuses: ['CONFIRMED'] })).items,
    ).toEqual([]);
    // rol başkasının randevusuna yetki vermez
    expect((await listMyAppointments(h.deps, stranger, { role: 'MENTOR' })).items).toEqual([]);
  });

  it('randevu ayrıntısı yalnız katılımcıya; yabancıya RESOURCE_NOT_FOUND', async () => {
    const h = harness();
    const mentor = await mentorWith();
    const mentee = await person();
    const view = await ask(h, mentee, mentor, NEXT_WED_10);
    expect((await getAppointment(h.deps, mentor, { appointmentId: view.id })).role).toBe('MENTOR');
    expect((await getAppointment(h.deps, mentee, { appointmentId: view.id })).role).toBe('MENTEE');
    await expectCode(
      getAppointment(h.deps, await person(), { appointmentId: view.id }),
      'RESOURCE_NOT_FOUND',
    );
  });

  it('ayrıntıdan yeni istek yalnız öğrenciye, kapanan durumda ve açık mentorda', async () => {
    const h = harness();
    const mentor = await mentorWith();
    const mentee = await person();
    const row = await ask(h, mentee, mentor);
    const read = (userId = mentee) => getAppointment(h.deps, userId, { appointmentId: row.id });
    expect((await read()).canRequestAgain).toBe(false);

    for (const status of ['DECLINED', 'EXPIRED', 'COMPLETED', 'CANCELLED'] as const) {
      await db.appointment.update({
        where: { id: row.id },
        data: {
          status,
          decidedAt: status === 'EXPIRED' ? null : NOW,
          cancelledById: status === 'CANCELLED' ? mentee : null,
        },
      });
      expect((await read()).canRequestAgain, status).toBe(true);
      expect((await read(mentor)).canRequestAgain, status).toBe(false);
    }

    const pending = await ask(h, mentee, mentor, WED_11);
    expect((await read()).canRequestAgain).toBe(false);
    await db.appointment.delete({ where: { id: pending.id } });
    await setPause(h.deps, mentor, { pausedUntil: new Date(NOW.getTime() + DAY) });
    expect((await read()).canRequestAgain).toBe(false);
    await setPause(h.deps, mentor, { pausedUntil: null });
    await saveAvailability(h.deps, mentor, { rules: [] });
    expect((await read()).canRequestAgain).toBe(false);
    await setMentorActive(h.deps, mentor, { isActive: false });
    expect((await read()).canRequestAgain).toBe(false);
  });

  it('ilerideki onaylı randevunun ayrıntısında yeni istek eylemi yok', async () => {
    const h = harness();
    const mentor = await mentorWith();
    const mentee = await person();
    const row = await ask(h, mentee, mentor);
    await respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: row.id });
    expect((await listSlots(h.deps, mentee, { mentorId: mentor })).slots.length).toBeGreaterThan(0);

    const detail = await getAppointment(h.deps, mentee, { appointmentId: row.id });
    expect(detail.startsAt.getTime()).toBeGreaterThan(NOW.getTime());
    expect(detail).toMatchObject({ status: 'CONFIRMED', canRequestAgain: false });
  });

  it('onaylı görüşmenin bitişinden sonra yalnız danışan yeniden istek açabilir', async () => {
    const h = harness();
    const mentor = await mentorWith();
    const mentee = await person();
    const row = await ask(h, mentee, mentor);
    const input = { appointmentId: row.id };
    await respondAppointment(h.deps, mentor, { ...input, decision: 'CONFIRM' });

    const read = (userId: string, now: Date) =>
      getAppointment({ ...h.deps, now: () => now }, userId, input);
    const after = new Date(row.endsAt.getTime() + 1);
    expect((await read(mentee, row.endsAt)).canRequestAgain).toBe(false);
    expect(await read(mentee, after)).toMatchObject({
      status: 'CONFIRMED',
      canRequestAgain: true,
      actions: { canCancel: false },
    });
    expect((await read(mentor, after)).canRequestAgain).toBe(false);
    await expectCode(
      cancelAppointment({ ...h.deps, now: () => after }, mentee, input),
      'APPOINTMENT_NOT_CANCELLABLE',
    );
  });

  it('bu ayın kapasitesi doluysa sonraki ayın saatleri açık olsa da ayrıntıda yeni istek yok', async () => {
    const h = harness();
    const mentor = await mentorWith({ capacity: 1 });
    const mentee = await person();
    const cancelled = await ask(h, mentee, mentor, WED_11);
    await cancelAppointment(h.deps, mentee, { appointmentId: cancelled.id });
    const booked = await ask(h, await person(), mentor);
    await respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: booked.id });

    const list = await listSlots(h.deps, mentee, { mentorId: mentor });
    expect(list.slots[0]?.startsAt).toEqual(new Date('2030-07-03T07:00:00Z'));
    const detail = await getAppointment(h.deps, mentee, { appointmentId: cancelled.id });
    expect(detail).toMatchObject({ status: 'CANCELLED', canRequestAgain: false });
  });

  it('randevu ayrıntısı takvim etkinliği bilgisini kaydedilen etkinlik kimliğinden alır', async () => {
    const h = harness({ calendar: null });
    const mentor = await mentorWith();
    const mentee = await person();
    const row = await ask(h, mentee, mentor);
    await respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: row.id });
    const input = { appointmentId: row.id };
    await setMeetLink(h.deps, mentor, { ...input, url: 'https://meet.example.invalid/manuel' });

    expect(await getAppointment(h.deps, mentee, input)).toMatchObject({
      meetUrl: 'https://meet.example.invalid/manuel',
      calendarEventCreated: false,
    });

    await db.appointment.update({
      where: { id: row.id },
      data: { calendarEventId: 'sentetik-olay' },
    });
    expect((await getAppointment(h.deps, mentee, input)).calendarEventCreated).toBe(true);
  });

  it('.ics: onaylı randevuda iki katılımcıya, içerikte e-posta yok; bekleyen/yabancı 404', async () => {
    const h = harness({ calendar: null });
    const mentor = await mentorWith();
    const mentee = await person('STUDENT', inst.deptA1, 'Öğrenci Ece');
    const view = await ask(h, mentee, mentor, NEXT_WED_10, 'ONLINE', 'Merhaba, kısa bir not');
    await expectCode(
      getAppointmentIcs(h.deps, mentee, { appointmentId: view.id }),
      'CONSENT_REQUIRED',
    );
    await grantRequiredConsents(db, mentee);
    await grantRequiredConsents(db, mentor);
    await expectCode(
      getAppointmentIcs(h.deps, mentee, { appointmentId: view.id }),
      'RESOURCE_NOT_FOUND',
    );
    await respondAppointment(h.deps, mentor, { decision: 'CONFIRM', appointmentId: view.id });
    await setMeetLink(h.deps, mentor, {
      appointmentId: view.id,
      url: 'https://meet.example.com/ics',
    });
    for (const user of [mentor, mentee]) {
      const text = await getAppointmentIcs(h.deps, user, { appointmentId: view.id });
      expect(text).toContain('DTSTART:20300626T070000Z');
      expect(text).toContain('URL:https://meet.example.com/ics');
      expect(text).not.toMatch(/@(?!mezunportal)/);
    }
    const outsider = await person();
    await grantRequiredConsents(db, outsider);
    await expectCode(
      getAppointmentIcs(h.deps, outsider, { appointmentId: view.id }),
      'RESOURCE_NOT_FOUND',
    );
  });
});

// =============================================================================================
describe('veritabanı kısıtları', () => {
  async function pair() {
    return { mentor: await person('ALUMNI'), mentee: await person() };
  }
  const row = (
    mentorId: string,
    menteeId: string,
    startsAt: Date,
    minutes = 30,
    status: 'REQUESTED' | 'CONFIRMED' | 'CANCELLED' | 'DECLINED' = 'REQUESTED',
  ) => ({
    mentorId,
    menteeId,
    startsAt,
    endsAt: new Date(startsAt.getTime() + minutes * 60_000),
    mode: 'ONLINE' as const,
    status,
    expiresAt: new Date(startsAt.getTime() - 12 * HOUR),
    ...(status === 'CONFIRMED' || status === 'DECLINED' ? { decidedAt: NOW } : {}),
  });

  it('aynı mentorun bekleyen/onaylı aralıkları çakışamaz; yan yana ve iptal edilmiş serbest', async () => {
    const { mentor, mentee } = await pair();
    const other = await person();
    await db.appointment.create({ data: row(mentor, mentee, WED_10) });
    await expect(
      db.appointment.create({ data: row(mentor, other, new Date(WED_10.getTime() + 15 * 60_000)) }),
    ).rejects.toThrow(/no_overlap/);
    await expect(
      db.appointment.create({ data: row(mentor, other, WED_1030) }),
    ).resolves.toBeTruthy(); // bitişik
    await db.appointment.create({ data: row(mentor, await person(), WED_11, 30, 'CANCELLED') });
    await expect(
      db.appointment.create({ data: row(mentor, await person(), WED_11) }),
    ).resolves.toBeTruthy();
  });

  it('aynı öğrencinin aralıkları da çakışamaz', async () => {
    const mentee = await person();
    await db.appointment.create({ data: row(await person('ALUMNI'), mentee, WED_10) });
    await expect(
      db.appointment.create({
        data: row(await person('ALUMNI'), mentee, new Date(WED_10.getTime() + 10 * 60_000)),
      }),
    ).rejects.toThrow(/no_overlap/);
  });

  it('bekleyen tek talep, kendi kendine randevu, ters aralık, https olmayan link, uzun not reddedilir', async () => {
    const { mentor, mentee } = await pair();
    await db.appointment.create({ data: row(mentor, mentee, WED_10) });
    await expect(db.appointment.create({ data: row(mentor, mentee, WED_11) })).rejects.toThrow(
      /one_open_request/,
    );
    await expect(db.appointment.create({ data: row(mentor, mentor, WED_11) })).rejects.toThrow(
      /shape_check/,
    );
    await expect(
      db.appointment.create({ data: { ...row(mentor, await person(), WED_11), endsAt: WED_10 } }),
    ).rejects.toThrow(/shape_check/);
    await expect(
      db.appointment.create({
        data: {
          ...row(mentor, await person(), WED_11, 30, 'CONFIRMED'),
          meetUrl: 'http://x.com/a',
        },
      }),
    ).rejects.toThrow(/shape_check/);
    await expect(
      db.appointment.create({
        data: { ...row(mentor, await person(), WED_11), menteeNote: 'x'.repeat(501) },
      }),
    ).rejects.toThrow(/shape_check/);
    await expect(
      db.appointment.create({
        data: {
          ...row(mentor, await person(), WED_11, 30, 'DECLINED'),
          cancelReason: 'iptal alanı yalnız iptalde',
        },
      }),
    ).rejects.toThrow(/shape_check/);
  });
});

describe('mentor-load (gerçek kapasite sayımı)', () => {
  it('yalnız kapasite harcayan durumlar ve bu takvim ayı sayılır', async () => {
    const mentor = await person('ALUMNI');
    const spec = (
      startsAt: Date,
      status: 'CONFIRMED' | 'REQUESTED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW' | 'DECLINED',
    ) => ({
      mentorId: mentor,
      menteeId: undefined as unknown as string,
      startsAt,
      status,
    });
    const make = async (
      startsAt: Date,
      status: 'CONFIRMED' | 'REQUESTED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW' | 'DECLINED',
    ) => {
      const s = spec(startsAt, status);
      await db.appointment.create({
        data: {
          mentorId: mentor,
          menteeId: await person(),
          startsAt,
          endsAt: new Date(startsAt.getTime() + 30 * 60_000),
          mode: 'ONLINE',
          status: s.status,
          expiresAt: new Date(startsAt.getTime() - 12 * HOUR),
          ...(status === 'CONFIRMED' ||
          status === 'DECLINED' ||
          status === 'COMPLETED' ||
          status === 'NO_SHOW'
            ? { decidedAt: NOW }
            : {}),
          ...(status === 'CANCELLED' ? { cancelledBySystem: true } : {}),
        },
      });
    };
    const day = (d: number, h = 7) => new Date(Date.UTC(2030, 5, d, h));
    await make(day(19, 7), 'CONFIRMED');
    await make(day(19, 8), 'COMPLETED');
    await make(day(19, 9), 'NO_SHOW');
    await make(day(20, 7), 'REQUESTED');
    await make(day(20, 8), 'CANCELLED');
    await make(day(20, 9), 'DECLINED');
    await make(new Date('2030-07-03T07:00:00Z'), 'CONFIRMED'); // başka ay
    await make(new Date('2030-06-30T20:30:00Z'), 'CONFIRMED'); // 30 Haziran 23:30 yerel → haziran
    await make(new Date('2030-06-30T21:30:00Z'), 'CONFIRMED'); // 1 Temmuz 00:30 yerel → temmuz
    const counts = await approvedCountsThisMonth(db, [mentor, randomUUID()], NOW);
    expect(counts.get(mentor)).toBe(4);
    expect((await approvedCountsThisMonth(db, [], NOW)).size).toBe(0);
  });
});

it('inceleyici: dolan geçerli slot 20 yarışta ve kazanan commitinden sonra hep SLOT_TAKEN döner', async () => {
  for (let round = 0; round < 20; round += 1) {
    const h = harness();
    const mentor = await mentorWith();
    const students = await Promise.all(Array.from({ length: 6 }, () => person()));
    const results = await Promise.allSettled(
      students.map((student) => ask(h, student, mentor, WED_10)),
    );
    expect(
      results.filter((result) => result.status === 'fulfilled'),
      `tur ${round + 1}`,
    ).toHaveLength(1);
    for (const result of results) {
      if (result.status === 'rejected')
        expect((result.reason as { code: string }).code).toBe('APPOINTMENT_SLOT_TAKEN');
    }
    // Zamanlamaya bağlı olmayan uç: doğrulama, kazananın commitinden KESİN sonra başlar.
    await expectCode(ask(h, await person(), mentor, WED_10), 'APPOINTMENT_SLOT_TAKEN');
    expect(await db.appointment.count({ where: { mentorId: mentor, status: 'REQUESTED' } })).toBe(
      1,
    );
  }
}, 60_000);

it('yönetici yıl düzeltince mentor dizin/slot/talepten düşer; iki ileri randevu ve ayarları korunur (kart 586)', async () => {
  const h = harness();
  const mentor = await person('STUDENT', inst.deptA1, undefined, 2027);
  await saveMentorSettings(h.deps, mentor, {
    monthlyCapacity: 6,
    sessionMinutes: 30,
    meetingModes: ['ONLINE'],
    inPersonNote: null,
    isActive: true,
  });
  await saveAvailability(h.deps, mentor, {
    rules: [{ weekday: 3, startMinute: 600, endMinute: 720, mode: null }],
  });
  const first = await person(),
    second = await person(),
    viewer = await person();
  const confirmed = await ask(h, first, mentor, WED_10);
  await respondAppointment(h.deps, mentor, { appointmentId: confirmed.id, decision: 'CONFIRM' });
  const requested = await ask(h, second, mentor, WED_1030);
  const admin = await person('ACADEMIC');
  await addGrant(db, { userId: admin, scope: 'DEPARTMENT', departmentId: inst.deptA1 });
  await grantRequiredConsents(db, admin);
  const membership = await db.membership.findFirstOrThrow({
    where: { userId: mentor, role: 'STUDENT', endedAt: null },
  });
  const correct = async (entryYear: number) =>
    correctMembership(h.deps, admin, {
      membershipId: membership.id,
      changes: { entryYear },
      reason: 'Giriş yılı doğrulanan belgeye göre düzeltildi.',
    });
  await correct(2029); // 3. sınıf → 1. sınıf
  const settings = await getMyMentorSettings(h.deps, mentor);
  expect(settings).toMatchObject({
    eligible: false,
    openAppointments: 2,
    settings: { isActive: true },
  });
  expect(settings.rules).toHaveLength(1);
  const actor = await loadActor(db, viewer, NOW);
  if (!actor) throw new Error('Fixture aktörü yok');
  const list = await searchMentors({ db, now: () => NOW }, actor, {
    page: 1,
    pageSize: 50,
    onlyAvailable: false,
  });
  expect(list.items.map((row) => row.userId)).not.toContain(mentor);
  await expectCode(listSlots(h.deps, viewer, { mentorId: mentor }), 'RESOURCE_NOT_FOUND');
  await expectCode(ask(h, viewer, mentor, WED_11), 'RESOURCE_NOT_FOUND');
  expect((await dbRow(confirmed.id)).status).toBe('CONFIRMED');
  expect((await dbRow(requested.id)).status).toBe('REQUESTED');
  await correct(2027);
  expect((await listSlots(h.deps, viewer, { mentorId: mentor })).slots.length).toBeGreaterThan(0);
  expect((await ask(h, viewer, mentor, WED_11)).status).toBe('REQUESTED');
});
it('bırak/dön doğrulanmamış ve askıda üyeye yetki vermez (kart 586)', async () => {
  const h = harness();
  const pending = await createUser(db);
  await addMembership(db, {
    userId: pending,
    departmentId: inst.deptA1,
    role: 'STUDENT',
    entryYear: 2027,
    status: 'PENDING',
  });
  await expectCode(setMentorActive(h.deps, pending, { isActive: false }), 'AUTH_NOT_VERIFIED');
  const banned = await person('STUDENT', inst.deptA1, undefined, 2027);
  await db.user.update({ where: { id: banned }, data: { banned: true } });
  await expectCode(setMentorActive(h.deps, banned, { isActive: true }), 'AUTH_ACCOUNT_SUSPENDED');
  expect(await db.mentorProfile.count({ where: { userId: { in: [pending, banned] } } })).toBe(0);
});

// =============================================================================================
describe('süresi dolan ama süpürülmemiş talep (kart 642)', () => {
  const at = (iso: string) => new Date(iso);
  /** `expiresAt` tam "şimdi": süpürme koşmadı, satır hâlâ REQUESTED. */
  const lapse = (id: string) => db.appointment.update({ where: { id }, data: { expiresAt: NOW } });
  const listed = async (h: Harness, viewer: string, mentorId: string) =>
    (await listSlots(h.deps, viewer, { mentorId })).slots.map((slot) => slot.startsAt);
  const expiredNotices = (id: string) =>
    db.notificationIntent.count({ where: { key: { startsWith: `appointment:expired:${id}:` } } });

  it('öğrencinin kendi talebi: açılan saat gönderilebilir, eski talep süpürmedeki gibi kapanır', async () => {
    const h = harness();
    const [mert, elif, student] = [await mentorWith(), await mentorWith(), await person()];
    const old = await ask(h, student, mert, WED_10);
    await lapse(old.id);

    expect(await listed(h, student, elif)).toContainEqual(WED_10);
    expect((await ask(h, student, elif, WED_10)).status).toBe('REQUESTED');
    expect((await dbRow(old.id)).status).toBe('EXPIRED');
    expect(await expiredNotices(old.id)).toBe(2);
    expect(h.notifier.notices.filter((n) => n.event === 'expired')).toHaveLength(2);
  });

  it('mentorun başkasından aldığı talep: saat listede açılır ve gönderilebilir', async () => {
    const h = harness();
    const [mert, first, second] = [await mentorWith(), await person(), await person()];
    const old = await ask(h, first, mert, WED_10);
    expect(await listed(h, second, mert)).not.toContainEqual(WED_10);
    await lapse(old.id);

    expect(await listed(h, second, mert)).toContainEqual(WED_10);
    expect((await ask(h, second, mert, WED_10)).status).toBe('REQUESTED');
    expect((await dbRow(old.id)).status).toBe('EXPIRED');
  });

  it('aynı mentora yeni talep, süresi dolan açık talebe takılmaz', async () => {
    const h = harness();
    const [mert, student] = [await mentorWith(), await person()];
    const old = await ask(h, student, mert, WED_10);
    await lapse(old.id);

    expect((await ask(h, student, mert, at('2030-06-26T07:00:00Z'))).status).toBe('REQUESTED');
    expect((await dbRow(old.id)).status).toBe('EXPIRED');
  });

  it('süresi dolmamış talep kapatılmaz; yeni talep reddedilirse eskisi de değişmez', async () => {
    const h = harness();
    const [mert, elif, student] = [await mentorWith(), await mentorWith(), await person()];
    const old = await ask(h, student, mert, WED_10);
    await expectCode(ask(h, student, elif, WED_10), 'APPOINTMENT_MENTEE_OVERLAP');
    expect((await dbRow(old.id)).status).toBe('REQUESTED');
    expect(await expiredNotices(old.id)).toBe(0);
  });
});

describe('aynı kişi iki rolde (kart 649)', () => {
  /** 3. sınıf öğrenci mentor: aynı saatlerde hem randevu verir hem alabilir. */
  async function studentMentor() {
    const userId = await person('STUDENT', inst.deptA1, undefined, 2027);
    const h = harness();
    await saveMentorSettings(h.deps, userId, {
      monthlyCapacity: 4,
      sessionMinutes: 30,
      meetingModes: ['ONLINE'],
      inPersonNote: null,
      isActive: true,
    });
    await saveAvailability(h.deps, userId, {
      rules: [{ weekday: 3, startMinute: 600, endMinute: 720, mode: null }],
    });
    return userId;
  }
  const first = async (h: Harness, viewer: string, mentorId: string) =>
    (await listSlots(h.deps, viewer, { mentorId })).slots[0]!.startsAt;
  const confirm = (h: Harness, mentorId: string, appointmentId: string) =>
    respondAppointment(h.deps, mentorId, { appointmentId, decision: 'CONFIRM' });

  /** Kuraldan önce kalmış iki bekleyen kayıt: Elif 10.00'da hem Mert'ten istemiş hem Deniz'den istek almış. */
  async function legacyPair() {
    const [elif, mert, deniz] = [await studentMentor(), await mentorWith(), await person()];
    const row = (mentorId: string, menteeId: string) =>
      db.appointment.create({
        data: {
          mentorId,
          menteeId,
          startsAt: WED_10,
          endsAt: WED_1030,
          mode: 'ONLINE',
          expiresAt: new Date(NOW.getTime() + DAY),
        },
      });
    return { elif, mert, deniz, asked: await row(mert, elif), received: await row(elif, deniz) };
  }

  /**
   * İki işlemi de yazma anında bekletir (tablo yalnız yazmaya kapalıdır): kişi kilidi almayan kod ikisine de "boş" der
   * ve iki kayıt yazar; kilit alan kodda ikinci işlem birincinin bitmesini bekler. Sonuç zamanlamaya bağlı değildir.
   */
  async function atOnce(run: () => Promise<unknown>[]) {
    let open!: () => void;
    let locked!: () => void;
    const gate = new Promise<void>((resolve) => (open = resolve));
    const ready = new Promise<void>((resolve) => (locked = resolve));
    const holder = db.$transaction(
      async (tx) => {
        await tx.$executeRaw`LOCK TABLE "Appointment" IN SHARE ROW EXCLUSIVE MODE`;
        locked();
        await gate;
      },
      { timeout: 20_000 },
    );
    await ready;
    const results = Promise.allSettled(run());
    let waiting = 0;
    for (let attempt = 0; attempt < 200 && waiting < 2; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 25));
      const [row] = await db.$queryRaw<{ waiting: bigint }[]>`
        SELECT count(*) AS waiting FROM pg_stat_activity
        WHERE datname = current_database() AND pid <> pg_backend_pid() AND wait_event_type = 'Lock'`;
      waiting = Number(row!.waiting);
    }
    open();
    await holder;
    expect(waiting, 'iki işlem de kilitte beklemeliydi').toBeGreaterThanOrEqual(2);
    return results;
  }

  it.each(['REQUESTED', 'CONFIRMED'] as const)(
    'öğrenci mentorun aldığı randevu (%s) o saatteki mentorluğunu kapatır; istek reddedilir, iptalde geri gelir',
    async (status) => {
      const h = harness();
      const [elif, mert, deniz] = [await studentMentor(), await mentorWith(), await person()];
      const booked = await ask(h, elif, mert, WED_10);
      if (status === 'CONFIRMED') await confirm(h, mert, booked.id);

      expect(await first(h, deniz, elif)).toEqual(WED_1030);
      await expectCode(ask(h, deniz, elif, WED_10), 'APPOINTMENT_SLOT_TAKEN');
      // Bitişik saat çakışma değildir.
      expect((await ask(h, await person(), elif, WED_1030)).status).toBe('REQUESTED');

      await cancelAppointment(h.deps, elif, { appointmentId: booked.id });
      expect(await first(h, deniz, elif)).toEqual(WED_10);
      expect((await ask(h, deniz, elif, WED_10)).status).toBe('REQUESTED');
    },
  );

  it.each(['REQUESTED', 'CONFIRMED'] as const)(
    'mentorluk randevusu (%s) olan saatte kişi kendisi randevu alamaz; iptalde geri gelir',
    async (status) => {
      const h = harness();
      const [elif, mert, deniz] = [await studentMentor(), await mentorWith(), await person()];
      const booked = await ask(h, deniz, elif, WED_10);
      if (status === 'CONFIRMED') await confirm(h, elif, booked.id);

      expect(await first(h, elif, mert)).toEqual(WED_1030);
      expect(await first(h, await person(), mert)).toEqual(WED_10);
      await expectCode(ask(h, elif, mert, WED_10), 'APPOINTMENT_MENTEE_OVERLAP');

      await cancelAppointment(h.deps, deniz, { appointmentId: booked.id });
      expect(await first(h, elif, mert)).toEqual(WED_10);
      expect((await ask(h, elif, mert, WED_10)).status).toBe('REQUESTED');
    },
  );

  it('başlangıçlar farklı olsa da kısmi çakışma sayılır (iki yön)', async () => {
    const h = harness();
    const late = () => mentorWith({ rules: [{ weekday: 3, startMinute: 620, endMinute: 720 }] });
    const WED_1020 = new Date('2030-06-19T07:20:00Z');

    const [elif, deniz] = [await studentMentor(), await person()];
    await ask(h, elif, await late(), WED_1020);
    expect(await first(h, deniz, elif)).toEqual(WED_11);
    await expectCode(ask(h, deniz, elif, WED_10), 'APPOINTMENT_SLOT_TAKEN');

    const other = await studentMentor();
    await ask(h, await person(), other, WED_10);
    await expectCode(ask(h, other, await late(), WED_1020), 'APPOINTMENT_MENTEE_OVERLAP');
  });

  it('süresi dolan talep öbür rolde saati kapatmaz (süpürme henüz koşmamış olsa da)', async () => {
    const h = harness();
    const expire = (id: string) =>
      db.appointment.update({ where: { id }, data: { expiresAt: NOW } });

    const [elif, deniz] = [await studentMentor(), await person()];
    await expire((await ask(h, elif, await mentorWith(), WED_10)).id);
    expect(await first(h, deniz, elif)).toEqual(WED_10);
    expect((await ask(h, deniz, elif, WED_10)).status).toBe('REQUESTED');

    const other = await studentMentor();
    const mert = await mentorWith();
    await expire((await ask(h, await person(), other, WED_10)).id);
    expect(await first(h, other, mert)).toEqual(WED_10);
    expect((await ask(h, other, mert, WED_10)).status).toBe('REQUESTED');
  });

  it('onayda yalnız onaylı kayıt engeller: iki eski talepten ilk onaylanan kazanır, ret serbesttir', async () => {
    const h = harness();
    const a = await legacyPair();
    expect((await confirm(h, a.elif, a.received.id)).status).toBe('CONFIRMED');
    await expectCode(confirm(h, a.mert, a.asked.id), 'APPOINTMENT_MENTEE_BUSY');

    const b = await legacyPair();
    expect((await confirm(h, b.mert, b.asked.id)).status).toBe('CONFIRMED');
    await expectCode(confirm(h, b.elif, b.received.id), 'APPOINTMENT_MENTOR_OVERLAP');
    await expect(
      respondAppointment(h.deps, b.elif, { appointmentId: b.received.id, decision: 'DECLINE' }),
    ).resolves.toMatchObject({ status: 'DECLINED' });
  });

  it('iki rolde aynı anda gelen iki istekten biri düşer', async () => {
    const h = harness();
    const [elif, mert, deniz] = [await studentMentor(), await mentorWith(), await person()];
    const results = await atOnce(() => [ask(h, elif, mert, WED_10), ask(h, deniz, elif, WED_10)]);
    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(
      await db.appointment.count({ where: { OR: [{ mentorId: elif }, { menteeId: elif }] } }),
    ).toBe(1);
  });

  it('iki rolde aynı anda gelen iki onaydan biri düşer', async () => {
    const h = harness();
    const pair = await legacyPair();
    const results = await atOnce(() => [
      confirm(h, pair.elif, pair.received.id),
      confirm(h, pair.mert, pair.asked.id),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    const statuses = [await dbRow(pair.asked.id), await dbRow(pair.received.id)].map(
      (row) => row.status,
    );
    expect(statuses.sort()).toEqual(['CONFIRMED', 'REQUESTED']);
  });
});

it('engel randevu slotunu ve kaydı kapatır, engel kalkınca aynı saat alınabilir', async () => {
  const menteeId = await person('STUDENT');
  const mentorId = await mentorWith();
  const h = harness();
  const block = { blockerId: mentorId, blockedId: menteeId };
  await db.messageBlock.create({ data: block });
  await expect(listSlots(h.deps, menteeId, { mentorId })).rejects.toMatchObject({
    code: 'RESOURCE_NOT_FOUND',
  });
  await expect(ask(h, menteeId, mentorId)).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
  expect(await db.appointment.count({ where: { menteeId, mentorId } })).toBe(0);
  expect(await db.inAppNotification.count({ where: { userId: mentorId } })).toBe(0);
  expect(await db.notificationIntent.count({ where: { userId: mentorId } })).toBe(0);
  const viewer = (await loadActor(db, menteeId, NOW))!;
  const directory = await searchMentors(h.deps, viewer, {
    onlyAvailable: false,
    page: 1,
    pageSize: 12,
  });
  const card = directory.items.find((item) => item.userId === mentorId);
  expect(card).toMatchObject({
    nextSlotAt: null,
    acceptsContactRequests: false,
    acceptsMessages: false,
  });
  await db.messageBlock.delete({ where: { blockerId_blockedId: block } });
  await expect(ask(h, menteeId, mentorId)).resolves.toMatchObject({ status: 'REQUESTED' });
});
