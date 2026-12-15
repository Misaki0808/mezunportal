import 'server-only';
import { mentorRatings } from './feedback-summary';
import { photoSources } from './photo-presentation';

import {
  getMentorEntryPointsSchema,
  mentorCardSchema,
  mentorEntryPointsSchema,
  mentorPageSchema,
  similarMentorsSchema,
  suggestedMentorsSchema,
  SIMILAR_MENTORS_MAX,
  SUGGESTED_MENTORS_MAX,
  type EntryPointBlockReason,
  type MentorCard,
  type MentorEntryPoints,
  type MentorPage,
  type MentorType,
  type SearchMentorsFilter,
  type SimilarMentors,
  type SuggestedMentors,
} from '@/contracts/mentor-directory';
import type { Prisma, PrismaClient } from '@/generated/prisma/client';
import { MENTOR_FILTER_KEYS, resultBucketOf } from '@/contracts/metrics';
import { codedValidation } from '@/lib/errors';
import { matchingDirectoryText } from '../repositories/turkish-filters';

import type { Actor } from '../permissions/actor';
import { errorForDenyReason } from '../permissions/guards';
import { evaluateAccess } from '../rules/authorization';
import { normalizeName } from '../rules/dictionary';
import { monthRange } from '../rules/appointmentSlots';
import { computeMentorAvailability } from '../rules/mentorAvailability';
import { rankSimilar, scoreSimilarity, type PathItem, type PathSignals } from '../rules/similarity';
import { slotsByMentor, slotsOf, viewerBusyOf, type SlotMentor } from './appointment-slots';
import { contactableAmong, pendingContactTargets } from './contactRequest';
import { emitEvent, subjectFromActor, usedFilterKeys } from './event';
import { messageableAmong } from './messaging';
import { listedMentorUser } from './mentor-listing';
import { approvedCountsThisMonth, type ApprovedCounts } from './mentor-load';
import { viewerUniversityIds } from './search';
import { blockedRequestTargets, hasRequestBlock, withoutRequestBlock } from './request-block';

/**
 * Mentor dizini (P1-09). Görünür mentor: etkin `MentorProfile`; silinmemiş ve askıda olmayan hesap; kendi bölümünde
 * doğrulanmış etkin üyeliği olan; arayanla aynı üniversitede (K-07). Arayan kendisini göremez. Kapsam sunucuda
 * oturumdaki kullanıcıdan hesaplanır; süzgeçler yalnız daraltır. Kartta e-posta/telefon yoktur.
 */
export type MentorDirectoryDeps = {
  db: PrismaClient;
  now?: () => Date;
  /** Kapasite doluluğu kaynağı; P1-10 gerçek randevu sayımını bağlar. */
  approvedCounts?: ApprovedCounts;
};
const nowOf = (deps: MentorDirectoryDeps) => (deps.now ?? (() => new Date()))();
const countsOf = (deps: MentorDirectoryDeps): ApprovedCounts =>
  deps.approvedCounts ?? approvedCountsThisMonth;

/** Dizin taramasında en çok bu kadar aday işlenir (pilot ölçeği; sayfalama bellekte kapasiteyle birlikte yapılır). */
const SCAN_MAX = 500;
const SIMILAR_POOL_MAX = 200;
const SKILLS_ON_CARD = 5;
const ROLE_PRIORITY: Record<MentorType, number> = { ACADEMIC: 0, ALUMNI: 1, STUDENT: 2 };

function requireDirectoryAccess(actor: Actor) {
  const access = evaluateAccess(actor.facts, { action: 'directoryUse' });
  if (!access.allowed) throw errorForDenyReason(access.reason);
}

// ---------------------------------------------------------------------------------------------
// Görünürlük ve süzgeç
// ---------------------------------------------------------------------------------------------

/** Süresiz ya da süresi dolmamış askı hesabı dizinden düşürür (`accountStatusOf` ile aynı kural). */
export const notSuspended = (now: Date): Prisma.UserWhereInput => ({
  NOT: { banned: true, OR: [{ banExpires: null }, { banExpires: { gt: now } }] },
});

export function visibleMentorWhere(
  universityIds: string[],
  viewerId: string,
  filter: Partial<Omit<SearchMentorsFilter, 'q' | 'company' | 'title'>>,
  now: Date,
  skillAliases: readonly string[] = [],
): Prisma.MentorProfileWhereInput {
  const skill = filter.skill ? normalizeName(filter.skill, 'SKILL') : null;
  const skillNames = [
    ...new Set(
      [
        ...(skill ? [skill] : []),
        ...skillAliases.map((name) => normalizeName(name, 'SKILL')),
      ].filter(Boolean),
    ),
  ];
  const positionClauses: Prisma.PositionWhereInput[] = [];
  if (filter.sectorId) {
    positionClauses.push({
      OR: [{ sectorId: filter.sectorId }, { company: { sectorId: filter.sectorId } }],
    });
  }
  return {
    isActive: true,
    userId: filter.skill && !skill ? { in: [] } : { not: viewerId },
    ...(filter.meetingModes ? { meetingModes: { hasSome: filter.meetingModes } } : {}),
    user: {
      deletedAt: null,
      ...(filter.onlyAvailable ? withoutRequestBlock(viewerId) : {}),
      ...notSuspended(now),
      ...(skill
        ? {
            profile: { tags: { some: { tag: { kind: 'SKILL', slug: { in: skillNames } } } } },
          }
        : {}),
      memberships: {
        some: {
          endedAt: null,
          verificationStatus: 'VERIFIED',
          ...(filter.mentorTypes ? { role: { in: filter.mentorTypes } } : {}),
          department: { faculty: { universityId: { in: universityIds } } },
        },
      },
      // Şirket/unvan metni searchMentors içinde yalnız güncel pozisyonda aranır.
      AND: [
        listedMentorUser(now),
        ...positionClauses.map((clause) => ({ positions: { some: clause } })),
      ],
      // Yalnız ADLI deneyim: anonim deneyim mentoru hiçbir süzgeçte ele vermez.
      ...(filter.experienceTypes
        ? {
            experiences: {
              some: {
                status: 'PUBLISHED',
                isAnonymous: false,
                department: { faculty: { universityId: { in: universityIds } } },
                type: { in: filter.experienceTypes },
              },
            },
          }
        : {}),
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Kart
// ---------------------------------------------------------------------------------------------

const cardSelect = (universityIds: string[]) =>
  ({
    userId: true,
    monthlyCapacity: true,
    sessionMinutes: true,
    meetingModes: true,
    pausedUntil: true,
    cvReviewEnabled: true,
    user: {
      select: {
        name: true,
        memberships: {
          where: {
            endedAt: null,
            verificationStatus: 'VERIFIED',
            department: { faculty: { universityId: { in: universityIds } } },
          },
          select: { role: true, graduationYear: true, department: { select: { name: true } } },
        },
        profile: {
          select: {
            headline: true,
            tags: {
              select: { tag: { select: { kind: true, slug: true, label: true } } },
              orderBy: [{ createdAt: 'asc' }, { tagId: 'asc' }],
            },
          },
        },
        positions: {
          select: {
            isCurrent: true,
            startYear: true,
            endYear: true,
            companyRaw: true,
            titleRaw: true,
            sector: { select: { name: true } },
            company: { select: { sector: { select: { name: true } } } },
          },
        },
      },
    },
  }) satisfies Prisma.MentorProfileSelect;
type CardRow = Prisma.MentorProfileGetPayload<{ select: ReturnType<typeof cardSelect> }>;

/** Güncel pozisyon; yoksa en son biten/başlayan. */
function representative<
  T extends { isCurrent: boolean; startYear: number | null; endYear: number | null },
>(positions: readonly T[]): T | null {
  const rank = (position: T) => [
    position.isCurrent ? 1 : 0,
    position.endYear ?? Number.NEGATIVE_INFINITY,
    position.startYear ?? Number.NEGATIVE_INFINITY,
  ];
  let best: T | null = null;
  for (const position of positions) {
    if (best === null) best = position;
    else {
      const a = rank(position);
      const b = rank(best);
      for (let index = 0; index < a.length; index += 1) {
        if (a[index]! !== b[index]!) {
          if (a[index]! > b[index]!) best = position;
          break;
        }
      }
    }
  }
  return best;
}

function toCard(row: CardRow, used: number, now: Date, nextSlotAt: Date | null): MentorCard {
  const membership = [...row.user.memberships].sort(
    (a, b) => ROLE_PRIORITY[a.role] - ROLE_PRIORITY[b.role],
  )[0]!;
  const position = representative(row.user.positions);
  const availability = computeMentorAvailability({
    pausedUntil: row.pausedUntil,
    monthlyCapacity: row.monthlyCapacity,
    used,
    now,
  });
  const tags = row.user.profile?.tags ?? [];
  return mentorCardSchema.parse({
    userId: row.userId,
    displayName: row.user.name,
    headline: row.user.profile?.headline ?? null,
    mentorType: membership.role,
    departmentName: membership.department.name,
    graduationYear: membership.graduationYear,
    position: position ? { company: position.companyRaw, title: position.titleRaw } : null,
    sectorName: position?.sector?.name ?? position?.company?.sector?.name ?? null,
    topics: tags.filter((entry) => entry.tag.kind === 'INTEREST').map((entry) => entry.tag.slug),
    skills: tags
      .filter((entry) => entry.tag.kind === 'SKILL' && entry.tag.label)
      .slice(0, SKILLS_ON_CARD)
      .map((entry) => entry.tag.label as string),
    availability: {
      available: availability.available,
      reason: availability.reason,
      pausedUntil: availability.pausedUntil,
    },
    capacity: {
      monthly: availability.monthly,
      used: availability.used,
      remaining: availability.remaining,
    },
    sessionMinutes: row.sessionMinutes,
    meetingModes: row.meetingModes,
    nextSlotAt,
    cvReviewEnabled: row.cvReviewEnabled,
  });
}

/** İzleyicinin bu mentorlarda yanıt bekleyen (süresi dolmamış) talebi: mentor kimliği → talep kimliği. Tek sorgu. */
async function openRequestsOf(
  db: Pick<PrismaClient, 'appointment'>,
  viewerId: string,
  mentorIds: string[],
  now: Date,
): Promise<Map<string, string>> {
  const rows = await db.appointment.findMany({
    where: {
      menteeId: viewerId,
      mentorId: { in: mentorIds },
      status: 'REQUESTED',
      expiresAt: { gt: now },
    },
    select: { id: true, mentorId: true },
  });
  return new Map(rows.map((row) => [row.mentorId, row.id]));
}

/**
 * Mentor başına bakanın göreceği ilk açık saat (yoksa `null`); kendi randevuları dolu sayılır. Toplu: sorgu sayısı
 * mentor sayısıyla büyümez, ilk saat bulununca o mentorun takvim üretimi durur.
 */
async function nextSlotsOf(
  db: PrismaClient,
  viewerId: string,
  mentors: readonly SlotMentor[],
  now: Date,
  modes?: SearchMentorsFilter['meetingModes'],
): Promise<Map<string, Date | null>> {
  if (mentors.length === 0) return new Map();
  const viewerBusy = await viewerBusyOf(db, viewerId, now);
  const slots = await slotsByMentor(db, mentors, now, { viewerBusy, modes, limit: 1 });
  return new Map(
    mentors.map(({ userId }) => [userId, slots.get(userId)!.slots[0]?.startsAt ?? null]),
  );
}

async function loadCards(
  deps: MentorDirectoryDeps,
  viewerId: string,
  universityIds: string[],
  mentorIds: string[],
  now: Date,
  // Çağıranın bu istekte zaten hesapladıkları yeniden sorgulanmaz.
  known: { used?: Map<string, number>; nextSlots?: Map<string, Date | null> } = {},
): Promise<MentorCard[]> {
  if (mentorIds.length === 0) return [];
  const rows = await deps.db.mentorProfile.findMany({
    where: { userId: { in: mentorIds } },
    select: cardSelect(universityIds),
  });
  const used = known.used ?? (await countsOf(deps)(deps.db, mentorIds, now));
  const photos = await photoSources(deps.db, mentorIds, { universities: universityIds }, now);
  // "Mesaj gönder" yalnız bakan kişinin gerçekten yazabildiği mentorda görünür (profildeki kararla aynı).
  const [messageable, blockedTargets] = await Promise.all([
    messageableAmong(deps.db, viewerId, mentorIds, now),
    blockedRequestTargets(deps.db, viewerId, mentorIds),
  ]);
  const openRequests = await openRequestsOf(deps.db, viewerId, mentorIds, now);
  const contactable = await contactableAmong(deps.db, mentorIds);
  const contactPending = await pendingContactTargets(deps.db, viewerId, mentorIds);
  const ratings = await mentorRatings(deps.db, mentorIds);
  // Sayfadaki bütün mentorlar için tek toplu hesap (şirket sayfası bütün mentorları birlikte ister).
  const nextSlots = known.nextSlots ?? (await nextSlotsOf(deps.db, viewerId, rows, now));
  const byId = new Map(rows.map((row) => [row.userId, row]));
  // Yarışta görünürlüğü kaybeden (üyeliği kapanan vb.) mentor kartı düşer.
  return mentorIds.flatMap((id) => {
    const row = byId.get(id);
    const canRequest = !blockedTargets.has(id);
    return row && row.user.memberships.length > 0
      ? [
          {
            ...toCard(row, used.get(id) ?? 0, now, canRequest ? (nextSlots.get(id) ?? null) : null),
            acceptsMessages: canRequest && messageable.has(id),
            acceptsContactRequests: canRequest && contactable.has(id),
            contactRequestPending: contactPending.has(id),
            ...(openRequests.has(id) ? { openRequestId: openRequests.get(id)! } : {}),
            ...(ratings.has(id) ? { ratingSummary: ratings.get(id)! } : {}),
            ...(photos.has(id) ? { photoSrc: photos.get(id)! } : {}),
          },
        ]
      : [];
  });
}

// ---------------------------------------------------------------------------------------------
// Dizin
// ---------------------------------------------------------------------------------------------

/** Süzgeçlere uyan görünür mentorları (kapasite dahil) sayfalar. */
export async function searchMentors(
  deps: MentorDirectoryDeps,
  actor: Actor,
  filter: SearchMentorsFilter,
): Promise<MentorPage> {
  requireDirectoryAccess(actor);
  const now = nowOf(deps);
  const universityIds = await viewerUniversityIds(deps.db, actor);
  const requested = filter.skill ? normalizeName(filter.skill, 'SKILL') : '';
  const dictionarySkill = requested
    ? await deps.db.skill.findFirst({
        where: { OR: [{ normalizedName: requested }, { aliases: { has: requested } }] },
        select: { name: true, aliases: true },
      })
    : null;
  const effectiveFilter = requested
    ? { ...filter, skill: dictionarySkill?.name ?? filter.skill }
    : filter;
  const text = await matchingDirectoryText(deps.db, filter, universityIds);
  const candidates = await deps.db.mentorProfile.findMany({
    where: {
      AND: [
        visibleMentorWhere(
          universityIds,
          actor.userId,
          effectiveFilter,
          now,
          dictionarySkill
            ? [...dictionarySkill.aliases, dictionarySkill.name.slice(0, 80)]
            : undefined,
        ),
        {
          user: {
            ...(text.users ? { id: { in: text.users } } : {}),
            ...(text.positions
              ? { positions: { some: { isCurrent: true, id: { in: text.positions } } } }
              : {}),
          },
        },
      ],
    },
    select: {
      userId: true,
      monthlyCapacity: true,
      pausedUntil: true,
      sessionMinutes: true,
      meetingModes: true,
    },
    orderBy: [{ createdAt: 'desc' }, { userId: 'asc' }],
    take: SCAN_MAX,
  });

  let ids = candidates.map((candidate) => candidate.userId);
  let used: Map<string, number> | undefined;
  let nextSlots: Map<string, Date | null> | undefined;
  if (filter.onlyAvailable) {
    // Kapasite doluluğu veritabanı süzgecinde yoktur: tüm adaylar için sayılır, dolu olan düşer.
    used = await countsOf(deps)(deps.db, ids, now);
    const usedCounts = used;
    const available = candidates.filter(
      (candidate) =>
        computeMentorAvailability({
          pausedUntil: candidate.pausedUntil,
          monthlyCapacity: candidate.monthlyCapacity,
          used: usedCounts.get(candidate.userId) ?? 0,
          now,
        }).available,
    );
    // Toplam ve sayfalama, kartta görünecek ilk açık saatten sonra belirlenir. Biçim de süzülüyorsa saat o biçimde
    // açık olmalı: profildeki biçim yetmez, müsaitlik kuralı tek biçimle sınırlı olabilir.
    const first = await nextSlotsOf(deps.db, actor.userId, available, now, filter.meetingModes);
    nextSlots = first;
    ids = available.flatMap(({ userId }) => (first.get(userId) ? [userId] : []));
  }
  const start = (filter.page - 1) * filter.pageSize;
  const pageIds = ids.slice(start, start + filter.pageSize);
  const items = await loadCards(deps, actor.userId, universityIds, pageIds, now, {
    used,
    nextSlots,
  });
  emitEvent(
    deps.db,
    actor.userId,
    {
      type: 'MENTOR_SEARCH',
      props: {
        filters: usedFilterKeys(filter, MENTOR_FILTER_KEYS),
        results: resultBucketOf(ids.length),
      },
    },
    subjectFromActor(actor),
  );
  return mentorPageSchema.parse({
    items,
    page: filter.page,
    pageSize: filter.pageSize,
    total: ids.length,
    hasMore: start + filter.pageSize < ids.length,
  });
}

// ---------------------------------------------------------------------------------------------
// Benzer yol izleyenler
// ---------------------------------------------------------------------------------------------

const item = (key: string, label: string = key): PathItem => ({ key, label });

type SignalSource = {
  profile: {
    tags: { tag: { kind: 'INTEREST' | 'SKILL' | 'GOAL'; slug: string; label: string | null } }[];
  } | null;
  positions: {
    sectorId: string | null;
    sector: { name: string } | null;
    company: { sectorId: string | null; sector: { name: string } | null } | null;
  }[];
  memberships: { department: { id: string; name: string } }[];
};

function signalsOf(source: SignalSource): PathSignals {
  const tags = source.profile?.tags ?? [];
  const sectors = new Map<string, string>();
  for (const position of source.positions) {
    const id = position.sectorId ?? position.company?.sectorId ?? null;
    const name = position.sector?.name ?? position.company?.sector?.name ?? null;
    if (id && name) sectors.set(id, name);
  }
  const departments = new Map(source.memberships.map((m) => [m.department.id, m.department.name]));
  return {
    sectors: [...sectors].map(([id, name]) => item(id, name)),
    interests: tags.filter((t) => t.tag.kind === 'INTEREST').map((t) => item(t.tag.slug)),
    skills: tags
      .filter((t) => t.tag.kind === 'SKILL' && t.tag.label)
      .map((t) => item(t.tag.slug, t.tag.label as string)),
    goals: tags.filter((t) => t.tag.kind === 'GOAL').map((t) => item(t.tag.slug)),
    departments: [...departments].map(([id, name]) => item(id, name)),
  };
}

const signalSelect = {
  profile: {
    select: { tags: { select: { tag: { select: { kind: true, slug: true, label: true } } } } },
  },
  positions: {
    select: {
      sectorId: true,
      sector: { select: { name: true } },
      company: { select: { sectorId: true, sector: { select: { name: true } } } },
    },
  },
} satisfies Prisma.UserSelect;

/**
 * Arayanın işaretleri ve görünür, MÜSAİT aday havuzu (dizinle aynı görünürlük): benzerlik ve ana sayfa önerisi ortak kullanır.
 */
async function availableCandidates(
  deps: MentorDirectoryDeps,
  actor: Actor,
  narrow: Prisma.MentorProfileWhereInput = {},
) {
  requireDirectoryAccess(actor);
  const now = nowOf(deps);
  const universityIds = await viewerUniversityIds(deps.db, actor);

  const viewer = await deps.db.user.findUniqueOrThrow({
    where: { id: actor.userId },
    select: {
      ...signalSelect,
      memberships: {
        where: { endedAt: null, verificationStatus: 'VERIFIED' },
        select: { department: { select: { id: true, name: true } } },
      },
    },
  });
  const viewerSignals = signalsOf(viewer);

  const pool = await deps.db.mentorProfile.findMany({
    where: {
      AND: [visibleMentorWhere(universityIds, actor.userId, { onlyAvailable: true }, now), narrow],
    },
    select: {
      userId: true,
      monthlyCapacity: true,
      pausedUntil: true,
      sessionMinutes: true,
      meetingModes: true,
      user: {
        select: {
          ...signalSelect,
          memberships: {
            where: {
              endedAt: null,
              verificationStatus: 'VERIFIED',
              department: { faculty: { universityId: { in: universityIds } } },
            },
            select: { department: { select: { id: true, name: true } } },
          },
        },
      },
    },
    orderBy: [{ createdAt: 'desc' }, { userId: 'asc' }],
    take: SIMILAR_POOL_MAX,
  });
  const used = await countsOf(deps)(
    deps.db,
    pool.map((row) => row.userId),
    now,
  );
  const available = pool.filter(
    (row) =>
      row.user.memberships.length > 0 &&
      computeMentorAvailability({
        pausedUntil: row.pausedUntil,
        monthlyCapacity: row.monthlyCapacity,
        used: used.get(row.userId) ?? 0,
        now,
      }).available,
  );
  return {
    now,
    universityIds,
    viewerSignals,
    used,
    signals: available.map((row) => ({ id: row.userId, signals: signalsOf(row.user) })),
    pool: available,
  };
}

/**
 * En çok `SIMILAR_MENTORS_MAX` mentor, gerekçe etiketleriyle (`rules/similarity`). Aday havuzu görünür ve müsait
 * mentorlardır (dizinle aynı görünürlük); arayanın etiket/sektör/bölüm işaretleriyle örtüşenlerden yalnız arayanın
 * randevu formunda seçilebilir saati görünecek olanlar kalır.
 */
export async function getSimilarMentors(
  deps: MentorDirectoryDeps,
  actor: Actor,
): Promise<SimilarMentors> {
  const { now, universityIds, viewerSignals, used, signals, pool } = await availableCandidates(
    deps,
    actor,
    { user: { availabilityRules: { some: {} } } },
  );
  // Saat hesabı yalnız örtüşen adaylara yapılır; puan aday başına bağımsızdır, sıra ve kesme sonra gelir.
  const matching = signals.filter((row) => scoreSimilarity(viewerSignals, row.signals));
  const byId = new Map(pool.map((row) => [row.userId, row]));
  const nextSlots = await nextSlotsOf(
    deps.db,
    actor.userId,
    matching.map((row) => byId.get(row.id)!),
    now,
  );
  const ranked = rankSimilar(
    viewerSignals,
    matching.filter((row) => nextSlots.get(row.id)),
    SIMILAR_MENTORS_MAX,
  );
  const cards = new Map(
    (
      await loadCards(
        deps,
        actor.userId,
        universityIds,
        ranked.map((match) => match.id),
        now,
        { used, nextSlots },
      )
    ).map((card) => [card.userId, card]),
  );
  return similarMentorsSchema.parse({
    items: ranked.flatMap((match) => {
      const mentor = cards.get(match.id);
      return mentor ? [{ mentor, reasons: match.reasons }] : [];
    }),
  });
}

/** Ana sayfa önerisinde saat hesabı en çok bu kadar aday için yapılır: sorgu sayısının üst sınırı. */
const SUGGESTION_CHECK_MAX = 10;

/**
 * Ana sayfa "Bir mentorla konuş" (kart 618): önce benzer mentorlar, kalan yer diğer müsait mentorlarla dolar; profil işareti
 * olmayan öğrenci de boş kart görmez. Yalnız randevu formunda ŞU AN seçilebilir saati olan mentor gelir (aynı kural,
 * `slotsOf`). Zaten yanıt bekleyen isteğin olan mentor ve iki yönden biri mesaj engeli koyduysa o kişi önerilmez; engel
 * dizin ve randevu kurallarını değiştirmez. Dizin araması değildir: ölçüm olayı yazmaz.
 */
export async function getSuggestedMentors(
  deps: MentorDirectoryDeps,
  actor: Actor,
): Promise<SuggestedMentors> {
  const { now, universityIds, viewerSignals, used, signals, pool } = await availableCandidates(
    deps,
    actor,
    {
      user: {
        availabilityRules: { some: {} },
        mentorAppointments: { none: { menteeId: actor.userId, status: 'REQUESTED' } },
        blocksGiven: { none: { blockedId: actor.userId } },
        blocksReceived: { none: { blockerId: actor.userId } },
      },
    },
  );
  const similar = rankSimilar(viewerSignals, signals, SUGGESTION_CHECK_MAX).map((m) => m.id);
  const others = signals.map((row) => row.id).filter((id) => !similar.includes(id));
  const byId = new Map(pool.map((row) => [row.userId, row]));
  const viewerBusy = await viewerBusyOf(deps.db, actor.userId, now);
  const ids: string[] = [];
  const nextSlots = new Map<string, Date>();
  for (const id of [...similar, ...others].slice(0, SUGGESTION_CHECK_MAX)) {
    const first = (await slotsOf(deps.db, byId.get(id)!, now, { viewerBusy })).slots[0];
    if (first) {
      ids.push(id);
      nextSlots.set(id, first.startsAt);
    }
    if (ids.length === SUGGESTED_MENTORS_MAX) break;
  }
  const cards = new Map(
    (await loadCards(deps, actor.userId, universityIds, ids, now, { used, nextSlots })).map(
      (card) => [card.userId, card],
    ),
  );
  return suggestedMentorsSchema.parse({ items: ids.flatMap((id) => cards.get(id) ?? []) });
}

// ---------------------------------------------------------------------------------------------
// Profilden giriş noktaları
// ---------------------------------------------------------------------------------------------

/**
 * Hedef profil için randevu / CV incelemesi / iletişim talebi uygunluğu ve dizindeki kamusal müsaitlik. Talebi
 * oluşturan eylemler kendi kartlarındadır. Görünür mentor değilse (olmayan, askıda, başka üniversite, mentor
 * değil) üç bayrak da `NOT_MENTOR`: varlık ayrımı yapılmaz. İletişim talebi görünür her üyeye açıktır (mentor olması
 * gerekmez).
 */
export async function getMentorEntryPoints(
  deps: MentorDirectoryDeps,
  actor: Actor,
  input: unknown,
): Promise<MentorEntryPoints> {
  requireDirectoryAccess(actor);
  const parsed = getMentorEntryPointsSchema.safeParse(input);
  if (!parsed.success) throw codedValidation('VALIDATION_INVALID');
  const targetId = parsed.data.userId;
  const now = nowOf(deps);
  const blocked = (reason: EntryPointBlockReason) => ({ available: false, reason });
  const open = { available: true, reason: null };

  if (targetId === actor.userId) {
    return mentorEntryPointsSchema.parse({
      appointment: blocked('SELF'),
      cvReview: blocked('SELF'),
      contact: blocked('SELF'),
    });
  }
  const universityIds = await viewerUniversityIds(deps.db, actor);
  const visibleMember = await deps.db.user.count({
    where: {
      id: targetId,
      deletedAt: null,
      ...notSuspended(now),
      memberships: {
        some: {
          endedAt: null,
          verificationStatus: 'VERIFIED',
          department: { faculty: { universityId: { in: universityIds } } },
        },
      },
    },
  });
  if (visibleMember === 0 || (await hasRequestBlock(deps.db, actor.userId, targetId))) {
    return mentorEntryPointsSchema.parse({
      appointment: blocked('NOT_MENTOR'),
      cvReview: blocked('NOT_MENTOR'),
      contact: blocked('NOT_MENTOR'),
    });
  }
  const mentor = await deps.db.mentorProfile.findFirst({
    where: { ...visibleMentorWhere(universityIds, actor.userId, {}, now), userId: targetId },
    select: {
      userId: true,
      monthlyCapacity: true,
      sessionMinutes: true,
      meetingModes: true,
      pausedUntil: true,
      cvReviewEnabled: true,
      cvReviewMonthlyLimit: true,
    },
  });
  if (!mentor) {
    return mentorEntryPointsSchema.parse({
      appointment: blocked('NOT_MENTOR'),
      cvReview: blocked('NOT_MENTOR'),
      contact: open,
    });
  }
  const { from, to } = monthRange(now);
  const reviewCount = await deps.db.cvReviewRequest.count({
    where: { mentorId: targetId, createdAt: { gte: from, lt: to } },
  });
  emitEvent(deps.db, actor.userId, { type: 'MENTOR_VIEWED', props: {} }, subjectFromActor(actor));
  const used = (await countsOf(deps)(deps.db, [targetId], now)).get(targetId) ?? 0;
  const availability = computeMentorAvailability({
    pausedUntil: mentor.pausedUntil,
    monthlyCapacity: mentor.monthlyCapacity,
    used,
    now,
  });
  const ratingSummary = (await mentorRatings(deps.db, [targetId])).get(targetId) ?? null;
  // Randevu girişi yalnız formda seçilebilecek bir saat varsa açıktır: form boş açılmasın.
  const nextSlotAt = availability.available
    ? (
        await slotsOf(deps.db, mentor, now, {
          viewerBusy: await viewerBusyOf(deps.db, actor.userId, now),
        })
      ).slots[0]?.startsAt
    : undefined;
  const openRequestId = (await openRequestsOf(deps.db, actor.userId, [targetId], now)).get(
    targetId,
  );
  return mentorEntryPointsSchema.parse({
    ...(openRequestId ? { openRequestId } : {}),
    ...(ratingSummary ? { ratingSummary } : {}),
    availability: {
      available: availability.available,
      reason: availability.reason,
      pausedUntil: availability.pausedUntil,
    },
    ...(nextSlotAt ? { nextSlotAt } : {}),
    appointment: nextSlotAt
      ? open
      : blocked(availability.available ? 'NO_OPEN_SLOT' : availability.reason!),
    cvReview:
      !mentor.cvReviewEnabled || mentor.cvReviewMonthlyLimit <= 0
        ? blocked('CV_REVIEW_DISABLED')
        : reviewCount >= mentor.cvReviewMonthlyLimit
          ? blocked('CV_REVIEW_MONTHLY_LIMIT')
          : open,
    contact: open,
  });
}

/** Şirket sayfası aynı görünürlük süzgecinden geçmiş kimlikler için mevcut dizin kartını yeniden kullanır. */
export async function loadCompanyMentorCards(
  db: Pick<PrismaClient, 'mentorProfile' | 'appointment' | 'availabilityRule'>,
  viewerId: string,
  universityIds: string[],
  mentorIds: string[],
  now: Date,
): Promise<MentorCard[]> {
  return loadCards({ db: db as PrismaClient }, viewerId, universityIds, mentorIds, now);
}
