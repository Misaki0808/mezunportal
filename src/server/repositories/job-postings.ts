import 'server-only';

import { JOB_POSTING_INTEREST_INBOX_KIND } from '@/contracts/inbox';
import { notificationEnabled } from '@/contracts/notifications';
import { CURRENT_CONSENT_VERSIONS, REQUIRED_CONSENT_DOCUMENTS } from '@/contracts/privacy';
import { Prisma, type PrismaClient } from '@/generated/prisma/client';

import { FUZZY_MIN_LENGTH, WORD_SIMILARITY_THRESHOLD, tokensOf } from './search';
import { turkishCollate } from './turkish-collation';
import { addDays, istanbulDay } from '../rules/jobPosting';
import { COMPANY_BLOCKED_EMAIL_DOMAINS } from '../rules/company-account';

/**
 * İlan arama deposu — HAM SQL YALNIZ BURADADIR (docs/architecture.md "Arama"). Deneyim/SSS aramasıyla aynı Türkçe tam metin
 * (`searchVector`) + `pg_trgm` (`searchKeys`) düzeni. Güvenlik ilkeleri:
 *  - Yalnız arayanın doğrulanmış üniversitelerindeki bölümlerde yazılmış, YAYINDA ve süresi dolmamış (son gün ≥ bugün) ilan (K-07).
 *  - Çıktı sütunları okuyucu kartı/detayı içindir: yazar adı/e-postası HİÇ okunmaz; yazar yalnız rol türü için ve
 *    `CONTACT_REQUEST` ilanında iletişim talebi bağlantısı için (`authorId`) alınır.
 *  - `applyUrl` yalnız `URL` yöntemli ilanda döner; kullanıcı girdisi yalnız bağlı parametredir; sorgu metni loglanmaz.
 */

export type JobPostingRow = {
  id: string;
  kind: 'INTERNSHIP' | 'JOB' | 'PROJECT';
  title: string;
  organizationName: string | null;
  companyId: string | null;
  location: string | null;
  isRemote: boolean;
  deadlineOn: string;
  applyMethod: 'URL' | 'CONTACT_REQUEST';
  publishedAt: Date;
  authorKind: 'ALUMNI' | 'ACADEMIC' | 'STUDENT' | 'COMPANY';
  sourceHost: string | null;
  targetDepartments: { id: string; name: string }[];
};
export type JobPostingDetailRow = JobPostingRow & {
  description: string;
  applyUrl: string | null;
  authorId: string | null;
};

const FROM = Prisma.sql`FROM "JobPosting" i
  JOIN "Department" d ON d."id" = i."departmentIdAtWrite"
  JOIN "Faculty" f ON f."id" = d."facultyId"`;

const CARD_COLUMNS = Prisma.sql`i."id", i."kind", i."title", i."organizationName", i."companyId", i."location", i."isRemote",
  to_char(i."deadlineOn", 'YYYY-MM-DD') AS "deadlineOn", i."applyMethod", i."publishedAt",
  CASE WHEN i."companyAccountId" IS NOT NULL THEN 'COMPANY' ELSE COALESCE((SELECT m."role"::text FROM "Membership" m
    WHERE m."userId" = i."authorId" AND m."endedAt" IS NULL AND m."verificationStatus" = 'VERIFIED'
      AND m."role" IN ('ALUMNI', 'ACADEMIC', 'STUDENT')
    ORDER BY (m."departmentId" = i."departmentIdAtWrite") DESC,
      CASE m."role" WHEN 'ACADEMIC' THEN 0 WHEN 'ALUMNI' THEN 1 ELSE 2 END LIMIT 1), 'ALUMNI') END AS "authorKind",
  CASE WHEN i."applyMethod" = 'URL' THEN regexp_replace(substring(i."applyUrl" from '^https://([^/:?#]+)'), '^www[.]', '') END AS "sourceHost",
  COALESCE((SELECT json_agg(json_build_object('id', t."departmentId", 'name', td."name") ORDER BY td."name", t."departmentId")
    FROM "JobPostingDepartment" t JOIN "Department" td ON td."id" = t."departmentId"
    WHERE t."postingId" = i."id"), '[]'::json) AS "targetDepartments"`;

/** Okuyucuya açık ilan koşulu: yayında, süresi dolmamış, arayanın üniversitelerinde. */
/** Bütün ilan okuma ve eşleşme yüzeylerinin paylaştığı sunucu görünürlük kapısı. */
function visiblePostingWhere(today: string, now: Date): Prisma.Sql[] {
  return [
    Prisma.sql`i."status" = 'PUBLISHED'`,
    Prisma.sql`i."deadlineOn" >= ${today}::date`,
    ...eligiblePostingWhere(now),
  ];
}

function eligiblePostingWhere(now: Date): Prisma.Sql[] {
  return [
    // P2-14 (performans): ilişkili EXISTS/skaler alt sorgular yerine KÜME üyeliği. Anlamları aynıdır; fark, planlayıcının her ilan için
    // iç içe döngü kurmak yerine bir kez karma (hash) yarı birleştirme yapabilmesidir (1.000 yayında ilanda 1,2 sn → onlarca ms).
    Prisma.sql`i."authorId" IN (SELECT u."id" FROM "User" u WHERE u."deletedAt" IS NULL
      AND (NOT u."banned" OR (u."banExpires" IS NOT NULL AND u."banExpires" <= ${now})))`,
    // OFFSET 0: üyelikte aynı semantiği korur, planlayıcının büyük üyelik kümesini ilanlarla
    // gereksiz iç içe birleştirmek yerine kullanıcının indeksli üyeliğini aramasını sağlar.
    Prisma.sql`((i."companyAccountId" IS NULL AND EXISTS (SELECT 1 FROM "Membership" m
      WHERE m."userId" = i."authorId" AND m."departmentId" = i."departmentIdAtWrite"
        AND m."role" IN ('ALUMNI', 'ACADEMIC', 'STUDENT') AND m."verificationStatus" = 'VERIFIED'
        AND m."endedAt" IS NULL OFFSET 0)) OR
      (i."companyAccountId" IS NOT NULL AND i."applyMethod" = 'URL' AND EXISTS (
        SELECT 1 FROM "CompanyAccount" ca JOIN "User" cu ON cu."id" = ca."userId"
        WHERE ca."id" = i."companyAccountId" AND ca."status" = 'VERIFIED'
          AND ca."userId" = i."authorId" AND ca."departmentId" = i."departmentIdAtWrite"
          AND ca."companyId" = i."companyId" AND cu."emailVerified" = true
          AND NOT EXISTS (SELECT 1 FROM unnest(${[...COMPANY_BLOCKED_EMAIL_DOMAINS]}::text[]) blocked(domain)
            WHERE split_part(lower(cu."email"), '@', 2) = blocked.domain
              OR right(split_part(lower(cu."email"), '@', 2), length(blocked.domain) + 1) = '.' || blocked.domain)
      )))`,
    Prisma.sql`i."id" IN (SELECT jt."postingId" FROM "JobPostingDepartment" jt
      GROUP BY jt."postingId" HAVING count(*) BETWEEN 1 AND 10)`,
    Prisma.sql`NOT EXISTS (SELECT 1 FROM "JobPostingDepartment" jt
      JOIN "Department" target ON target."id" = jt."departmentId"
      JOIN "Faculty" target_faculty ON target_faculty."id" = target."facultyId"
      WHERE jt."postingId" = i."id" AND target_faculty."universityId" <> f."universityId")`,
  ];
}

/** İç servislere, verilen kimliklerden yalnız hâlâ görünenleri döndürür; okuyucu kapsamı çağıranda ayrıca doğrulanır. */
export async function visibleJobPostingIds(
  db: Pick<PrismaClient, '$queryRaw'>,
  ids: readonly string[],
  now: Date,
): Promise<string[]> {
  if (!ids.length) return [];
  const where = Prisma.join(
    [...visiblePostingWhere(istanbulDay(now), now), Prisma.sql`i."id" = ANY(${[...ids]}::text[])`],
    ' AND ',
  );
  const rows = await db.$queryRaw<{ id: string }[]>(
    Prisma.sql`SELECT i."id" ${FROM} WHERE ${where}`,
  );
  return rows.map((row) => row.id);
}

/**
 * İlan olayları yalnız kaydetmiş veya ilan üzerinden iletişim talebi açmış etkin üyeye gider.
 * Tür ve olay kimliği benzersizdir. Aynı İstanbul günündeki olayları ortak kutu tek satırda toplar.
 */
export async function notifyInterestedJobPostings(
  db: Pick<PrismaClient, '$executeRaw'>,
  now: Date = new Date(),
): Promise<number> {
  const today = istanbulDay(now);
  const due = addDays(today, 2);
  const recent = new Date(now.getTime() - 86_400_000);
  const kind = JOB_POSTING_INTEREST_INBOX_KIND;
  const preference = 'JOB_POSTING_INTEREST';
  const open = Prisma.join(visiblePostingWhere(today, now), ' AND ');
  const consent = Prisma.join(
    REQUIRED_CONSENT_DOCUMENTS.map(
      (document) => Prisma.sql`(
    SELECT c."granted" AND c."version" = ${CURRENT_CONSENT_VERSIONS[document]}
    FROM "Consent" c
    WHERE c."userId" = u."id" AND c."documentType" = ${document}::"ConsentDocument"
    ORDER BY c."createdAt" DESC, c."granted" ASC, c."id" DESC
    LIMIT 1
  ) IS TRUE`,
    ),
    ' AND ',
  );

  return db.$executeRaw`
    WITH events AS (
      SELECT i."id", f."universityId", 'deadline:' || i."id" AS "refId", ${now}::timestamp AS "at"
      ${FROM}
      WHERE i."deadlineOn" = ${due}::date AND ${open}
      UNION ALL
      SELECT i."id", f."universityId", 'closed:' || i."id", i."endedAt"
      ${FROM}
      WHERE i."status" IN ('CLOSED', 'EXPIRED') AND i."publishedAt" IS NOT NULL
        AND i."endedAt" > ${recent} AND i."endedAt" <= ${now}
    ), interested AS (
      SELECT s."userId", e."universityId", e."refId", e."at"
      FROM events e JOIN "SavedJobPosting" s ON s."jobPostingId" = e."id" AND s."createdAt" <= e."at"
      UNION
      SELECT r."requesterId", e."universityId", e."refId", e."at"
      FROM events e JOIN "ContactRequest" r ON r."jobPostingId" = e."id" AND r."createdAt" <= e."at"
      WHERE r."source" = 'JOB_POSTING' AND r."requesterCompanyId" IS NULL
    )
    INSERT INTO "InAppNotification" ("id", "userId", "kind", "refId", "key", "createdAt")
    SELECT gen_random_uuid()::text, u."id", ${kind}, i."refId",
      ${kind} || ':' || i."refId" || ':' || u."id", i."at"
    FROM interested i
    JOIN "User" u ON u."id" = i."userId"
    LEFT JOIN "NotificationPreference" p
      ON p."userId" = u."id" AND p."type" = ${preference}::"NotificationType"
    WHERE u."deletedAt" IS NULL
      AND (NOT u."banned" OR u."banExpires" <= ${now})
      AND COALESCE(p."enabled", ${notificationEnabled(preference)})
      AND EXISTS (
        SELECT 1 FROM "Membership" m
        JOIN "Department" d ON d."id" = m."departmentId"
        JOIN "Faculty" f ON f."id" = d."facultyId"
        WHERE m."userId" = u."id" AND m."endedAt" IS NULL
          AND m."verificationStatus" = 'VERIFIED' AND f."universityId" = i."universityId"
      )
      AND ${consent}
    ORDER BY u."id"
    FOR SHARE OF u
    ON CONFLICT ("key") DO NOTHING`;
}
function visible(universityIds: readonly string[], today: string, now: Date): Prisma.Sql[] {
  return [
    ...visiblePostingWhere(today, now),
    Prisma.sql`f."universityId" = ANY(${[...universityIds]}::text[])`,
  ];
}

export type JobSearchQuery = {
  universityIds: readonly string[];
  /** İstanbul bugünü `YYYY-MM-DD`. */
  today: string;
  now: Date;
  q?: string;
  departmentId?: string;
  kind?: 'INTERNSHIP' | 'JOB' | 'PROJECT';
  /** Bölüm (sekme): kişisel = iletişim talebi, dışarıdan = bağlantı. Verilmezse kişisel; yalnız dışarıdan ilan varsa dışarıdan. */
  section?: 'PERSONAL' | 'EXTERNAL';
  sectorId?: string;
  companyId?: string;
  /** Sözlüğe bağlı olmayan kurum adı (tam eşleşme; ASCII katlama). `companyId` ile birlikte kullanılmaz. */
  organizationName?: string;
  /** Konum metni (içerir; ASCII katlama). */
  location?: string;
  remote?: boolean;
  withinDays?: number;
  page: number;
  pageSize: number;
};

const SECTION_METHOD = { PERSONAL: 'CONTACT_REQUEST', EXTERNAL: 'URL' } as const;

export type JobSearchResult = {
  rows: JobPostingRow[];
  total: number;
  /** Gösterilen bölüm (istenmediyse seçilen). */
  section: 'PERSONAL' | 'EXTERNAL';
  /** Bölüm süzgeci HARİÇ aynı arama ve süzgeçlerle iki bölümün sayıları. */
  counts: { personal: number; external: number };
};

export async function searchJobPostingRows(
  db: Pick<PrismaClient, '$transaction'>,
  query: JobSearchQuery,
): Promise<JobSearchResult> {
  if (query.universityIds.length === 0)
    return {
      rows: [],
      total: 0,
      section: query.section ?? 'PERSONAL',
      counts: { personal: 0, external: 0 },
    };
  const tokens = tokensOf(query.q);
  const hasText = tokens.length > 0;
  // Metin verildi ama harf/rakam içermiyor: hiçbir şeyle eşleşmez (süzgeç sessizce düşmez).
  const emptyText = query.q !== undefined && query.q.trim() !== '' && !hasText;
  const conditions = visible(query.universityIds, query.today, query.now);
  if (emptyText) conditions.push(Prisma.sql`FALSE`);
  if (query.departmentId)
    conditions.push(
      Prisma.sql`EXISTS (SELECT 1 FROM "JobPostingDepartment" t WHERE t."postingId" = i."id" AND t."departmentId" = ${query.departmentId})`,
    );
  if (query.kind) conditions.push(Prisma.sql`i."kind" = ${query.kind}::"JobPostingKind"`);
  if (query.sectorId)
    conditions.push(
      Prisma.sql`EXISTS (SELECT 1 FROM "Company" c WHERE c."id" = i."companyId" AND c."sectorId" = ${query.sectorId})`,
    );
  if (query.companyId) conditions.push(Prisma.sql`i."companyId" = ${query.companyId}`);
  if (query.organizationName)
    conditions.push(
      Prisma.sql`i."companyId" IS NULL AND tr_ascii(i."organizationName") = tr_ascii(${query.organizationName})`,
    );
  if (query.location)
    conditions.push(
      Prisma.sql`strpos(tr_ascii(coalesce(i."location", '')), tr_ascii(${query.location})) > 0`,
    );
  if (query.remote !== undefined) conditions.push(Prisma.sql`i."isRemote" = ${query.remote}`);
  if (query.withinDays !== undefined)
    conditions.push(
      Prisma.sql`i."deadlineOn" <= (${query.today}::date + ${query.withinDays}::int)`,
    );
  const rankQuery = hasText
    ? Prisma.join(
        tokens.map(
          (token) =>
            Prisma.sql`(plainto_tsquery('turkish', tr_lower(${token})) || plainto_tsquery('simple', tr_ascii(${token})))`,
        ),
        ' || ',
      )
    : Prisma.empty;
  tokens.forEach((token) => {
    const turkish = Prisma.sql`plainto_tsquery('turkish', tr_lower(${token}))`;
    const simple = Prisma.sql`plainto_tsquery('simple', tr_ascii(${token}))`;
    const fuzzy =
      token.length >= FUZZY_MIN_LENGTH
        ? Prisma.sql` OR tr_ascii(${token}) <% i."searchKeys"`
        : Prisma.empty;
    conditions.push(
      Prisma.sql`(numnode(${turkish}) = 0 OR i."searchVector" @@ ${turkish} OR i."searchVector" @@ ${simple}${fuzzy})`,
    );
  });
  const whereWithoutSection = Prisma.join(conditions, ' AND ');
  const rank = hasText
    ? Prisma.sql`(ts_rank_cd(i."searchVector", ${rankQuery}) + word_similarity(tr_ascii(${tokens.join(' ')}), i."searchKeys")) DESC,`
    : Prisma.empty;
  const offset = (query.page - 1) * query.pageSize;
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('pg_trgm.word_similarity_threshold', ${WORD_SIMILARITY_THRESHOLD}, true)`;
    // Sekme sayıları: aynı arama ve süzgeçler, bölüm süzgeci olmadan (iki bölüm yan yana karşılaştırılabilsin).
    const sectionCounts = await tx.$queryRaw<{ personal: bigint; external: bigint }[]>(Prisma.sql`
      SELECT count(*) FILTER (WHERE i."applyMethod" = 'CONTACT_REQUEST') AS "personal",
             count(*) FILTER (WHERE i."applyMethod" = 'URL') AS "external"
      ${FROM} WHERE ${whereWithoutSection}`);
    const counts = {
      personal: Number(sectionCounts[0]?.personal ?? 0),
      external: Number(sectionCounts[0]?.external ?? 0),
    };
    // Boş sekme açılmaz: bölüm belirtilmediyse kişisel; kişiselde ilan yok ama dışarıdan var ise dışarıdan.
    const section =
      query.section ?? (counts.personal === 0 && counts.external > 0 ? 'EXTERNAL' : 'PERSONAL');
    const where = Prisma.join(
      [
        whereWithoutSection,
        Prisma.sql`i."applyMethod" = ${SECTION_METHOD[section]}::"JobApplyMethod"`,
      ],
      ' AND ',
    );
    const rows = await tx.$queryRaw<(JobPostingRow & { total: bigint })[]>(Prisma.sql`
      SELECT ${CARD_COLUMNS}, count(*) OVER() AS "total"
      ${FROM}
      WHERE ${where}
      ORDER BY ${rank} i."publishedAt" DESC, i."id" DESC
      LIMIT ${query.pageSize} OFFSET ${offset}`);
    let total = rows[0] ? Number(rows[0].total) : 0;
    if (rows.length === 0 && offset > 0) {
      const counted = await tx.$queryRaw<{ total: bigint }[]>(
        Prisma.sql`SELECT count(*) AS "total" ${FROM} WHERE ${where}`,
      );
      total = Number(counted[0]?.total ?? 0);
    }
    return {
      rows: rows.map(({ total: _total, ...row }) => {
        void _total;
        return row;
      }),
      total,
      section,
      counts,
    };
  });
}

export async function listSavedJobPostingRows(
  db: Pick<PrismaClient, '$queryRaw'>,
  input: {
    userId: string;
    universityIds: readonly string[];
    today: string;
    now: Date;
    page: number;
    pageSize: number;
    focusId?: string;
  },
): Promise<{ rows: (JobPostingRow & { closedOn: string | null })[]; total: number; page: number }> {
  const { userId, universityIds, today, now, page, pageSize, focusId } = input;
  if (!universityIds.length) return { rows: [], total: 0, page };
  const from = Prisma.sql`${FROM} JOIN "SavedJobPosting" s
    ON s."jobPostingId" = i."id" AND s."userId" = ${userId}`;
  const where = Prisma.join(
    [
      Prisma.sql`f."universityId" = ANY(${[...universityIds]}::text[])`,
      Prisma.sql`i."status" IN ('PUBLISHED', 'CLOSED', 'EXPIRED') AND i."publishedAt" IS NOT NULL`,
      ...eligiblePostingWhere(now),
    ],
    ' AND ',
  );
  const order = Prisma.sql`"closedOn" IS NOT NULL, "createdAt" DESC, "id" ASC`;
  // İşçi henüz EXPIRED yazmadıysa ilan İstanbul'da son başvuru gününün bitiminde kapanmış sayılır.
  const closedOn = Prisma.sql`CASE
    WHEN i."endedAt" IS NOT NULL THEN to_char(i."endedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD')
    WHEN i."deadlineOn" < ${today}::date THEN to_char(i."deadlineOn" + 1, 'YYYY-MM-DD')
  END`;
  const pageNumber = focusId
    ? Prisma.sql`COALESCE((
        SELECT ("position" - 1) / ${pageSize} + 1
        FROM (SELECT "id", "closedOn", row_number() OVER (ORDER BY ${order}) AS "position"
              FROM eligible) ranked
        WHERE "id" = ${focusId} AND "closedOn" IS NOT NULL
      ), ${page}::bigint)`
    : Prisma.sql`${page}::bigint`;
  const rows = await db.$queryRaw<
    (JobPostingRow & { closedOn: string | null; total: bigint; page: bigint })[]
  >`
    WITH eligible AS (
      SELECT i."id", s."createdAt", ${closedOn} AS "closedOn" ${from} WHERE ${where}
    ), location AS (SELECT ${pageNumber} AS "page"),
    hits AS (
      SELECT eligible.*, count(*) OVER () AS "total"
      FROM eligible ORDER BY ${order}
      LIMIT ${pageSize} OFFSET (((SELECT "page" FROM location) - 1) * ${pageSize})
    )
    SELECT ${CARD_COLUMNS}, hits."closedOn", hits."total", location."page"
    FROM hits JOIN "JobPosting" i ON i."id" = hits."id" CROSS JOIN location
    ORDER BY hits."closedOn" IS NOT NULL, hits."createdAt" DESC, hits."id" ASC`;
  if (rows[0]) return { rows, total: Number(rows[0].total), page: Number(rows[0].page) };
  if (page === 1) return { rows: [], total: 0, page };
  const count = await db.$queryRaw<
    { total: bigint }[]
  >`SELECT count(*) AS "total" ${from} WHERE ${where}`;
  return { rows: [], total: Number(count[0]?.total ?? 0), page };
}

/** Bir ilanı okuyucu görünürlüğüyle getirir (kapsam dışı, yayında olmayan ya da süresi dolmuş → `null`; varlık sızmaz). */
export async function findJobPostingRow(
  db: Pick<PrismaClient, '$queryRaw'>,
  input: { universityIds: readonly string[]; today: string; now: Date; id: string; lock?: boolean },
): Promise<JobPostingDetailRow | null> {
  if (input.universityIds.length === 0) return null;
  const where = Prisma.join(
    [...visible(input.universityIds, input.today, input.now), Prisma.sql`i."id" = ${input.id}`],
    ' AND ',
  );
  const rows = await db.$queryRaw<JobPostingDetailRow[]>(Prisma.sql`
    SELECT ${CARD_COLUMNS}, i."description", i."applyUrl", i."authorId" ${FROM} WHERE ${where}
    ${input.lock ? Prisma.sql`FOR SHARE OF i` : Prisma.empty}`);
  return rows[0] ?? null;
}

export type JobFilterOptionRows = {
  organizations: { key: string; companyId: string | null; name: string; count: number }[];
  departments: { id: string; name: string; count: number }[];
  locations: { name: string; count: number }[];
  remoteCount: number;
};

/**
 * Süzgeç seçenekleri: arayanın üniversitesindeki yayında ve süresi dolmamış ilanlardan türetilir (K-07). Kurumlar ve konumlar
 * ASCII katlamayla gruplanır ("İstanbul"/"istanbul" tek satır; gösterilen yazım en sık/ilk görülendir); en çok `limit` satır, en çok
 * ilanlı başta.
 */
export async function jobPostingFilterOptionRows(
  db: Pick<PrismaClient, '$queryRaw'>,
  input: { universityIds: readonly string[]; today: string; now: Date; limit: number },
): Promise<JobFilterOptionRows> {
  if (input.universityIds.length === 0)
    return { organizations: [], departments: [], locations: [], remoteCount: 0 };
  const where = Prisma.join(visible(input.universityIds, input.today, input.now), ' AND ');
  const collate = await turkishCollate(db);
  const [organizations, departments, locations, remote] = await Promise.all([
    // Satır = sözlük şirketi (companyId) YA DA sözlüğe bağlı olmayan, ASCII katlanmış ada göre gruplu serbest kurum.
    db.$queryRaw<{ companyId: string | null; name: string; count: bigint }[]>(Prisma.sql`
      SELECT i."companyId" AS "companyId", min(i."organizationName") AS "name", count(*) AS "count"
      ${FROM} WHERE ${where} AND i."organizationName" IS NOT NULL
      GROUP BY COALESCE(i."companyId", 'n:' || tr_ascii(i."organizationName")), i."companyId"
      ORDER BY count(*) DESC, min(i."organizationName") ${collate} ASC
      LIMIT ${input.limit}`),
    db.$queryRaw<{ id: string; name: string; count: bigint }[]>(Prisma.sql`
      SELECT td."id", td."name", count(*) AS "count"
      ${FROM}
      JOIN "JobPostingDepartment" t ON t."postingId" = i."id"
      JOIN "Department" td ON td."id" = t."departmentId"
      WHERE ${where}
      GROUP BY td."id", td."name"
      ORDER BY count(*) DESC, td."name" ${collate} ASC
      LIMIT ${input.limit}`),
    db.$queryRaw<{ name: string; count: bigint }[]>(Prisma.sql`
      SELECT min(i."location") AS "name", count(*) AS "count"
      ${FROM} WHERE ${where} AND i."location" IS NOT NULL
      GROUP BY tr_ascii(i."location")
      ORDER BY count(*) DESC, min(i."location") ${collate} ASC
      LIMIT ${input.limit}`),
    db.$queryRaw<{ count: bigint }[]>(
      Prisma.sql`SELECT count(*) AS "count" ${FROM} WHERE ${where} AND i."isRemote"`,
    ),
  ]);
  return {
    organizations: organizations.map((row) => ({
      ...row,
      key: row.companyId ?? row.name,
      count: Number(row.count),
    })),
    departments: departments.map((row) => ({ ...row, count: Number(row.count) })),
    locations: locations.map((row) => ({ ...row, count: Number(row.count) })),
    remoteCount: Number(remote[0]?.count ?? 0),
  };
}
