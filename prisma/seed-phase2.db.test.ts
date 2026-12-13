import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { addMembership, createUser, grantRequiredConsents } from '@/test/fixtures';
import { cleanupSeedTestScope, createSeedTestPrisma, seedCompanyName } from './seed-test-fixture';

const { scope } = vi.hoisted(() => ({ scope: 'seed-phase2-test' }));
vi.mock('./seed-data', async (original) => {
  const { seedDataForTest } = await import('./seed-test-fixture');
  return seedDataForTest(await original<typeof import('./seed-data')>(), scope);
});
vi.mock('./seed-util', async (original) => {
  const { seedIdsForTest } = await import('./seed-test-fixture');
  return seedIdsForTest(await original<typeof import('./seed-util')>(), scope);
});

import { normalizeName } from '../src/server/rules/dictionary';
import { listCourseGuide } from '../src/server/services/course-guide';
import { getCurrentStory, listPublishedStories } from '../src/server/services/alumni-story';
import { STORY_CONSENT_VERSION } from '../src/contracts/alumni-story';
import { getApplicationCalendar } from '../src/server/services/application-window';
import { getCompany, searchCompanies } from '../src/server/services/companies';
import { getInterviewQuestions } from '../src/server/services/interview-questions';
import { searchJobPostings } from '../src/server/services/job-postings';
import { seedAccounts, seedUserId } from './seed-accounts';
import { seedCourses } from './seed-courses';
import { seedDictionary } from './seed-dictionary';
import { seedInstitutions } from './seed-institutions';
import { SAMPLE_ALUMNI, seedPhase2 } from './seed-phase2';
import { seedProfileTags } from './seed-profile-tags';
import { seedId, seedUuid } from './seed-util';
import { INSTITUTION_SEED } from './seed-data';

const db = createSeedTestPrisma(scope);
const NOW = new Date('2030-03-10T09:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

const ids = (kind: string, keys: string[]) =>
  keys.map((key) => seedUuid('phase2', `${kind}:${key}`));
const POSTINGS = ids('posting', [
  'veri-analizi-staj',
  'is-analizi-staj',
  'erp-junior',
  'urun-staj-incelemede',
  'pazarlama-taslak',
]);
const EVENTS = ids('event', ['kariyer-sohbeti', 'cv-atolyesi']);
const EXPERIENCES = ids('experience', [
  'yazilim-mert',
  'yazilim-elif',
  'yazilim-1',
  'yazilim-2',
  'finans-mert',
  'finans-2',
  'finans-3',
  'perakende-1',
  'perakende-3',
  'perakende-4',
  'erasmus',
  'kulup',
]);
const COMPANIES = ids('company', ['yazilim', 'finans', 'perakende']);
const STORY_ID = seedUuid('phase2', 'story:ilk-is');
const SAMPLE_USERS = SAMPLE_ALUMNI.map((key) => seedUuid('phase2', `user:${key}`));
const POSITIONS = ids('position', [
  'mert-yazilim',
  'ornek-1-yazilim',
  'ornek-2-yazilim',
  'ornek-3-yazilim',
  'ornek-4-yazilim',
  'ornek-3-finans',
  'ornek-4-finans',
  'mert-finans',
  'ornek-1-finans',
]);
let ownedUserIds: string[] = [];
let ownedMembershipIds: string[] = [];
let markedCourseIds: string[] = [];
let existingMarks: { userId: string; courseId: string }[] = [];
let viewer = '';

async function cleanup() {
  await db.alumniStory.deleteMany({ where: { id: STORY_ID } });
  await db.jobPosting.deleteMany({ where: { id: { in: POSTINGS } } });
  await db.campusEvent.deleteMany({ where: { id: { in: EVENTS } } });
  await db.experience.deleteMany({ where: { id: { in: EXPERIENCES } } });
  await db.alumniCourseMark.deleteMany({
    where: {
      userId: { in: [...SAMPLE_USERS, seedUserId('alumniMentor')] },
      courseId: { in: markedCourseIds },
      ...(existingMarks.length ? { NOT: existingMarks } : {}),
    },
  });
  await db.position.deleteMany({ where: { id: { in: POSITIONS } } });
  await db.company.deleteMany({ where: { id: { in: COMPANIES } } });
  // Görüntüleyen öğrenci kalır: rıza kayıtları yalnız eklenir (silinemez), diğer testler de kullanıcılarını bırakır.
  await db.membership.deleteMany({ where: { id: { in: ownedMembershipIds } } });
  await db.user.deleteMany({
    where: { id: { in: ownedUserIds }, storyConsentDecisions: { none: {} } },
  });
}

beforeAll(async () => {
  await seedInstitutions(db);
  await seedAccounts(db);
  await seedProfileTags(db);
  await seedDictionary(db);
  await seedCourses(db);
  // Ortak seed kimlikleri başka dosyadan gelebilir; yalnız bu dosyada açılacak bağları temizle.
  const existingUsers = await db.user.findMany({
    where: { id: { in: SAMPLE_USERS } },
    select: { id: true },
  });
  ownedUserIds = SAMPLE_USERS.filter((id) => !existingUsers.some((user) => user.id === id));
  const membershipIds = SAMPLE_ALUMNI.map((key) => seedUuid('phase2', `membership:${key}`));
  const existingMemberships = await db.membership.findMany({
    where: { id: { in: membershipIds } },
    select: { id: true },
  });
  ownedMembershipIds = membershipIds.filter(
    (id) => !existingMemberships.some((row) => row.id === id),
  );
  const courses = await db.course.findMany({
    where: { department: { code: INSTITUTION_SEED.department.code }, elective: true },
    orderBy: [{ semester: 'asc' }, { code: 'asc' }],
    take: 4,
    select: { id: true },
  });
  markedCourseIds = courses.map((course) => course.id);
  existingMarks = await db.alumniCourseMark.findMany({
    where: {
      userId: { in: [...SAMPLE_USERS, seedUserId('alumniMentor')] },
      courseId: { in: markedCourseIds },
    },
    select: { userId: true, courseId: true },
  });
  await cleanup();
  // Seed'in İÜ YBS bölümünde bir öğrenci (K-07: aynı üniversite) ve rıza kapısı açık.
  const department = await db.department.findFirstOrThrow({
    where: { code: INSTITUTION_SEED.department.code },
    select: { id: true },
  });
  viewer = await createUser(db);
  await addMembership(db, {
    userId: viewer,
    departmentId: department.id,
    role: 'STUDENT',
    entryYear: 2024,
  });
  await grantRequiredConsents(db, viewer);
});
afterAll(async () => {
  await cleanup();
  await cleanupSeedTestScope(db, scope);
  await db.$disconnect();
});

describe('Faz 2 deneme verisi (P2-14)', () => {
  it('yazar, ilan, etkinlik, deneyim, pozisyon ve şirketleri yazar; tekrar koşunca çoğalmaz', async () => {
    await seedPhase2(db, NOW);
    await seedPhase2(db, NOW);
    expect(await db.company.count({ where: { id: { in: COMPANIES } } })).toBe(3);
    expect(await db.experience.count({ where: { id: { in: EXPERIENCES } } })).toBe(12);
    expect(await db.jobPosting.count({ where: { id: { in: POSTINGS } } })).toBe(5);
    expect(await db.campusEvent.count({ where: { id: { in: EVENTS } } })).toBe(2);
    expect(await db.user.count({ where: { id: { in: SAMPLE_USERS } } })).toBe(4);
    expect(
      await db.position.count({
        where: {
          userId: { in: [...SAMPLE_USERS, seedUserId('alumniMentor')] },
          company: { id: { in: COMPANIES } },
        },
      }),
    ).toBe(9);
    expect(await db.jobPostingDepartment.count({ where: { postingId: { in: POSTINGS } } })).toBe(5);
    const states = (
      await db.jobPosting.findMany({ where: { id: { in: POSTINGS } }, select: { status: true } })
    )
      .map((p) => p.status)
      .sort();
    expect(states).toEqual(['DRAFT', 'PENDING', 'PUBLISHED', 'PUBLISHED', 'PUBLISHED']);
  });

  it('rıza ve geçmiş ay seçimi olan örnek hikâye arşivde görünür; yeniden seed rızayı geri açmaz', async () => {
    await seedPhase2(db, NOW);
    const deps = { db, now: () => NOW };
    const story = await db.alumniStory.findUniqueOrThrow({
      where: { id: STORY_ID },
      include: { consentDecisions: true, selections: true },
    });
    expect(story.status).toBe('PUBLISHED');
    expect(story.moderatedAt).not.toBeNull();
    expect(story.consentDecisions).toMatchObject([
      { granted: true, version: STORY_CONSENT_VERSION, userId: SAMPLE_USERS[0] },
    ]);
    expect(story.selections).toMatchObject([{ month: '2030-02', active: false }]);
    expect(await listPublishedStories(deps, viewer)).toMatchObject([
      { id: STORY_ID, name: 'Örnek Mezun 1', month: '2030-02' },
    ]);
    expect(await getCurrentStory(deps, viewer)).toBeNull();
    try {
      await db.alumniStory.update({
        where: { id: STORY_ID },
        data: { publicConsentAt: null, publicConsentVersion: null },
      });
      await seedPhase2(db, new Date());
      expect(await listPublishedStories(deps, viewer)).toEqual([]);
      expect(await db.monthlyAlumnus.count({ where: { storyId: STORY_ID } })).toBe(1);
      expect(await db.storyConsentDecision.count({ where: { storyId: STORY_ID } })).toBe(1);
    } finally {
      await db.alumniStory.update({
        where: { id: STORY_ID },
        data: {
          publicConsentAt: story.publicConsentAt,
          publicConsentVersion: story.publicConsentVersion,
        },
      });
    }
  });

  it('her şey sahte ve işaretli: şirket "Örnek", metinler "Örnek veri"; örnek mezunlar giriş yapamaz (oturum/hesap kaydı yok); anonim deneyim yok', async () => {
    await seedPhase2(db, NOW);
    const companies = await db.company.findMany({ where: { id: { in: COMPANIES } } });
    for (const company of companies) expect(company.name.startsWith('Örnek')).toBe(true);
    const experiences = await db.experience.findMany({ where: { id: { in: EXPERIENCES } } });
    for (const e of experiences) {
      expect(e.organizationName?.startsWith('Örnek')).toBe(true);
      expect(e.whatLearned.startsWith('Örnek veri')).toBe(true);
      expect(e.isAnonymous).toBe(false);
      for (const tip of e.interviewQuestions) expect(tip).not.toContain('?');
    }
    const allowed = new Set([
      ...SAMPLE_USERS,
      seedUserId('alumniMentor'),
      seedUserId('seniorMentor'),
    ]);
    for (const e of experiences) expect(allowed.has(e.authorId!)).toBe(true);
    // örnek mezunların oturum/hesap (giriş) kaydı yok
    expect(await db.session.count({ where: { userId: { in: SAMPLE_USERS } } })).toBe(0);
    expect(await db.account.count({ where: { userId: { in: SAMPLE_USERS } } })).toBe(0);
    const postings = await db.jobPosting.findMany({ where: { id: { in: POSTINGS } } });
    for (const p of postings) expect(p.authorId).toBe(seedUserId('alumniMentor'));
    for (const p of postings.filter((x) => x.status === 'PUBLISHED'))
      expect(p.title).toContain('örnek ilan');
  });

  it('tarihler çalışma anına göredir: son başvuru gelecekte, yayın yakın geçmişte, etkinlik yakında; ileri tarihli tekrar koşu tazeler', async () => {
    await seedPhase2(db, NOW);
    const published = await db.jobPosting.findMany({
      where: { id: { in: POSTINGS }, status: 'PUBLISHED' },
    });
    expect(published).toHaveLength(3);
    for (const p of published) {
      expect(p.deadlineOn!.getTime()).toBeGreaterThan(NOW.getTime());
      expect(p.publishedAt!.getTime()).toBeLessThan(NOW.getTime());
      // en çok 60 gün (veritabanı CHECK'i de zorlar)
      expect(p.deadlineOn!.getTime() - p.publishedAt!.getTime()).toBeLessThanOrEqual(61 * DAY);
    }
    const event = await db.campusEvent.findUniqueOrThrow({ where: { id: EVENTS[0]! } });
    expect(event.status).toBe('PUBLISHED');
    expect(event.startsAt.getTime()).toBeGreaterThan(NOW.getTime());
    const later = new Date(NOW.getTime() + 30 * DAY);
    await seedPhase2(db, later);
    const refreshed = await db.jobPosting.findUniqueOrThrow({ where: { id: POSTINGS[0]! } });
    expect(refreshed.deadlineOn!.getTime()).toBeGreaterThan(later.getTime());
    expect(await db.jobPosting.count({ where: { id: { in: POSTINGS } } })).toBe(5);
  });

  it('kapatılan, süresi dolan ve reddedilen örnek ilanları yayın durumuna döndürür', async () => {
    await seedPhase2(db, NOW);
    const moderatorId = seedUserId('departmentAdmin');
    const later = new Date(NOW.getTime() + 45 * DAY);
    await db.$transaction([
      db.jobPosting.update({
        where: { id: POSTINGS[0]! },
        data: { status: 'CLOSED', endedAt: later, endedById: moderatorId },
      }),
      db.jobPosting.update({
        where: { id: POSTINGS[1]! },
        data: { status: 'EXPIRED', endedAt: later },
      }),
      db.jobPosting.update({
        where: { id: POSTINGS[2]! },
        data: {
          status: 'REJECTED',
          moderatedById: moderatorId,
          moderatedAt: later,
          moderationNote: 'Örnek ret gerekçesi.',
          publishedAt: null,
        },
      }),
    ]);

    await seedPhase2(db, later);

    const published = await db.jobPosting.findMany({ where: { id: { in: POSTINGS.slice(0, 3) } } });
    expect(published).toHaveLength(3);
    for (const posting of published) {
      expect(posting).toMatchObject({
        status: 'PUBLISHED',
        moderatedById: moderatorId,
        endedAt: null,
        endedById: null,
        moderationNote: null,
      });
      expect(posting.publishedAt).not.toBeNull();
    }
  });

  it('reddedilen örnek deneyimi yayın durumuna döndürür', async () => {
    await seedPhase2(db, NOW);
    await db.experience.update({
      where: { id: EXPERIENCES[0]! },
      data: {
        status: 'REJECTED',
        moderationNote: 'Örnek ret gerekçesi.',
        publishedAt: null,
      },
    });
    await seedPhase2(db, NOW);

    expect(await db.experience.findUniqueOrThrow({ where: { id: EXPERIENCES[0]! } })).toMatchObject(
      {
        status: 'PUBLISHED',
        moderationNote: null,
      },
    );
  });

  it('bitiş tarihi girilen örnek pozisyonu yeniden devam eden pozisyona döndürür', async () => {
    await seedPhase2(db, NOW);
    await db.position.update({
      where: { id: POSITIONS[0]! },
      data: { isCurrent: false, endYear: 2025, endMonth: 3 },
    });

    await seedPhase2(db, NOW);

    expect(await db.position.findUniqueOrThrow({ where: { id: POSITIONS[0]! } })).toMatchObject({
      isCurrent: true,
      endYear: null,
      endMonth: null,
    });
  });

  it('iptal ve ret gerekçelerini temizleyip etkinlikleri örnek durumlarına döndürür', async () => {
    await seedPhase2(db, NOW);
    const reviewerId = seedUserId('systemAdmin');
    await db.$transaction([
      db.campusEvent.update({
        where: { id: EVENTS[0]! },
        data: {
          status: 'CANCELLED',
          reviewReason: 'Örnek iptal gerekçesi.',
          reviewedById: reviewerId,
          reviewedAt: NOW,
        },
      }),
      db.campusEvent.update({
        where: { id: EVENTS[1]! },
        data: {
          status: 'REJECTED',
          reviewReason: 'Örnek ret gerekçesi.',
          reviewedById: reviewerId,
          reviewedAt: NOW,
        },
      }),
    ]);

    await seedPhase2(db, NOW);

    expect(await db.campusEvent.findUniqueOrThrow({ where: { id: EVENTS[0]! } })).toMatchObject({
      status: 'PUBLISHED',
      reviewedById: reviewerId,
      reviewReason: null,
    });
    expect(await db.campusEvent.findUniqueOrThrow({ where: { id: EVENTS[1]! } })).toMatchObject({
      status: 'PENDING',
      reviewedById: null,
      reviewedAt: null,
      reviewReason: null,
    });
  });

  it('moderatör ekranı için incelemede ilan ve etkinlik, taslak ilan bırakır (karar izi yok)', async () => {
    await seedPhase2(db, NOW);
    const pending = await db.jobPosting.findUniqueOrThrow({ where: { id: POSTINGS[3]! } });
    expect(pending).toMatchObject({ status: 'PENDING', moderatedById: null, publishedAt: null });
    const draft = await db.jobPosting.findUniqueOrThrow({ where: { id: POSTINGS[4]! } });
    expect(draft).toMatchObject({ status: 'DRAFT', submittedAt: null });
    const pendingEvent = await db.campusEvent.findUniqueOrThrow({ where: { id: EVENTS[1]! } });
    expect(pendingEvent).toMatchObject({ status: 'PENDING', reviewedById: null });
  });
});

describe('eski sürümden geçiş (24 harfli kimlikler)', () => {
  it('eski kimlikli örnek satırlar silinir; aynı şirket adı çakışması ve çiftlenme olmaz', async () => {
    await cleanup();
    const legacyCompany = seedId('phase2', 'company:yazilim');
    const legacyExperience = seedId('phase2', 'experience:yazilim-yaz');
    await db.company.create({
      data: {
        id: legacyCompany,
        name: 'Örnek Yazılım A.Ş.',
        normalizedName: 'ornek yazilim as',
        aliases: [],
      },
    });
    await seedPhase2(db, NOW);
    expect(
      await db.company.count({
        where: {
          normalizedName: normalizeName(seedCompanyName('Örnek Yazılım A.Ş.', scope), 'COMPANY'),
        },
      }),
    ).toBe(1);
    expect(await db.company.count({ where: { id: legacyCompany } })).toBe(0);
    expect(await db.experience.count({ where: { id: legacyExperience } })).toBe(0);
    expect(await db.experience.count({ where: { id: { in: EXPERIENCES } } })).toBe(12);
    // idempotans: ikinci koşu satır sayısını değiştirmez
    await seedPhase2(db, NOW);
    expect(await db.company.count({ where: { id: { in: COMPANIES } } })).toBe(3);
  });
});

describe('seed gerçekten görünür içerik üretir (servislerin görünürlük kurallarıyla)', () => {
  // Seed saati gerçek saat olmalı: ilan görünürlüğü "son tarih ≥ bugün" ister.
  beforeAll(async () => {
    await seedPhase2(db, new Date());
  });

  it('öğrenci üç yayında ilanı görür; incelemede ve taslak ilan görünmez', async () => {
    const personal = await searchJobPostings({ db }, viewer, { section: 'PERSONAL' });
    const external = await searchJobPostings({ db }, viewer, { section: 'EXTERNAL' });
    const idsIn = (items: typeof personal.items) =>
      items
        .filter((item) => POSTINGS.includes(item.id))
        .map((item) => item.id)
        .sort();
    const personalIds = idsIn(personal.items);
    const externalIds = idsIn(external.items);
    expect(personalIds).toEqual([POSTINGS[1]!]);
    expect(externalIds).toEqual([POSTINGS[0]!, POSTINGS[2]!].sort());
    const visible = [...personalIds, ...externalIds].sort();
    expect(visible).toEqual([POSTINGS[0]!, POSTINGS[1]!, POSTINGS[2]!].sort());
    expect(visible).not.toContain(POSTINGS[3]);
    expect(visible).not.toContain(POSTINGS[4]);
  });

  it('mülakat tüyoları: her örnek şirket tekil hazırlık tüyoları gösterir', async () => {
    const bank = await getInterviewQuestions(db, viewer, { q: '', companyId: '', sectorId: '' });
    for (const id of COMPANIES) {
      const group = bank.groups.find((g) => g.companyId === id);
      expect(group, id).toBeDefined();
      expect(group!.questions.filter((tip) => tip.category === 'QUESTION').length).toBeGreaterThan(
        0,
      );
    }
    expect(bank.groups.flatMap((group) => group.questions)).toContainEqual({
      text: 'Vaka sorusunda önce varsayımlarını söyle.',
      category: 'QUESTION',
    });
  });

  it('başvuru takvimi: örnek şirketlerde en az üç yazarlı ay dilimi görünür (anonim deneyim yok)', async () => {
    for (const id of COMPANIES) {
      const calendar = await getApplicationCalendar(db, viewer, { kind: 'COMPANY', id });
      expect(calendar.months.length, id).toBeGreaterThan(0);
      for (const month of calendar.months) expect(month.count).toBeGreaterThanOrEqual(3);
    }
  });

  it('ders rehberi: ilk üç seçmeli beş mezun işaretiyle görünür, dördüncü (iki işaret) gizli kalır', async () => {
    const guide = await listCourseGuide(db, viewer, { elective: true });
    const marked = guide.filter((course) => course.count !== null);
    expect(marked.map((c) => c.count)).toEqual([5, 5, 5]);
    expect(guide.filter((course) => course.count === null).length).toBeGreaterThan(0);
  });

  it('şirket sayfası: yazarlı deneyimler, 3 mezunluk çalışan hücresi ve dönem kesiti görünür; 3 altı hücre gizli; e-posta yok', async () => {
    const found = await searchCompanies({ db }, viewer, 'Örnek');
    const names = found.companies.map((c) => c.name);
    expect(names).toEqual(
      expect.arrayContaining(
        ['Örnek Yazılım A.Ş.', 'Örnek Finans Teknolojileri'].map((name) =>
          seedCompanyName(name, scope),
        ),
      ),
    );
    const software = found.companies.find((c) => c.id === COMPANIES[0])!;
    const detail = await getCompany({ db }, viewer, software.slug);
    expect(detail.name).toBe(seedCompanyName('Örnek Yazılım A.Ş.', scope));
    expect(detail.experiences.length).toBeGreaterThanOrEqual(3);
    expect(detail.alumni).toEqual({ current: 3, former: null }); // geçmiş çalışan 2 kişi: 3'ün altı gizli
    expect(detail.periods.map((p) => p.season)).toContain('SUMMER');
    const finance = found.companies.find((c) => c.id === COMPANIES[1])!;
    expect((await getCompany({ db }, viewer, finance.slug)).alumni).toEqual({
      current: 3,
      former: null,
    });
    expect(JSON.stringify(detail)).not.toContain('@test.mezunportal.local');
  });
});
