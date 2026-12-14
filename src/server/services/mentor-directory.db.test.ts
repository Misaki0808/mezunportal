import { randomUUID } from 'node:crypto';

import { PrismaPg } from '@prisma/adapter-pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  MENTOR_PAGE_SIZE_DEFAULT,
  SIMILAR_MENTORS_MAX,
  SUGGESTED_MENTORS_MAX,
  mentorPageSchema,
  searchMentorsSchema,
  type SearchMentorsInput,
} from '@/contracts/mentor-directory';
import { PrismaClient } from '@/generated/prisma/client';
import { isCodedError } from '@/lib/errors';
import { createTestPrisma } from '@/test/db';
import { addMembership, createInstitution, createUser, type Institution } from '@/test/fixtures';
import { letterMarker } from '@/test/markers';

import { CONTACT_FIELDS, type ContactField } from '@/contracts/privacy';
import { pairKeyOf } from '../rules/messaging';
import { loadActor } from '../permissions/actor';
import { settleEvents } from './event';
import { getMessageTarget } from './messaging';
import {
  getMentorEntryPoints,
  getSimilarMentors,
  getSuggestedMentors,
  searchMentors,
  type MentorDirectoryDeps,
} from './mentor-directory';
import { listSlots } from './appointment';
import { requestableFieldsOf } from './contactRequest';
import { createRecordingNotifier } from './appointment-notifier';

const db = createTestPrisma();
afterAll(() => db.$disconnect());

let inst: Institution;
let other: Institution;
beforeAll(async () => {
  inst = await createInstitution(db);
  other = await createInstitution(db);
});

const NOW = new Date('2030-06-15T12:00:00Z');
const tag = () => letterMarker('zm');
const DAY = 86_400_000;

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
const actorOf = async (userId: string) => {
  const actor = await loadActor(db, userId, NOW);
  if (!actor) throw new Error('aktör yok');
  return actor;
};
const deps = (extra: Partial<MentorDirectoryDeps> = {}): MentorDirectoryDeps => ({
  db,
  now: () => NOW,
  ...extra,
});
const search = async (
  viewer: string,
  filter: SearchMentorsInput = {},
  extra: Partial<MentorDirectoryDeps> = {},
) =>
  searchMentors(
    deps(extra),
    await actorOf(viewer),
    searchMentorsSchema.parse({ pageSize: 50, ...filter }),
  );
const ids = (page: { items: { userId: string }[] }) => page.items.map((item) => item.userId);

async function member(
  departmentId = inst.deptA1,
  role: 'STUDENT' | 'ALUMNI' | 'ACADEMIC' = 'STUDENT',
  options: { name?: string; status?: 'PENDING' | 'VERIFIED' } = {},
) {
  const userId = await createUser(db, { name: options.name ?? `Kişi ${tag()}` });
  await addMembership(db, {
    userId,
    departmentId,
    role,
    status: options.status ?? 'VERIFIED',
    ...(role === 'ALUMNI'
      ? { graduationYear: 2021 }
      : role === 'STUDENT'
        ? { entryYear: 2022 }
        : {}),
  });
  return userId;
}

type MentorOptions = {
  departmentId?: string;
  role?: 'STUDENT' | 'ALUMNI' | 'ACADEMIC';
  isActive?: boolean;
  monthlyCapacity?: number;
  pausedUntil?: Date | null;
  meetingModes?: ('ONLINE' | 'IN_PERSON')[];
  cvReviewEnabled?: boolean;
  cvReviewMonthlyLimit?: number;
  name?: string;
  headline?: string;
  /** Öğrenci mentor varsayılanı: bir müsaitlik kuralı vardır (kart 572); `false` ile kuralsız. */
  availability?: boolean;
};
async function mentor(options: MentorOptions = {}) {
  const userId = await member(options.departmentId ?? inst.deptA1, options.role ?? 'ALUMNI', {
    ...(options.name ? { name: options.name } : {}),
  });
  await db.mentorProfile.create({
    data: {
      userId,
      isActive: options.isActive ?? true,
      monthlyCapacity: options.monthlyCapacity ?? 4,
      sessionMinutes: 30,
      meetingModes: options.meetingModes ?? ['ONLINE'],
      pausedUntil: options.pausedUntil ?? null,
      cvReviewEnabled: options.cvReviewEnabled ?? false,
      cvReviewMonthlyLimit: options.cvReviewMonthlyLimit ?? 0,
    },
  });
  if ((options.role ?? 'ALUMNI') === 'STUDENT' && options.availability !== false)
    await db.availabilityRule.create({
      data: { mentorId: userId, weekday: 3, startMinute: 600, endMinute: 720, mode: null },
    });
  if (options.headline)
    await db.profile.upsert({
      where: { userId },
      create: { userId, headline: options.headline },
      update: { headline: options.headline },
    });
  return userId;
}
/** Salı 10:00–12:00 kuralı: randevu girişinin açık olması için formda seçilebilir saat gerekir. */
const openHours = (mentorId: string) =>
  db.availabilityRule.create({
    data: { mentorId, weekday: 2, startMinute: 600, endMinute: 720, mode: null },
  });
const position = (
  userId: string,
  data: {
    companyRaw?: string;
    titleRaw?: string;
    isCurrent?: boolean;
    sectorId?: string | null;
    companyId?: string | null;
    startYear?: number;
    endYear?: number;
  } = {},
) =>
  db.position.create({
    data: {
      userId,
      companyRaw: data.companyRaw ?? `Şirket ${tag()}`,
      titleRaw: data.titleRaw ?? `Unvan ${tag()}`,
      isCurrent: data.isCurrent ?? true,
      sectorId: data.sectorId ?? null,
      companyId: data.companyId ?? null,
      startYear: data.startYear ?? null,
      endYear: data.endYear ?? null,
      source: 'MANUAL',
    },
  });
async function attachTags(
  userId: string,
  tags: { kind: 'INTEREST' | 'GOAL' | 'SKILL'; slug: string; label?: string }[],
) {
  const profile = await db.profile.upsert({ where: { userId }, create: { userId }, update: {} });
  for (const entry of tags) {
    const row = await db.tag.upsert({
      where: { kind_slug: { kind: entry.kind, slug: entry.slug } },
      create: {
        kind: entry.kind,
        slug: entry.slug,
        ...(entry.kind === 'SKILL' ? { label: entry.label ?? entry.slug, curated: true } : {}),
      },
      update: {},
    });
    await db.profileTag.create({ data: { profileId: profile.id, tagId: row.id } });
  }
}
const sector = (name = `Sektör ${tag()}`) =>
  db.sector.create({ data: { name, normalizedName: `${name.toLowerCase()}-${tag()}` } });
const experience = async (
  authorId: string,
  data: {
    type?: 'INTERNSHIP' | 'ERASMUS';
    isAnonymous?: boolean;
    status?: 'PUBLISHED' | 'PENDING' | 'DRAFT';
  } = {},
) => {
  const status = data.status ?? 'PUBLISHED';
  const type = data.type ?? 'INTERNSHIP';
  return db.experience.create({
    data: {
      authorId,
      departmentIdAtWrite: inst.deptA1,
      type,
      status,
      isAnonymous: data.isAnonymous ?? false,
      organizationName: `Kurum ${tag()}`,
      ...(status !== 'DRAFT'
        ? {
            termYear: 2026,
            termSeason: 'SUMMER' as const,
            durationWeeks: 8,
            pay: type === 'INTERNSHIP' ? ('PAID' as const) : null,
            applicationChannel: 'COMPANY_SITE' as const,
            country: type === 'ERASMUS' ? 'Almanya' : null,
            whatLearned: 'Çok şey',
            advice: 'Başvur',
          }
        : {}),
      ...(status === 'PUBLISHED'
        ? { publishedAt: NOW, moderatedAt: NOW, moderatedById: await moderatorId() }
        : {}),
    },
  });
};
let cachedModerator: string | null = null;
async function moderatorId() {
  cachedModerator ??= await createUser(db);
  return cachedModerator;
}

// =============================================================================================
describe('görünürlük', () => {
  it('genel arama adı, şirketi veya unvanı eşleştirir; kapsamı ve diğer filtreleri genişletmez, LIKE karakterleri düz metindir', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const needle = tag();
    const byName = await mentor({ departmentId: scope.deptA1, name: `${needle} İsim` });
    const byCompany = await mentor({ departmentId: scope.deptA1 });
    const byTitle = await mentor({ departmentId: scope.deptA1, role: 'ACADEMIC' });
    const foreign = await mentor({ departmentId: other.deptA1, name: `${needle} Yabancı` });
    const banned = await mentor({ departmentId: scope.deptA1, name: `${needle} Askılı` });
    const literal = await mentor({ departmentId: scope.deptA1, name: `${needle} %_\\ özel` });
    await db.user.update({ where: { id: banned }, data: { banned: true } });
    await position(byCompany, { companyRaw: `${needle} Şirket` });
    await position(byTitle, { titleRaw: `${needle} Unvan` });
    expect(ids(await search(viewer, { q: needle }))).toEqual(
      expect.arrayContaining([byName, byCompany, byTitle]),
    );
    expect(ids(await search(viewer, { q: needle }))).not.toEqual(expect.arrayContaining([foreign]));
    expect(ids(await search(viewer, { q: needle }))).not.toContain(banned);
    expect(ids(await search(viewer, { q: needle, mentorTypes: ['ACADEMIC'] }))).toEqual([byTitle]);
    expect(ids(await search(viewer, { q: '%_' }))).toEqual([literal]);
    expect(ids(await search(viewer, { q: '_\\' }))).toEqual([literal]);
  });
  it('genel arama görünmeyen mentoru ele vermez: pasif profil, doğrulanmamış ya da biten üyelik, silinmiş/askıdaki hesap, başka üniversite, arayanın kendisi; toplam ve sayfalar yalnız görünürü sayar', async () => {
    const scope = await createInstitution(db);
    const needle = tag();
    // Arayanın kendisi de eşleşen, görünür türde bir mentordur: yalnız "kendisi hariç" koşulu onu eler.
    const viewer = await mentor({ departmentId: scope.deptA1, name: `${needle} Arayan` });
    const visible = [
      await mentor({ departmentId: scope.deptA1, name: `${needle} Bir` }),
      await mentor({ departmentId: scope.deptA1, name: `${needle} İki` }),
      await mentor({ departmentId: scope.deptA1, name: `${needle} Üç` }),
      await mentor({ departmentId: scope.deptA1, name: `${needle} Dört` }),
      // Süresi dolmuş askı dizinden düşürmez (`notSuspended` ile aynı kural).
      await mentor({ departmentId: scope.deptA1, name: `${needle} Askısı bitti` }),
    ];
    await db.user.update({
      where: { id: visible[4]! },
      data: { banned: true, banExpires: new Date(NOW.getTime() - DAY) },
    });
    // Her gizli mentor hem adıyla hem şirketiyle eşleşir: ele verirse q üzerinden görünür.
    const hidden = {
      inactive: await mentor({
        departmentId: scope.deptA1,
        name: `${needle} Pasif`,
        isActive: false,
      }),
      pending: await mentor({ departmentId: scope.deptA1, name: `${needle} Onaysız` }),
      ended: await mentor({ departmentId: scope.deptA1, name: `${needle} Bitti` }),
      deleted: await mentor({ departmentId: scope.deptA1, name: `${needle} Silinmiş` }),
      bannedForever: await mentor({ departmentId: scope.deptA1, name: `${needle} Süresiz` }),
      bannedUntil: await mentor({ departmentId: scope.deptA1, name: `${needle} Süreli` }),
      foreign: await mentor({ departmentId: other.deptA1, name: `${needle} Yabancı` }),
    };
    await db.membership.updateMany({
      where: { userId: hidden.pending },
      data: { verificationStatus: 'PENDING', verifiedAt: null },
    });
    await db.membership.updateMany({
      where: { userId: hidden.ended },
      data: { endedAt: new Date(NOW.getTime() - DAY) },
    });
    await db.user.update({ where: { id: hidden.deleted }, data: { deletedAt: NOW } });
    await db.user.update({ where: { id: hidden.bannedForever }, data: { banned: true } });
    await db.user.update({
      where: { id: hidden.bannedUntil },
      data: { banned: true, banExpires: new Date(NOW.getTime() + DAY) },
    });
    for (const id of Object.values(hidden)) await position(id, { companyRaw: `${needle} Şirket` });
    await position(viewer, { companyRaw: `${needle} Şirket` });

    const all = await search(viewer, { q: needle });
    expect([...ids(all)].sort()).toEqual([...visible].sort());
    expect(all.total).toBe(visible.length);
    expect(ids(all)).not.toContain(viewer);
    // Şirket adıyla aramada da yalnız görünür mentorlar çıkar (gizli olanların şirketi eşleşse bile).
    const byCompany = await search(viewer, { q: `${needle} Şirket` });
    expect(byCompany.items).toEqual([]);
    expect(byCompany.total).toBe(0);
    // Sayfalama: toplam sabit, sayfalar çakışmaz, birleşimi görünür kümedir.
    const first = await search(viewer, { q: needle, pageSize: 2, page: 1 });
    const second = await search(viewer, { q: needle, pageSize: 2, page: 2 });
    const third = await search(viewer, { q: needle, pageSize: 2, page: 3 });
    expect([first.total, second.total, third.total]).toEqual([5, 5, 5]);
    expect([first.items.length, second.items.length, third.items.length]).toEqual([2, 2, 1]);
    expect([first.hasMore, second.hasMore, third.hasMore]).toEqual([true, true, false]);
    expect([...ids(first), ...ids(second), ...ids(third)].sort()).toEqual([...visible].sort());
  });
  it('genel arama sözlüğe bağlı şirket/unvan adını eşleştirir; büyük-küçük harf fark etmez; LIKE karakterleri sözlük adında da düz metindir', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const needle = tag();
    const company = await db.company.create({
      data: { name: `${needle} Holding`, normalizedName: `${needle}-holding` },
    });
    const title = await db.title.create({
      data: { name: `${needle} Uzmanı`, normalizedName: `${needle}-uzmani` },
    });
    const wildCompany = await db.company.create({
      data: { name: `${needle} 100% _x\\`, normalizedName: `${needle}-vahsi-sirket` },
    });
    const wildTitle = await db.title.create({
      data: { name: `${needle} 77% _t\\`, normalizedName: `${needle}-vahsi-unvan` },
    });
    const byName = await mentor({ departmentId: scope.deptA1, name: `${needle} Kişi` });
    const byCompany = await mentor({ departmentId: scope.deptA1 });
    const byTitle = await mentor({ departmentId: scope.deptA1 });
    const byWildCompany = await mentor({ departmentId: scope.deptA1 });
    const byWildTitle = await mentor({ departmentId: scope.deptA1 });
    // Ham ad/unvan aranan metni içermez: eşleşme yalnız sözlükteki ada bağlıdır.
    const raw = (userId: string, link: { companyId?: string; titleId?: string }) =>
      db.position.create({
        data: {
          userId,
          companyRaw: `Ham Şirket ${tag()}`,
          titleRaw: `Ham Unvan ${tag()}`,
          isCurrent: true,
          source: 'MANUAL',
          ...link,
        },
      });
    await raw(byCompany, { companyId: company.id });
    await raw(byTitle, { titleId: title.id });
    await raw(byWildCompany, { companyId: wildCompany.id });
    await raw(byWildTitle, { titleId: wildTitle.id });
    const everyone = [byName, byCompany, byTitle, byWildCompany, byWildTitle].sort();
    expect([...ids(await search(viewer, { q: needle }))].sort()).toEqual(everyone);
    // Büyük harfle de aynı küme (ILIKE); yalnız ASCII işaretçi, Türkçe i/ı farkı bu testin konusu değil.
    expect([...ids(await search(viewer, { q: needle.toUpperCase() }))].sort()).toEqual(everyone);
    expect(ids(await search(viewer, { q: `${needle} Holding` }))).toEqual([byCompany]);
    expect(ids(await search(viewer, { q: `${needle} Uzmanı` }))).toEqual([byTitle]);
    // Sözlük adındaki % _ \ düz metindir: kaçışsız olsaydı joker olup başkalarını da getirirdi.
    expect(ids(await search(viewer, { q: '100% _x\\' }))).toEqual([byWildCompany]);
    expect(ids(await search(viewer, { q: '77% _t\\' }))).toEqual([byWildTitle]);
    expect(ids(await search(viewer, { q: '_00%' }))).toEqual([]);
    expect(ids(await search(viewer, { q: '_7%' }))).toEqual([]);
  });
  it('yalnız görünür mentor listelenir: etkin profil, geçerli hesap, doğrulanmış etkin üyelik, aynı üniversite; kendisi hariç', async () => {
    const viewer = await member();
    const visible = await mentor();
    const inactive = await mentor({ isActive: false });
    const suspended = await mentor();
    await db.user.update({ where: { id: suspended }, data: { banned: true } });
    const timedBan = await mentor();
    await db.user.update({
      where: { id: timedBan },
      data: { banned: true, banExpires: new Date(NOW.getTime() + DAY) },
    });
    const expiredBan = await mentor();
    await db.user.update({
      where: { id: expiredBan },
      data: { banned: true, banExpires: new Date(NOW.getTime() - DAY) },
    });
    const deleted = await mentor();
    await db.user.update({ where: { id: deleted }, data: { deletedAt: NOW } });
    const unverified = await member(inst.deptA1, 'ALUMNI', { status: 'PENDING' });
    await db.mentorProfile.create({
      data: {
        userId: unverified,
        isActive: true,
        monthlyCapacity: 3,
        sessionMinutes: 20,
        meetingModes: ['ONLINE'],
      },
    });
    const closed = await mentor();
    await db.membership.updateMany({
      where: { userId: closed },
      data: { endedAt: new Date(NOW.getTime() - DAY) },
    });
    const foreign = await mentor({ departmentId: other.deptA1 });
    const noMembership = await createUser(db);
    await db.mentorProfile.create({
      data: {
        userId: noMembership,
        isActive: true,
        monthlyCapacity: 3,
        sessionMinutes: 20,
        meetingModes: ['ONLINE'],
      },
    });
    const selfMentor = await mentor();

    const everyone = await search(viewer);
    // Toplam, görünür mentor sayısıdır (doğrulanmamış üyelik kartı düşse bile toplamı şişirmemeli).
    expect(everyone.total).toBe(everyone.items.length);
    const list = ids(everyone);
    expect(list).toEqual(expect.arrayContaining([visible, expiredBan]));
    for (const hidden of [
      inactive,
      suspended,
      timedBan,
      deleted,
      unverified,
      closed,
      foreign,
      noMembership,
    ]) {
      expect(list, `görünmemeli: ${hidden}`).not.toContain(hidden);
    }
    // Mentor kendi dizininde kendini görmez.
    expect(ids(await search(selfMentor))).not.toContain(selfMentor);
    // Aynı üniversitedeki başka fakülte/bölüm mentoru görünür; başka üniversitedeki izleyici bizimkini görmez.
    const sibling = await mentor({ departmentId: inst.deptB1 });
    expect(ids(await search(viewer))).toContain(sibling);
    const foreignViewer = await member(other.deptA1);
    const foreignList = ids(await search(foreignViewer));
    expect(foreignList).toContain(foreign);
    expect(foreignList).not.toContain(visible);
  });

  it('doğrulanmamış, askıdaki ya da üyeliksiz izleyici dizini kullanamaz', async () => {
    const unverified = await member(inst.deptA1, 'STUDENT', { status: 'PENDING' });
    await expectCode(search(unverified), 'AUTH_NOT_VERIFIED');
    const orphan = await createUser(db);
    await expectCode(search(orphan), 'AUTH_NOT_VERIFIED');
    const suspended = await member();
    await db.user.update({ where: { id: suspended }, data: { banned: true } });
    await expectCode(
      searchMentors(
        deps(),
        {
          userId: suspended,
          facts: { accountStatus: 'SUSPENDED', memberships: [], grants: [], mentor: null },
        } as never,
        searchMentorsSchema.parse({}),
      ),
      'AUTH_ACCOUNT_SUSPENDED',
    );
  });

  it('istemci süzgeci görünürlüğü genişletemez (bilinmeyen alan şemada reddedilir)', () => {
    expect(searchMentorsSchema.safeParse({ universityId: 'x' }).success).toBe(false);
    expect(searchMentorsSchema.safeParse({ includeSuspended: true }).success).toBe(false);
  });
});

// =============================================================================================
describe('süzgeçler', () => {
  it('mentor türü', async () => {
    const viewer = await member();
    const alumni = await mentor({ role: 'ALUMNI' });
    const academic = await mentor({ role: 'ACADEMIC' });
    const student = await mentor({ role: 'STUDENT' });
    const only = (page: { userId: string }[]) =>
      [alumni, academic, student].filter((id) => page.some((p) => p.userId === id));
    expect(only((await search(viewer, { mentorTypes: ['ALUMNI'] })).items)).toEqual([alumni]);
    expect(
      only((await search(viewer, { mentorTypes: ['ACADEMIC', 'STUDENT'] })).items).sort(),
    ).toEqual([academic, student].sort());
    const cards = (await search(viewer, {})).items;
    expect(cards.find((c) => c.userId === student)?.mentorType).toBe('STUDENT');
  });

  it('öğrenci mentor müsaitlik kuralı eklemeden listelenmez; mezun/akademisyen kuralsız da listelenir (kart 572)', async () => {
    const viewer = await member();
    const bare = await mentor({ role: 'STUDENT', availability: false });
    const ready = await mentor({ role: 'STUDENT' });
    const alumnus = await mentor({ role: 'ALUMNI' });
    const left = await mentor({ role: 'STUDENT', isActive: false });
    const listed = ids(await search(viewer, {}));
    expect(listed).toEqual(expect.arrayContaining([ready, alumnus]));
    expect(listed).not.toContain(bare);
    // Bırakmış (kapalı) öğrenci mentor kuralı olsa da listelenmez.
    expect(listed).not.toContain(left);
    // Kuralı eklenince aynı mentor görünür olur.
    await db.availabilityRule.create({
      data: { mentorId: bare, weekday: 2, startMinute: 600, endMinute: 660, mode: null },
    });
    expect(ids(await search(viewer, {}))).toContain(bare);
    // Profilden giriş noktası da kuralsız öğrenci mentoru "mentor değil" sayar.
    const bare2 = await mentor({ role: 'STUDENT', availability: false });
    expect(
      (await getMentorEntryPoints(deps(), await actorOf(viewer), { userId: bare2 })).appointment,
    ).toEqual({ available: false, reason: 'NOT_MENTOR' });
  });

  it('görüşme biçimi: istenenlerden herhangi birini sunan', async () => {
    const viewer = await member();
    const online = await mentor({ meetingModes: ['ONLINE'] });
    const inPerson = await mentor({ meetingModes: ['IN_PERSON'] });
    const both = await mentor({ meetingModes: ['ONLINE', 'IN_PERSON'] });
    const inPersonList = ids(await search(viewer, { meetingModes: ['IN_PERSON'] }));
    expect(inPersonList).toEqual(expect.arrayContaining([inPerson, both]));
    expect(inPersonList).not.toContain(online);
    const either = ids(await search(viewer, { meetingModes: ['ONLINE', 'IN_PERSON'] }));
    expect(either).toEqual(expect.arrayContaining([online, inPerson, both]));
  });

  it('havacılık: pozisyonun ya da şirketinin sektörü eşleşir; savunma çıkmaz', async () => {
    const viewer = await member();
    const [fin, health] = [await sector('Havacılık'), await sector('Savunma Sanayi')];
    const bank = await db.company.create({
      data: { name: 'Banka', normalizedName: `banka-${tag()}`, sectorId: fin.id, aliases: [] },
    });
    const viaPosition = await mentor();
    await position(viaPosition, { sectorId: fin.id });
    const viaCompany = await mentor();
    await position(viaCompany, { companyId: bank.id });
    const other1 = await mentor();
    await position(other1, { sectorId: health.id });
    const none = await mentor();
    const list = ids(await search(viewer, { sectorId: fin.id }));
    expect(list.sort()).toEqual([viaPosition, viaCompany].sort());
    expect(list).not.toContain(other1);
    expect(list).not.toContain(none);
    expect(ids(await search(viewer, { sectorId: randomUUID() }))).toEqual([]);
  });

  it('şirket ve unvan: kısmi, büyük/küçük harf duyarsız; sözlük adı ya da ham metin; özel karakterler joker değil', async () => {
    const viewer = await member();
    const t = tag();
    const dictCompany = await db.company.create({
      data: { name: `Sözlük Holding ${t}`, normalizedName: `sozluk holding ${t}`, aliases: [] },
    });
    const dictTitle = await db.title.create({
      data: { name: `Veri Bilimci ${t}`, normalizedName: `veri bilimci ${t}`, aliases: [] },
    });
    const byRaw = await mentor();
    await position(byRaw, { companyRaw: `Acme ${t} Teknoloji`, titleRaw: `Kıdemli Analist ${t}` });
    const byDict = await mentor();
    await position(byDict, {
      companyRaw: 'Farklı Yazım',
      titleRaw: 'Farklı Unvan',
      companyId: dictCompany.id,
    });
    await db.position.updateMany({ where: { userId: byDict }, data: { titleId: dictTitle.id } });
    const percent = await mentor();
    await position(percent, { companyRaw: `100% Şirket ${t}` });
    const unrelated = await mentor();
    await position(unrelated, { companyRaw: 'Hiç Alakasız', titleRaw: 'Başka' });

    expect(ids(await search(viewer, { company: `ACME ${t.toUpperCase()}` }))).toEqual([byRaw]);
    expect(ids(await search(viewer, { company: `sözlük holding ${t}` }))).toEqual([byDict]);
    expect(ids(await search(viewer, { company: `sozluk holding ${t}` }))).toEqual([byDict]);
    expect(ids(await search(viewer, { title: `kıdemli analist ${t}` }))).toEqual([byRaw]);
    expect(ids(await search(viewer, { title: `veri bilimci ${t}` }))).toEqual([byDict]);
    expect(ids(await search(viewer, { company: `100% Şirket ${t}` }))).toEqual([percent]);
    expect(ids(await search(viewer, { company: '%%' }))).toEqual([]);
    expect(ids(await search(viewer, { company: '__' }))).toEqual([]);
  });

  it('deneyim türü yalnız yayınlanmış ADLI deneyimlere bakar; anonim, bekleyen ve taslak mentoru ele vermez', async () => {
    const viewer = await member();
    const named = await mentor();
    await experience(named, { type: 'INTERNSHIP' });
    const anonymous = await mentor();
    await experience(anonymous, { type: 'INTERNSHIP', isAnonymous: true });
    const pending = await mentor();
    await experience(pending, { type: 'INTERNSHIP', status: 'PENDING' });
    const draft = await mentor();
    await experience(draft, { type: 'INTERNSHIP', status: 'DRAFT' });
    const erasmus = await mentor();
    await experience(erasmus, { type: 'ERASMUS' });

    const internship = ids(await search(viewer, { experienceTypes: ['INTERNSHIP'] }));
    expect(internship).toContain(named);
    for (const hidden of [anonymous, pending, draft, erasmus])
      expect(internship).not.toContain(hidden);
    const both = ids(await search(viewer, { experienceTypes: ['INTERNSHIP', 'ERASMUS'] }));
    expect(both).toEqual(expect.arrayContaining([named, erasmus]));
    expect(both).not.toContain(anonymous);
  });

  it('süzgeç kombinasyonları birlikte daraltır (VE)', async () => {
    const viewer = await member();
    const s = await sector();
    const t = tag();
    const match = await mentor({ role: 'ALUMNI', meetingModes: ['IN_PERSON'] });
    await position(match, { sectorId: s.id, companyRaw: `Kombine ${t}`, titleRaw: 'Analist' });
    await experience(match, { type: 'INTERNSHIP' });
    const wrongRole = await mentor({ role: 'ACADEMIC', meetingModes: ['IN_PERSON'] });
    await position(wrongRole, { sectorId: s.id, companyRaw: `Kombine ${t}`, titleRaw: 'Analist' });
    await experience(wrongRole, { type: 'INTERNSHIP' });
    const wrongMode = await mentor({ role: 'ALUMNI', meetingModes: ['ONLINE'] });
    await position(wrongMode, { sectorId: s.id, companyRaw: `Kombine ${t}`, titleRaw: 'Analist' });
    await experience(wrongMode, { type: 'INTERNSHIP' });
    const noExperience = await mentor({ role: 'ALUMNI', meetingModes: ['IN_PERSON'] });
    await position(noExperience, {
      sectorId: s.id,
      companyRaw: `Kombine ${t}`,
      titleRaw: 'Analist',
    });
    // Kart 399: geçmiş şirket/unvan, karttaki güncel pozisyonun sonucuymuş gibi gösterilmez.
    const split = await mentor({ role: 'ALUMNI', meetingModes: ['IN_PERSON'] });
    await position(split, {
      companyRaw: `Kombine ${t}`,
      titleRaw: 'Analist',
      isCurrent: false,
      endYear: 2020,
    });
    await position(split, { sectorId: s.id });
    await experience(split, { type: 'INTERNSHIP' });

    const result = ids(
      await search(viewer, {
        mentorTypes: ['ALUMNI'],
        sectorId: s.id,
        company: `kombine ${t}`,
        title: 'analist',
        experienceTypes: ['INTERNSHIP'],
        meetingModes: ['IN_PERSON'],
      }),
    );
    expect(result).toEqual([match]);
    expect(result).not.toContain(split);
  });
});

// =============================================================================================
describe('müsaitlik', () => {
  it('kapasitesi boş ama açık saati olmayan mentor yalnız-müsait listesinden çıkar', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const open = await mentor({ departmentId: scope.deptA1 });
    const noHours = await mentor({ departmentId: scope.deptA1 });
    await openHours(open);

    const all = await search(viewer);
    expect(ids(all)).toEqual(expect.arrayContaining([open, noHours]));
    expect(all.items.find((card) => card.userId === noHours)).toMatchObject({
      nextSlotAt: null,
      availability: { available: true },
    });
    const filtered = await search(viewer, { onlyAvailable: true });
    expect(ids(filtered)).toEqual([open]);
    expect(filtered.items[0]?.nextSlotAt).toEqual(
      all.items.find((card) => card.userId === open)?.nextSlotAt,
    );
    expect(filtered.items[0]?.nextSlotAt).toBeInstanceOf(Date);
  });

  it('son açık saat onaylanınca mentor filtre dışına çıkar, aylık kapasitesi kalır', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const mentorId = await mentor({ departmentId: scope.deptA1 });
    await db.availabilityRule.create({
      data: { mentorId, weekday: 2, startMinute: 600, endMinute: 630, mode: null },
    });
    // 21 gün içinde üç salı var. Son gerçek saat, ilk iki hafta dolduktan sonra temmuzda.
    const book = (iso: string) => {
      const startsAt = new Date(iso);
      return db.appointment.create({
        data: {
          mentorId,
          menteeId: viewer,
          startsAt,
          endsAt: new Date(startsAt.getTime() + 30 * 60_000),
          status: 'CONFIRMED',
          mode: 'ONLINE',
          decidedAt: NOW,
          expiresAt: new Date(NOW.getTime() + DAY),
        },
      });
    };
    await book('2030-06-18T07:00:00Z');
    await book('2030-06-25T07:00:00Z');
    const before = await search(viewer, { onlyAvailable: true });
    expect(before.items[0]?.nextSlotAt).toEqual(new Date('2030-07-02T07:00:00Z'));

    await book('2030-07-02T07:00:00Z');
    expect(ids(await search(viewer, { onlyAvailable: true }))).toEqual([]);
    const all = await search(viewer);
    expect(all.items[0]).toMatchObject({
      userId: mentorId,
      nextSlotAt: null,
      capacity: { remaining: 2 },
    });
  });
  it('tek açık saati bakanın bekleyen isteğiyle çakışan mentor yalnız-müsait listesinde yoktur', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const other = await member(scope.deptA1);
    const asked = await mentor({ departmentId: scope.deptA1 });
    const single = await mentor({ departmentId: scope.deptA1 });
    await db.availabilityRule.create({
      data: { mentorId: single, weekday: 2, startMinute: 600, endMinute: 630, mode: null },
    });
    const book = (
      mentorId: string,
      menteeId: string,
      iso: string,
      status: 'REQUESTED' | 'CONFIRMED',
    ) =>
      db.appointment.create({
        data: {
          mentorId,
          menteeId,
          status,
          startsAt: new Date(iso),
          endsAt: new Date(new Date(iso).getTime() + 30 * 60_000),
          mode: 'ONLINE',
          expiresAt: new Date(NOW.getTime() + DAY),
          ...(status === 'CONFIRMED' ? { decidedAt: NOW } : {}),
        },
      });
    // Ufuktaki üç salının ikisi dolu; kalan tek saat bakanın başka mentordaki isteğiyle çakışıyor.
    for (const iso of ['2030-06-25T07:00:00Z', '2030-07-02T07:00:00Z'])
      await book(single, await member(scope.deptA1), iso, 'CONFIRMED');
    await book(asked, viewer, '2030-06-18T07:00:00Z', 'REQUESTED');

    const mine = await search(viewer, { onlyAvailable: true });
    expect(mine).toMatchObject({ items: [], total: 0, hasMore: false });
    const theirs = await search(other, { onlyAvailable: true });
    expect(ids(theirs)).toEqual([single]);
    expect(theirs.items[0]?.nextSlotAt).toEqual(new Date('2030-06-18T07:00:00Z'));
  });

  it('biçim ve yalnız-müsait birlikteyken saat seçilen biçimde açık olmalı; karttaki ilk saat de o biçimdendir', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const at = async (
      rules: { weekday: number; startMinute: number; mode: 'ONLINE' | 'IN_PERSON' | null }[],
    ) => {
      const id = await mentor({
        departmentId: scope.deptA1,
        meetingModes: ['ONLINE', 'IN_PERSON'],
      });
      for (const rule of rules)
        await db.availabilityRule.create({
          data: { mentorId: id, ...rule, endMinute: rule.startMinute + 30 },
        });
      return id;
    };
    // Salı 10:00 ve çarşamba 14:00 (İstanbul).
    const onlineOnly = await at([{ weekday: 2, startMinute: 600, mode: 'ONLINE' }]);
    const anyMode = await at([{ weekday: 2, startMinute: 600, mode: null }]);
    const split = await at([
      { weekday: 2, startMinute: 600, mode: 'ONLINE' },
      { weekday: 3, startMinute: 840, mode: 'IN_PERSON' },
    ]);
    const tuesday = new Date('2030-06-18T07:00:00Z');
    const wednesday = new Date('2030-06-19T11:00:00Z');
    const slotsOfPage = async (filter: SearchMentorsInput) => {
      const page = await search(viewer, filter);
      expect(page.total).toBe(page.items.length);
      return Object.fromEntries(page.items.map((card) => [card.userId, card.nextSlotAt]));
    };

    expect(await slotsOfPage({ meetingModes: ['IN_PERSON'], onlyAvailable: true })).toEqual({
      [anyMode]: tuesday,
      [split]: wednesday,
    });
    const everyone = { [onlineOnly]: tuesday, [anyMode]: tuesday, [split]: tuesday };
    expect(await slotsOfPage({ meetingModes: ['ONLINE'], onlyAvailable: true })).toEqual(everyone);
    expect(
      await slotsOfPage({ meetingModes: ['ONLINE', 'IN_PERSON'], onlyAvailable: true }),
    ).toEqual(everyone);
    // Biçim süzgeci tek başına profildeki biçimlere bakar (eski davranış).
    expect(await slotsOfPage({ meetingModes: ['IN_PERSON'] })).toEqual(everyone);
  });

  it('“müsait değilim” modundaki mentor yalnız-müsait listesinde çıkmaz; süresi dolan çıkar; genel listede kalır', async () => {
    const viewer = await member();
    const free = await mentor();
    const paused = await mentor({ pausedUntil: new Date(NOW.getTime() + DAY) });
    const expired = await mentor({ pausedUntil: new Date(NOW.getTime() - DAY) });
    for (const id of [free, paused, expired]) await openHours(id);
    const all = await search(viewer);
    expect(ids(all)).toEqual(expect.arrayContaining([free, paused, expired]));
    const pausedCard = all.items.find((card) => card.userId === paused)!;
    expect(pausedCard.availability).toEqual({
      available: false,
      reason: 'PAUSED',
      pausedUntil: new Date(NOW.getTime() + DAY),
    });
    expect(all.items.find((card) => card.userId === expired)!.availability.available).toBe(true);
    const available = ids(await search(viewer, { onlyAvailable: true }));
    expect(available).toEqual(expect.arrayContaining([free, expired]));
    expect(available).not.toContain(paused);
  });

  it('kapasitesi dolan mentor yalnız-müsait listesinde çıkmaz; doluluk kartta görünür', async () => {
    const viewer = await member();
    const roomy = await mentor({ monthlyCapacity: 4 });
    const full = await mentor({ monthlyCapacity: 2 });
    const zero = await mentor({ monthlyCapacity: 0 });
    for (const id of [roomy, full, zero]) await openHours(id);
    const approvedCounts = async () =>
      new Map([
        [full, 2],
        [roomy, 1],
        [zero, 0],
      ]);
    const page = await search(viewer, { onlyAvailable: true }, { approvedCounts });
    expect(ids(page)).toContain(roomy);
    expect(ids(page)).not.toContain(full);
    expect(ids(page)).not.toContain(zero);
    const all = await search(viewer, {}, { approvedCounts });
    expect(all.items.find((c) => c.userId === full)).toMatchObject({
      availability: { available: false, reason: 'CAPACITY_FULL', pausedUntil: null },
      capacity: { monthly: 2, used: 2, remaining: 0 },
    });
    expect(all.items.find((c) => c.userId === roomy)).toMatchObject({
      availability: { available: true, reason: null },
      capacity: { monthly: 4, used: 1, remaining: 3 },
    });
  });

  it('toplam, sayfalama ve olay kovası kapasite ve açık saat süzgecinden sonra hesaplanır', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const mentors: string[] = [];
    // İki dolu mentor elenince saat denetiminden önce 6 (MANY), sonra 5 (FEW) kalır.
    for (let index = 0; index < 7; index += 1)
      mentors.push(await mentor({ departmentId: scope.deptA1 }));
    for (const id of mentors) await openHours(id);
    const noHours = await mentor({ departmentId: scope.deptA1 });
    const fullOnes = new Set([mentors[0]!, mentors[2]!]);
    const approvedCounts = async (_db: unknown, list: readonly string[]) =>
      new Map(list.map((id) => [id, fullOnes.has(id) ? 4 : 0]));
    expect((await search(viewer, {}, { approvedCounts })).total).toBe(8);
    const first = await search(viewer, { onlyAvailable: true, pageSize: 3 }, { approvedCounts });
    expect(first).toMatchObject({ total: 5, hasMore: true, page: 1 });
    const second = await search(
      viewer,
      { onlyAvailable: true, pageSize: 3, page: 2 },
      { approvedCounts },
    );
    expect(second).toMatchObject({ total: 5, hasMore: false, page: 2 });
    const seen = [...ids(first), ...ids(second)];
    expect(seen).toHaveLength(5);
    expect(new Set(seen)).toEqual(new Set(mentors.filter((id) => !fullOnes.has(id))));
    expect(seen).not.toContain(noHours);
    const third = await search(
      viewer,
      { onlyAvailable: true, pageSize: 3, page: 3 },
      { approvedCounts },
    );
    expect(third).toMatchObject({ items: [], total: 5, hasMore: false, page: 3 });

    await settleEvents();
    const eventProps = await db.event.findMany({
      where: { userId: viewer, type: 'MENTOR_SEARCH' },
      select: { props: true },
    });
    expect(eventProps).toHaveLength(4);
    expect(
      eventProps.filter(({ props }) => (props as { results: string }).results === 'MANY'),
    ).toEqual([{ props: { filters: [], results: 'MANY' } }]);
    expect(
      eventProps.filter(({ props }) => (props as { results: string }).results === 'FEW'),
    ).toEqual(
      Array.from({ length: 3 }, () => ({ props: { filters: ['onlyAvailable'], results: 'FEW' } })),
    );
  });
});

// =============================================================================================
describe('mentor kartı', () => {
  it('başlık, güncel pozisyon, sektör, konular, beceriler ve görüşme bilgisi; e-posta/telefon yok', async () => {
    const viewer = await member();
    const s = await sector('Finans');
    const userId = await mentor({
      headline: 'Veri odaklı analist',
      name: 'Ayşe Mentor',
      role: 'ALUMNI',
    });
    await db.user.update({ where: { id: userId }, data: { phone: '05321234567' } });
    await position(userId, {
      companyRaw: 'Eski Şirket',
      titleRaw: 'Stajyer',
      isCurrent: false,
      endYear: 2020,
      startYear: 2019,
    });
    await position(userId, {
      companyRaw: 'Şimdiki Şirket',
      titleRaw: 'Analist',
      isCurrent: true,
      startYear: 2021,
      sectorId: s.id,
    });
    await attachTags(userId, [
      { kind: 'INTEREST', slug: 'data' },
      { kind: 'INTEREST', slug: 'erp' },
      { kind: 'GOAL', slug: 'career' },
      ...['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((l) => ({
        kind: 'SKILL' as const,
        slug: `beceri-${l.toLowerCase()}-${userId.slice(0, 6)}`,
        label: `Beceri ${l}`,
      })),
    ]);
    const card = (await search(viewer)).items.find((item) => item.userId === userId)!;
    expect(card).toMatchObject({
      displayName: 'Ayşe Mentor',
      headline: 'Veri odaklı analist',
      mentorType: 'ALUMNI',
      departmentName: 'Bölüm A1',
      graduationYear: 2021,
      position: { company: 'Şimdiki Şirket', title: 'Analist' },
      sectorName: 'Finans',
      sessionMinutes: 30,
      meetingModes: ['ONLINE'],
      cvReviewEnabled: false,
    });
    expect(card.topics.sort()).toEqual(['data', 'erp']);
    expect(card.skills).toHaveLength(5);
    expect(card.skills[0]).toBe('Beceri A');
    const text = JSON.stringify(card);
    expect(text).not.toContain('05321234567');
    expect(text).not.toContain('@');
    expect(text).not.toContain('goal'); // hedef etiketi kartta yok
    expect(() =>
      mentorPageSchema.parse({ items: [card], page: 1, pageSize: 1, total: 1, hasMore: false }),
    ).not.toThrow();
  });

  it('birden çok üyelikte tür önceliği akademisyen > mezun > öğrenci; kapanmış/başka üniversite üyeliği kartı etkilemez', async () => {
    const viewer = await member();
    const userId = await mentor({ role: 'ALUMNI' });
    await addMembership(db, { userId, departmentId: inst.deptA2, role: 'ACADEMIC' });
    await addMembership(db, { userId, departmentId: other.deptA1, role: 'ACADEMIC' });
    const card = (await search(viewer)).items.find((item) => item.userId === userId)!;
    expect(card.mentorType).toBe('ACADEMIC');
    expect(card.departmentName).toBe('Bölüm A2');
    expect(ids(await search(viewer, { mentorTypes: ['ALUMNI'] }))).toContain(userId);
  });

  it('pozisyonu ve profili olmayan mentor da geçerli kart verir', async () => {
    const viewer = await member();
    const userId = await mentor();
    const card = (await search(viewer)).items.find((item) => item.userId === userId)!;
    expect(card).toMatchObject({
      headline: null,
      position: null,
      sectorName: null,
      topics: [],
      skills: [],
    });
  });

  it('varsayılan sayfa boyutu ve sayfalama alanları', async () => {
    const viewer = await member();
    await mentor();
    const page = await searchMentors(deps(), await actorOf(viewer), searchMentorsSchema.parse({}));
    expect(page.pageSize).toBe(MENTOR_PAGE_SIZE_DEFAULT);
    expect(page.items.length).toBeLessThanOrEqual(MENTOR_PAGE_SIZE_DEFAULT);
  });
});

// =============================================================================================
describe('getMentorEntryPoints', () => {
  const run = async (viewer: string, userId: string, extra: Partial<MentorDirectoryDeps> = {}) =>
    getMentorEntryPoints(deps(extra), await actorOf(viewer), { userId });

  it('müsait mentor: üç giriş açık (CV incelemesi mentor açtıysa)', async () => {
    const viewer = await member();
    const target = await mentor({ cvReviewEnabled: true, cvReviewMonthlyLimit: 2 });
    await openHours(target);
    expect(await run(viewer, target)).toEqual({
      nextSlotAt: new Date('2030-06-18T07:00:00Z'),
      appointment: { available: true, reason: null },
      cvReview: { available: true, reason: null },
      contact: { available: true, reason: null },
      availability: { available: true, reason: null, pausedUntil: null },
    });
  });

  it('profil müsaitliği dizin kartıyla birebir aynıdır: müsait, ara verdi, ara bitti ve kapasite doldu', async () => {
    const viewer = await member();
    const targets = [
      await mentor(),
      await mentor({ pausedUntil: new Date(NOW.getTime() + DAY) }),
      await mentor({ pausedUntil: new Date(NOW.getTime() - DAY) }),
      await mentor({ monthlyCapacity: 0 }),
    ];
    const company = `Müsaitlik ${tag()}`;
    for (const target of targets) {
      await position(target, { companyRaw: company });
      await openHours(target);
    }
    const directory = await search(viewer, { company });
    for (const target of targets) {
      const card = directory.items.find((item) => item.userId === target);
      expect(card).toBeDefined();
      const entry = await run(viewer, target);
      expect(entry).toHaveProperty('availability');
      expect(entry.availability).toEqual(card!.availability);
      expect(entry.appointment).toEqual({
        available: card!.availability.available,
        reason: card!.availability.reason,
      });
    }
  });

  it('sebepler: duraklatılmış, kapasite dolu, CV incelemesi kapalı ya da limit 0', async () => {
    const viewer = await member();
    const paused = await mentor({ pausedUntil: new Date(NOW.getTime() + DAY) });
    expect(await run(viewer, paused)).toMatchObject({
      appointment: { available: false, reason: 'PAUSED' },
      cvReview: { available: false, reason: 'CV_REVIEW_DISABLED' },
      contact: { available: true },
    });
    const full = await mentor({
      monthlyCapacity: 1,
      cvReviewEnabled: true,
      cvReviewMonthlyLimit: 0,
    });
    const result = await run(viewer, full, { approvedCounts: async () => new Map([[full, 1]]) });
    expect(result.appointment).toEqual({ available: false, reason: 'CAPACITY_FULL' });
    expect(result.cvReview).toEqual({ available: false, reason: 'CV_REVIEW_DISABLED' });
  });

  it('kendi profili: üç bayrak SELF', async () => {
    const selfMentor = await mentor();
    const blocked = { available: false, reason: 'SELF' };
    expect(await run(selfMentor, selfMentor)).toEqual({
      appointment: blocked,
      cvReview: blocked,
      contact: blocked,
    });
  });

  it('mentor olmayan görünür üye: randevu ve CV NOT_MENTOR, iletişim açık', async () => {
    const viewer = await member();
    const plain = await member();
    const inactive = await mentor({ isActive: false });
    for (const target of [plain, inactive]) {
      expect(await run(viewer, target)).toEqual({
        appointment: { available: false, reason: 'NOT_MENTOR' },
        cvReview: { available: false, reason: 'NOT_MENTOR' },
        contact: { available: true, reason: null },
      });
    }
  });

  it('görünmeyen hedef (başka üniversite, askıda, silinmiş, olmayan) hepsi NOT_MENTOR ve ayırt edilemez', async () => {
    const viewer = await member();
    const foreign = await mentor({ departmentId: other.deptA1 });
    const suspended = await mentor();
    await db.user.update({ where: { id: suspended }, data: { banned: true } });
    const deleted = await mentor();
    await db.user.update({ where: { id: deleted }, data: { deletedAt: NOW } });
    const blocked = { available: false, reason: 'NOT_MENTOR' };
    const expected = { appointment: blocked, cvReview: blocked, contact: blocked };
    for (const target of [foreign, suspended, deleted, randomUUID()]) {
      expect(await run(viewer, target), target).toEqual(expected);
    }
  });

  it('geçersiz girdi ve yetkisiz izleyici', async () => {
    const viewer = await member();
    await expectCode(
      getMentorEntryPoints(deps(), await actorOf(viewer), { userId: '' }),
      'VALIDATION_INVALID',
    );
    await expectCode(
      getMentorEntryPoints(deps(), await actorOf(viewer), { userId: 'x', role: 'SYSTEM' }),
      'VALIDATION_INVALID',
    );
    const unverified = await member(inst.deptA1, 'STUDENT', { status: 'PENDING' });
    await expectCode(run(unverified, viewer), 'AUTH_NOT_VERIFIED');
  });
});

// =============================================================================================
describe('getSimilarMentors', () => {
  async function scene() {
    const scope = await createInstitution(db);
    const s = await sector(`Fin ${tag()}`);
    const viewer = await member(scope.deptA1);
    await position(viewer, { sectorId: s.id });
    await attachTags(viewer, [
      { kind: 'INTEREST', slug: 'data' },
      { kind: 'INTEREST', slug: 'software' },
      { kind: 'GOAL', slug: 'internship' },
      { kind: 'SKILL', slug: `sql-${scope.deptA1.slice(0, 6)}`, label: 'SQL' },
    ]);
    return { scope, s, viewer, skillSlug: `sql-${scope.deptA1.slice(0, 6)}` };
  }
  const similar = async (viewer: string, extra: Partial<MentorDirectoryDeps> = {}) =>
    getSimilarMentors(deps(extra), await actorOf(viewer));

  it('örtüşmeye göre sıralar, gerekçe etiketleriyle; en fazla 5', async () => {
    const { scope, s, viewer, skillSlug } = await scene();
    const strong = await mentor({ departmentId: scope.deptA1 });
    await position(strong, { sectorId: s.id });
    await attachTags(strong, [
      { kind: 'INTEREST', slug: 'data' },
      { kind: 'SKILL', slug: skillSlug, label: 'SQL' },
      { kind: 'GOAL', slug: 'internship' },
    ]);
    await openHours(strong);
    const medium = await mentor({ departmentId: scope.deptA1 });
    await openHours(medium);
    await attachTags(medium, [{ kind: 'INTEREST', slug: 'software' }]);
    const weak = await mentor({ departmentId: scope.deptA1 });
    await openHours(weak);
    await attachTags(weak, [{ kind: 'GOAL', slug: 'internship' }]); // yalnız hedef + bölüm: öneri değil
    const unrelated = await mentor({ departmentId: scope.deptA1 });
    await openHours(unrelated);
    await attachTags(unrelated, [{ kind: 'INTEREST', slug: 'marketing' }]);

    const result = await similar(viewer);
    expect(result.items.map((entry) => entry.mentor.userId)).toEqual([strong, medium]);
    expect(result.items[0]!.reasons.map((reason) => reason.code)).toEqual([
      'SAME_SECTOR',
      'SHARED_INTEREST',
      'SHARED_SKILL',
      'SHARED_GOAL',
      'SAME_DEPARTMENT',
    ]);
    expect(result.items[0]!.reasons[0]).toEqual({ code: 'SAME_SECTOR', values: [s.name] });
    expect(result.items[1]!.reasons.map((reason) => reason.code)).toEqual([
      'SHARED_INTEREST',
      'SAME_DEPARTMENT',
    ]);

    for (let index = 0; index < 8; index += 1) {
      const extra = await mentor({ departmentId: scope.deptA1 });
      await openHours(extra);
      await attachTags(extra, [{ kind: 'INTEREST', slug: 'data' }]);
    }
    expect((await similar(viewer)).items).toHaveLength(SIMILAR_MENTORS_MAX);
  });

  it('yalnız müsait mentor önerilir; kendisi, askıdaki ve başka üniversite hariç', async () => {
    const { scope, viewer } = await scene();
    const make = async (options: MentorOptions = {}) => {
      const id = await mentor({ departmentId: scope.deptA1, ...options });
      await openHours(id);
      await attachTags(id, [{ kind: 'INTEREST', slug: 'data' }]);
      return id;
    };
    const ok = await make();
    const paused = await make({ pausedUntil: new Date(NOW.getTime() + DAY) });
    const full = await make({ monthlyCapacity: 1 });
    const suspended = await make();
    await db.user.update({ where: { id: suspended }, data: { banned: true } });
    const inactive = await make({ isActive: false });
    const foreign = await mentor({ departmentId: other.deptA1 });
    await openHours(foreign);
    await attachTags(foreign, [{ kind: 'INTEREST', slug: 'data' }]);
    const result = await similar(viewer, { approvedCounts: async () => new Map([[full, 1]]) });
    expect(result.items.map((entry) => entry.mentor.userId)).toEqual([ok]);
    for (const hidden of [paused, full, suspended, inactive, foreign]) {
      expect(JSON.stringify(result)).not.toContain(hidden);
    }
    // Mentor kendi önerisinde kendini görmez.
    const selfMentor = await make();
    expect((await similar(selfMentor)).items.map((e) => e.mentor.userId)).not.toContain(selfMentor);
  });

  it('yalnız bakana açık saati görünen mentor önerilir; kapasitesi boş olsa da saati olmayan gelmez', async () => {
    const { scope, viewer } = await scene();
    const make = async () => {
      const id = await mentor({ departmentId: scope.deptA1 });
      await attachTags(id, [{ kind: 'INTEREST', slug: 'data' }]);
      return id;
    };
    // Haftada tek saat: salı 10:00. Ufukta üç salı vardır (18.06, 25.06, 02.07).
    const oneHour = (mentorId: string) =>
      db.availabilityRule.create({
        data: { mentorId, weekday: 2, startMinute: 600, endMinute: 630, mode: null },
      });
    const book = (mentorId: string, menteeId: string, iso: string) =>
      db.appointment.create({
        data: {
          mentorId,
          menteeId,
          status: 'CONFIRMED',
          startsAt: new Date(iso),
          endsAt: new Date(new Date(iso).getTime() + 30 * 60_000),
          mode: 'ONLINE',
          decidedAt: NOW,
          expiresAt: new Date(NOW.getTime() + DAY),
        },
      });
    const open = await make();
    await openHours(open);
    const noRules = await make();
    const booked = await make();
    await oneHour(booked);
    for (const iso of ['2030-06-18', '2030-06-25', '2030-07-02'])
      await book(booked, await member(scope.deptA1), `${iso}T07:00:00Z`);
    // Kalan tek saati bakanın başka mentorla randevusuna denk gelen.
    const mineClashes = await make();
    await oneHour(mineClashes);
    for (const iso of ['2030-06-25', '2030-07-02'])
      await book(mineClashes, await member(scope.deptA1), `${iso}T07:00:00Z`);
    await book(await mentor({ departmentId: scope.deptA1 }), viewer, '2030-06-18T07:00:00Z');

    const result = await similar(viewer);
    expect(result.items.map((entry) => entry.mentor.userId)).toEqual([open]);
    expect(result.items[0]!.mentor.nextSlotAt).toBeInstanceOf(Date);
    for (const hidden of [noRules, booked, mineClashes])
      expect(JSON.stringify(result)).not.toContain(hidden);
    // Aynı mentor, saati başkasının randevusuyla çakışmayan bakana önerilir.
    const otherViewer = await member(scope.deptA1);
    await attachTags(otherViewer, [{ kind: 'INTEREST', slug: 'data' }]);
    expect((await similar(otherViewer)).items.map((entry) => entry.mentor.userId)).toContain(
      mineClashes,
    );
  });

  it('gerekçede yalnız ortak öğeler görünür; adayın başka etiketi/becerisi sızmaz', async () => {
    const { scope, viewer, skillSlug } = await scene();
    const candidate = await mentor({ departmentId: scope.deptA1 });
    await openHours(candidate);
    await attachTags(candidate, [
      { kind: 'INTEREST', slug: 'data' },
      { kind: 'INTEREST', slug: 'cybersecurity' },
      { kind: 'SKILL', slug: skillSlug, label: 'SQL' },
      { kind: 'SKILL', slug: `gizli-${tag()}`, label: 'GizliBeceri' },
    ]);
    const reasons = (await similar(viewer)).items[0]!.reasons;
    const text = JSON.stringify(reasons);
    expect(text).not.toContain('cybersecurity');
    expect(text).not.toContain('GizliBeceri');
    expect(reasons.find((r) => r.code === 'SHARED_INTEREST')?.values).toEqual(['data']);
    expect(reasons.find((r) => r.code === 'SHARED_SKILL')?.values).toEqual(['SQL']);
  });

  it('işareti olmayan izleyiciye öneri yok; doğrulanmamış izleyici kullanamaz', async () => {
    const empty = await member();
    expect((await similar(empty)).items).toEqual([]);
    const unverified = await member(inst.deptA1, 'STUDENT', { status: 'PENDING' });
    await expectCode(similar(unverified), 'AUTH_NOT_VERIFIED');
  });
});

describe('getSuggestedMentors (ana sayfa, kart 618)', () => {
  const withHours = async (options: MentorOptions = {}) => {
    const id = await mentor(options);
    await db.availabilityRule.create({
      data: { mentorId: id, weekday: 2, startMinute: 600, endMinute: 720, mode: null },
    });
    return id;
  };
  const suggested = async (viewer: string, extra: Partial<MentorDirectoryDeps> = {}) =>
    (await getSuggestedMentors(deps(extra), await actorOf(viewer))).items.map((m) => m.userId);

  it('profil işareti olmayan öğrenci de müsait mentor görür; saat açmamış, ara veren ve dolu olan gelmez', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const open = await withHours({ departmentId: scope.deptA1 });
    const noHours = await mentor({ departmentId: scope.deptA1 });
    const paused = await withHours({
      departmentId: scope.deptA1,
      pausedUntil: new Date(NOW.getTime() + DAY),
    });
    const full = await withHours({ departmentId: scope.deptA1, monthlyCapacity: 1 });
    const result = await suggested(viewer, {
      approvedCounts: async () => new Map([[full, 1]]),
    });
    expect(result).toContain(open);
    for (const hidden of [noHours, paused, full, viewer]) expect(result).not.toContain(hidden);
    // Ana sayfa açılışı dizin araması sayılmaz.
    await settleEvents();
    expect(await db.event.count({ where: { userId: viewer } })).toBe(0);
  });

  it('benzer mentor öne gelir, kalan yer diğerleriyle dolar; en çok üç', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    await attachTags(viewer, [{ kind: 'INTEREST', slug: 'data' }]);
    const similar = await withHours({ departmentId: scope.deptA1 });
    await attachTags(similar, [{ kind: 'INTEREST', slug: 'data' }]);
    // Benzer mentor EN ESKİ kayıttır: yalnız tarih sırası olsaydı listenin dışında kalırdı.
    for (let index = 0; index < 8; index += 1) await withHours({ departmentId: scope.deptA1 });
    const result = await suggested(viewer);
    expect(result).toHaveLength(SUGGESTED_MENTORS_MAX);
    expect(result[0]).toBe(similar);
    expect(new Set(result).size).toBe(result.length);
  });

  const slotsFor = async (viewer: string, mentorId: string) =>
    (
      await listSlots(
        { db, now: () => NOW, calendar: null, notifier: createRecordingNotifier() },
        viewer,
        { mentorId },
      )
    ).slots;
  const hour = (mentorId: string, endMinute = 630) =>
    db.availabilityRule.create({
      data: { mentorId, weekday: 2, startMinute: 600, endMinute, mode: null },
    });

  it('formda seçilebilir saati kalmayan mentor önerilmez: bekleyen istekler bütün saatleri doldurmuş', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const busy = await mentor({ departmentId: scope.deptA1 });
    await hour(busy);
    expect(await suggested(viewer)).toEqual([busy]);
    const slots = await slotsFor(viewer, busy);
    expect(slots.length).toBeGreaterThan(0);
    for (const slot of slots)
      await db.appointment.create({
        data: {
          mentorId: busy,
          menteeId: await member(scope.deptA1),
          startsAt: slot.startsAt,
          endsAt: new Date(slot.startsAt.getTime() + 30 * 60_000),
          mode: 'ONLINE',
          status: 'REQUESTED',
          expiresAt: new Date(NOW.getTime() + DAY),
        },
      });
    expect(await slotsFor(viewer, busy)).toEqual([]);
    expect(await suggested(viewer)).toEqual([]);
  });

  it('yanıt bekleyen isteğin olan ve iki yönden biriyle mesaj engelli mentor önerilmez; dizin değişmez', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const [asked, iBlocked, blockedMe, free] = [
      await withHours({ departmentId: scope.deptA1 }),
      await withHours({ departmentId: scope.deptA1 }),
      await withHours({ departmentId: scope.deptA1 }),
      await withHours({ departmentId: scope.deptA1 }),
    ];
    await db.appointment.create({
      data: {
        mentorId: asked,
        menteeId: viewer,
        startsAt: new Date(NOW.getTime() + 2 * DAY),
        endsAt: new Date(NOW.getTime() + 2 * DAY + 30 * 60_000),
        mode: 'ONLINE',
        status: 'REQUESTED',
        expiresAt: new Date(NOW.getTime() + DAY),
      },
    });
    await db.messageBlock.createMany({
      data: [
        { blockerId: viewer, blockedId: iBlocked },
        { blockerId: blockedMe, blockedId: viewer },
      ],
    });
    expect(await suggested(viewer)).toEqual([free]);
    expect(ids(await search(viewer))).toEqual(
      expect.arrayContaining([asked, iBlocked, blockedMe, free]),
    );
  });

  it('saat hesabı sıradaki en çok on aday için yapılır', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const oldest = await withHours({ departmentId: scope.deptA1 });
    // Kuralı var ama görüşme süresi sığmıyor: saat üretmez.
    const empty: string[] = [];
    for (let index = 0; index < 10; index += 1) {
      const id = await mentor({ departmentId: scope.deptA1 });
      await hour(id, 610);
      empty.push(id);
    }
    expect(await suggested(viewer)).toEqual([]);
    await db.mentorProfile.update({ where: { userId: empty[0]! }, data: { isActive: false } });
    expect(await suggested(viewer)).toEqual([oldest]);
  });

  it('doğrulanmamış izleyici kullanamaz', async () => {
    const unverified = await member(inst.deptA1, 'STUDENT', { status: 'PENDING' });
    await expectCode(suggested(unverified), 'AUTH_NOT_VERIFIED');
  });
});

it('deneyim türü yalnız arayanın üniversitesindeki yayından sinyal alır', async () => {
  const viewer = await member(inst.deptA1);
  const person = await mentor({ departmentId: inst.deptA2 });
  await addMembership(db, {
    userId: person,
    departmentId: other.deptA1,
    role: 'ALUMNI',
    graduationYear: 2021,
  });
  const row = await db.experience.create({
    data: {
      authorId: person,
      departmentIdAtWrite: other.deptA1,
      type: 'ERASMUS',
      status: 'PUBLISHED',
      publishedAt: NOW,
      moderatedAt: NOW,
      moderatedById: viewer,
      organizationName: 'Sentetik kurum',
      termYear: 2026,
      termSeason: 'SUMMER',
      durationWeeks: 8,
      applicationChannel: 'COMPANY_SITE',
      country: 'Almanya',
      whatLearned: 'Öğrendim',
      advice: 'Başvur',
      isAnonymous: false,
    },
  });
  expect(ids(await search(viewer, { experienceTypes: ['ERASMUS'] }))).not.toContain(person);
  await db.experience.create({
    data: {
      authorId: person,
      departmentIdAtWrite: inst.deptA2,
      type: 'ERASMUS',
      status: 'PUBLISHED',
      publishedAt: NOW,
      moderatedAt: NOW,
      moderatedById: viewer,
      organizationName: 'Sentetik kurum',
      termYear: 2026,
      termSeason: 'SUMMER',
      durationWeeks: 8,
      applicationChannel: 'COMPANY_SITE',
      country: 'Almanya',
      whatLearned: 'Öğrendim',
      advice: 'Başvur',
      isAnonymous: false,
    },
  });
  expect(ids(await search(viewer, { experienceTypes: ['ERASMUS'] }))).toContain(person);
  expect(row.departmentIdAtWrite).toBe(other.deptA1);
});

it('mentor puanı iki değerlendirmede kart ve profilde gizli; üçte yalnız ortalama ve adet görünür', async () => {
  const scope = await createInstitution(db);
  const viewer = await member(scope.deptA1);
  const target = await mentor({ departmentId: scope.deptA1, name: `Mentor ${tag()}` });
  const addRating = async (half: number, day: number) => {
    const author = await member(scope.deptA1);
    const startsAt = new Date(Date.UTC(2029, 5, day, 10));
    const appointment = await db.appointment.create({
      data: {
        mentorId: target,
        menteeId: author,
        status: 'COMPLETED',
        startsAt,
        endsAt: new Date(startsAt.getTime() + 3600000),
        expiresAt: new Date(startsAt.getTime() - 86400000),
        decidedAt: new Date(startsAt.getTime() - 90000000),
        mode: 'ONLINE',
      },
    });
    await db.sessionFeedback.create({
      data: {
        appointmentId: appointment.id,
        authorId: author,
        happened: true,
        answerOne: 'NEGATIVE',
        answerTwo: 'PARTIAL',
        answerThree: 'POSITIVE',
        ratingHalf: half,
        note: 'Gizli test notu',
      },
    });
  };
  await addRating(10, 1);
  await addRating(8, 2);
  const card = async () => (await search(viewer)).items.find((item) => item.userId === target)!;
  expect((await card()).ratingSummary).toBeUndefined();
  expect(
    (await getMentorEntryPoints(deps(), await actorOf(viewer), { userId: target })).ratingSummary,
  ).toBeUndefined();
  await addRating(9, 3);
  expect((await card()).ratingSummary).toEqual({ average: 4.5, count: 3 });
  const entry = await getMentorEntryPoints(deps(), await actorOf(viewer), { userId: target });
  expect(entry.ratingSummary).toEqual({ average: 4.5, count: 3 });
  for (const value of [await card(), entry]) {
    expect(JSON.stringify(value)).not.toContain('Gizli test notu');
    expect(JSON.stringify(value)).not.toContain('answerOne');
  }
});

it('öğrenci mentorun güncel sınıfı her aramada denetlenir; Eylül sınırı ve düzeltme hesaba katılır (kart 586)', async () => {
  const viewer = await member();
  for (const [entryYear, classOffset, listed] of [
    [null, 0, false],
    [2030, 3, false],
    [2029, -1, false],
    [2029, 0, false],
    [2028, 0, false],
    [2027, 0, true],
    [2026, 0, true],
    [2020, -3, true],
  ] as const) {
    const userId = await mentor({ role: 'STUDENT' });
    await db.membership.updateMany({ where: { userId }, data: { entryYear, classOffset } });
    expect(ids(await search(viewer)).includes(userId), String([entryYear, classOffset])).toBe(
      listed,
    );
  }
  const crossing = await mentor({ role: 'STUDENT' });
  await db.membership.updateMany({
    where: { userId: crossing },
    data: { entryYear: 2028, classOffset: 0 },
  });
  expect(
    ids(await search(viewer, {}, { now: () => new Date('2030-08-31T20:59:59.999Z') })),
  ).not.toContain(crossing);
  expect(
    ids(await search(viewer, {}, { now: () => new Date('2030-08-31T21:00:00.000Z') })),
  ).toContain(crossing);
});

describe('kartta en yakın saat (kart 631)', () => {
  // NOW 2030-06-15 Cumartesi; kural salı 10:00–11:00 İstanbul (07:00Z), görüşme 30 dk.
  const hours = (mentorId: string) =>
    db.availabilityRule.create({
      data: { mentorId, weekday: 2, startMinute: 600, endMinute: 660, mode: null },
    });
  const book = (
    mentorId: string,
    menteeId: string,
    iso: string,
    status: 'REQUESTED' | 'CONFIRMED' | 'COMPLETED',
  ) =>
    db.appointment.create({
      data: {
        mentorId,
        menteeId,
        status,
        startsAt: new Date(iso),
        endsAt: new Date(new Date(iso).getTime() + 30 * 60_000),
        mode: 'ONLINE',
        expiresAt: new Date(NOW.getTime() + DAY),
        ...(status === 'REQUESTED' ? {} : { decidedAt: NOW }),
      },
    });
  const formFirst = async (viewer: string, mentorId: string) => {
    const form = await listSlots(
      { db, now: () => NOW, calendar: null, notifier: createRecordingNotifier() },
      viewer,
      { mentorId },
    );
    return form.slots[0]?.startsAt ?? null;
  };

  it('her kartın saati randevu formundaki ilk saattir; seçilebilir saati olmayanda null', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const at = (options: MentorOptions = {}) => mentor({ departmentId: scope.deptA1, ...options });
    const open = await at();
    const taken = await at();
    const monthFull = await at({ monthlyCapacity: 1 });
    const paused = await at({ pausedUntil: new Date(NOW.getTime() + 40 * DAY) });
    const noHours = await at();
    for (const id of [open, taken, monthFull, paused]) await hours(id);
    await book(taken, await member(scope.deptA1), '2030-06-18T07:00:00Z', 'REQUESTED');
    // Haziran kapasitesi dolu: ilk seçilebilir saat temmuzun ilk salısı.
    await book(monthFull, await member(scope.deptA1), '2030-06-04T07:00:00Z', 'COMPLETED');

    const cards = new Map(
      (await search(viewer)).items.map((card) => [card.userId, card.nextSlotAt]),
    );
    expect(cards.get(open)).toEqual(new Date('2030-06-18T07:00:00Z'));
    expect(cards.get(taken)).toEqual(new Date('2030-06-18T07:30:00Z'));
    expect(cards.get(monthFull)).toEqual(new Date('2030-07-02T07:00:00Z'));
    expect(cards.get(paused)).toBeNull();
    expect(cards.get(noHours)).toBeNull();
    for (const id of [open, taken, monthFull, paused, noHours])
      expect(cards.get(id)).toEqual(await formFirst(viewer, id));
  });

  it('profil: saati olan mentorda randevu açık ve en yakın saat gelir; saati olmayanda kapalı', async () => {
    const viewer = await member();
    const open = await mentor();
    await hours(open);
    const none = await mentor();
    const entry = async (userId: string) =>
      getMentorEntryPoints(deps(), await actorOf(viewer), { userId });
    expect(await entry(open)).toMatchObject({
      appointment: { available: true, reason: null },
      nextSlotAt: new Date('2030-06-18T07:00:00Z'),
    });
    const closed = await entry(none);
    expect(closed.appointment).toEqual({ available: false, reason: 'NO_OPEN_SLOT' });
    expect(closed).not.toHaveProperty('nextSlotAt');
    expect(closed.contact).toEqual({ available: true, reason: null });
  });

  it('kartın "Mesaj gönder" kararı profildeki mesaj hedefiyle aynıdır (engel iki yön, istek modu, bağ)', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const at = () => mentor({ departmentId: scope.deptA1 });
    const open = await at();
    const blockedViewer = await at();
    const blockedByViewer = await at();
    const closed = await at();
    const closedWithSession = await at();
    const closedWithChat = await at();
    const declinedMine = await at();
    await db.messageBlock.createMany({
      data: [
        { blockerId: blockedViewer, blockedId: viewer },
        { blockerId: viewer, blockedId: blockedByViewer },
      ],
    });
    await db.user.updateMany({
      where: { id: { in: [closed, closedWithSession, closedWithChat] } },
      data: { messageRequestsOpen: false },
    });
    await book(closedWithSession, viewer, '2030-06-04T07:00:00Z', 'COMPLETED');
    const chat = (other: string, status: 'ACCEPTED' | 'DECLINED') =>
      db.conversation.create({
        data: { pairKey: pairKeyOf(viewer, other), initiatorId: viewer, status, decidedAt: NOW },
      });
    await chat(closedWithChat, 'ACCEPTED');
    await chat(declinedMine, 'DECLINED');

    const expected = new Map([
      [open, true],
      [blockedViewer, false],
      [blockedByViewer, false],
      [closed, false],
      [closedWithSession, true],
      [closedWithChat, true],
      [declinedMine, false],
    ]);
    const cards = new Map(
      (await search(viewer)).items.map((card) => [card.userId, card.acceptsMessages]),
    );
    expect(cards).toEqual(expected);
    for (const [targetUserId, writable] of expected) {
      const target = await getMessageTarget(db, viewer, { targetUserId }, NOW);
      expect(target.mode !== 'UNAVAILABLE').toBe(writable);
    }
  });

  it('bekleyen talebi olan izleyiciye kart ve profil talebi gösterir; süresi dolan ve başkasınınki gösterilmez', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const at = () => mentor({ departmentId: scope.deptA1 });
    const mine = await at();
    const expired = await at();
    const others = await at();
    for (const id of [mine, expired, others]) await hours(id);
    const request = await book(mine, viewer, '2030-06-18T07:00:00Z', 'REQUESTED');
    // Aynı öğrencinin iki açık talebi çakışamaz: ikincisi sonraki saatte.
    const stale = await book(expired, viewer, '2030-06-18T07:30:00Z', 'REQUESTED');
    await db.appointment.update({ where: { id: stale.id }, data: { expiresAt: NOW } });
    await book(others, await member(scope.deptA1), '2030-06-18T07:00:00Z', 'REQUESTED');

    const cards = new Map((await search(viewer)).items.map((card) => [card.userId, card]));
    const entry = async (userId: string) =>
      getMentorEntryPoints(deps(), await actorOf(viewer), { userId });
    expect(cards.get(mine)!.openRequestId).toBe(request.id);
    expect((await entry(mine)).openRequestId).toBe(request.id);
    for (const id of [expired, others]) {
      expect(cards.get(id)).not.toHaveProperty('openRequestId');
      expect(await entry(id)).not.toHaveProperty('openRequestId');
    }
  });

  it('öğrencinin kendi randevusuyla çakışan saat kartta, profilde ve öneride açık sayılmaz', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const other = await member(scope.deptA1);
    const at = () => mentor({ departmentId: scope.deptA1 });
    const booked = await at();
    const twoSlots = await at();
    const oneSlot = await at();
    await hours(twoSlots);
    await db.availabilityRule.create({
      data: { mentorId: oneSlot, weekday: 2, startMinute: 600, endMinute: 630, mode: null },
    });
    await book(booked, viewer, '2030-06-18T07:00:00Z', 'CONFIRMED');
    // Ufuktaki öbür salılar da dolu: tek saatli mentorun izleyiciye açık saati kalmaz.
    for (const iso of ['2030-06-25T07:00:00Z', '2030-07-02T07:00:00Z'])
      await book(booked, viewer, iso, 'CONFIRMED');

    const seen = async (who: string) => {
      const cards = new Map(
        (await search(who)).items.map((card) => [card.userId, card.nextSlotAt]),
      );
      const entry = await getMentorEntryPoints(deps(), await actorOf(who), { userId: oneSlot });
      const suggested = (await getSuggestedMentors(deps(), await actorOf(who))).items;
      return {
        two: cards.get(twoSlots),
        one: cards.get(oneSlot),
        profile: entry.nextSlotAt ?? null,
        suggested: suggested.map((card) => card.userId),
        suggestedTwo: suggested.find((card) => card.userId === twoSlots)?.nextSlotAt,
      };
    };
    const mine = await seen(viewer);
    expect(mine.two).toEqual(new Date('2030-06-18T07:30:00Z'));
    expect(mine.suggestedTwo).toEqual(new Date('2030-06-18T07:30:00Z'));
    expect(mine.one).toBeNull();
    expect(mine.profile).toBeNull();
    expect(mine.suggested).not.toContain(oneSlot);

    const theirs = await seen(other);
    const tuesday = new Date('2030-06-18T07:00:00Z');
    expect([theirs.two, theirs.one, theirs.profile]).toEqual([tuesday, tuesday, tuesday]);
    expect(theirs.suggested).toContain(oneSlot);
  });

  it('iki rolde dolu saat açık sayılmaz: mentorun aldığı randevu ve bakanın verdiği görüşme', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const mentoring = await member(scope.deptA1);
    const provider = await mentor({
      departmentId: scope.deptA1,
      role: 'STUDENT',
      availability: false,
    });
    await db.availabilityRule.create({
      data: { mentorId: provider, weekday: 2, startMinute: 600, endMinute: 630, mode: null },
    });
    const open = await mentor({ departmentId: scope.deptA1 });
    await hours(open);
    const elsewhere = await mentor({ departmentId: scope.deptA1 });
    // Öğrenci mentor ufuktaki üç salıda da kendisi randevu almış.
    for (const iso of ['2030-06-18T07:00:00Z', '2030-06-25T07:00:00Z', '2030-07-02T07:00:00Z'])
      await book(elsewhere, provider, iso, 'CONFIRMED');
    await book(mentoring, await member(scope.deptA1), '2030-06-18T07:00:00Z', 'CONFIRMED');

    const cardOf = async (who: string, id: string) =>
      (await search(who)).items.find((card) => card.userId === id)!.nextSlotAt;
    expect(await cardOf(viewer, provider)).toBeNull();
    expect(ids(await search(viewer, { onlyAvailable: true }))).toEqual([open]);
    const suggested = (await getSuggestedMentors(deps(), await actorOf(viewer))).items;
    expect(suggested.map((card) => card.userId)).not.toContain(provider);
    const entry = await getMentorEntryPoints(deps(), await actorOf(viewer), { userId: provider });
    expect(entry.nextSlotAt ?? null).toBeNull();

    expect(await cardOf(viewer, open)).toEqual(new Date('2030-06-18T07:00:00Z'));
    expect(await cardOf(mentoring, open)).toEqual(new Date('2030-06-18T07:30:00Z'));
  });

  it('kartın iletişim kararı talep formunun kararıyla aynıdır (talebe açık alan yoksa kapalı)', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const at = () => mentor({ departmentId: scope.deptA1 });
    const byDefault = await at();
    const closed = await at();
    const membersOnly = await at();
    const phoneOnly = await at();
    const hide = (userId: string, field: ContactField, level: 'PRIVATE' | 'MEMBERS') =>
      db.fieldVisibility.create({ data: { userId, field, level } });
    for (const field of CONTACT_FIELDS) {
      await hide(closed, field, 'PRIVATE');
      await hide(membersOnly, field, 'MEMBERS');
      if (field !== 'PHONE') await hide(phoneOnly, field, 'PRIVATE');
    }

    const cards = new Map(
      (await search(viewer)).items.map((card) => [card.userId, card.acceptsContactRequests]),
    );
    expect(cards).toEqual(
      new Map([
        [byDefault, true],
        [closed, false],
        [membersOnly, false],
        [phoneOnly, true],
      ]),
    );
    for (const [userId, open] of cards)
      expect((await requestableFieldsOf(db, userId, NOW)).length > 0).toBe(open);
  });

  it('kart yalnız bakanın yanıt bekleyen profil talebini "bekliyor" sayar', async () => {
    const scope = await createInstitution(db);
    const viewer = await member(scope.deptA1);
    const other = await member(scope.deptA1);
    const at = () => mentor({ departmentId: scope.deptA1 });
    const waiting = await at();
    const answered = await at();
    const viaPosting = await at();
    const someoneElses = await at();
    const request = (requesterId: string, targetId: string, extra = {}) =>
      db.contactRequest.create({ data: { requesterId, targetId, fields: ['PHONE'], ...extra } });
    await request(viewer, waiting);
    await request(viewer, answered, { status: 'REJECTED', decidedAt: NOW });
    await request(viewer, viaPosting, {
      source: 'SEEKER_PROFILE',
      sourceTitle: 'Staj',
      sourceOrganization: 'Örnek A.Ş.',
    });
    await request(other, someoneElses);

    const cards = new Map(
      (await search(viewer)).items.map((card) => [card.userId, card.contactRequestPending]),
    );
    expect(cards).toEqual(
      new Map([
        [waiting, true],
        [answered, false],
        [viaPosting, false],
        [someoneElses, false],
      ]),
    );
  });

  it('yalnız-müsait dizin ve "Sana benzer" ilk saati istek başına bir kez, toplu hesaplar', async () => {
    const measured = new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_TEST! }),
      log: [{ emit: 'event', level: 'query' }],
    });
    let total = 0;
    let ruleReads = 0;
    measured.$on('query', (event) => {
      if (event.query.includes('"Event"')) return;
      total += 1;
      if (event.query.startsWith('SELECT "public"."AvailabilityRule".')) ruleReads += 1;
    });
    const measure = async (size: number) => {
      const scope = await createInstitution(db);
      const viewer = await member(scope.deptA1);
      await attachTags(viewer, [{ kind: 'INTEREST', slug: 'data' }]);
      for (let index = 0; index < size; index += 1) {
        const id = await mentor({ departmentId: scope.deptA1 });
        await hours(id);
        await attachTags(id, [{ kind: 'INTEREST', slug: 'data' }]);
      }
      const actor = await actorOf(viewer);
      const deps = { db: measured, now: () => NOW };
      const run = async (request: () => Promise<number>) => {
        await settleEvents();
        total = 0;
        ruleReads = 0;
        expect(await request()).toBe(Math.min(size, SIMILAR_MENTORS_MAX));
        await settleEvents();
        expect(ruleReads).toBe(1);
        return total;
      };
      return {
        directory: await run(async () => {
          const page = await searchMentors(
            deps,
            actor,
            searchMentorsSchema.parse({ onlyAvailable: true, pageSize: SIMILAR_MENTORS_MAX }),
          );
          return page.items.length;
        }),
        similar: await run(async () => (await getSimilarMentors(deps, actor)).items.length),
      };
    };
    try {
      expect(await measure(20)).toEqual(await measure(5));
    } finally {
      await measured.$disconnect();
    }
  });

  it('dizinin sorgu sayısı mentor sayısıyla büyümez (1 ve 20 mentor)', async () => {
    const measured = new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_TEST! }),
      log: [{ emit: 'event', level: 'query' }],
    });
    let queries = 0;
    measured.$on('query', (event) => {
      if (!event.query.includes('"Event"')) queries += 1;
    });
    const measure = async (size: number) => {
      const scope = await createInstitution(db);
      const viewer = await member(scope.deptA1);
      for (let index = 0; index < size; index += 1) {
        const id = await mentor({ departmentId: scope.deptA1 });
        await hours(id);
        await book(id, await member(scope.deptA1), '2030-06-18T07:00:00Z', 'CONFIRMED');
      }
      const actor = await actorOf(viewer);
      await settleEvents();
      queries = 0;
      const page = await searchMentors(
        { db: measured, now: () => NOW },
        actor,
        searchMentorsSchema.parse({ pageSize: 50 }),
      );
      await settleEvents();
      expect(page.items).toHaveLength(size);
      expect(page.items.every((card) => Boolean(card.nextSlotAt))).toBe(true);
      return queries;
    };
    try {
      const one = await measure(1);
      const twenty = await measure(20);
      expect(twenty).toBe(one);
    } finally {
      await measured.$disconnect();
    }
  });
});
