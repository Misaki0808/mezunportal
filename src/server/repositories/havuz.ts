import 'server-only';
import { Prisma, type PrismaClient } from '@/generated/prisma/client';
import { FUZZY_MIN_LENGTH, tokensOf } from './search';
import type { SearchHavuzInput } from '@/contracts/havuz';

type Reader = Pick<PrismaClient, '$queryRaw'>;
/** Parametreli tam metin + trigram; üniversite ve yayın kapsamı SQL'de, gösterilecek satırlarda tekrar denetlenir. */
export async function havuzQuestionIds(
  db: Reader,
  userId: string,
  universityIds: readonly string[],
  filter: Required<Pick<SearchHavuzInput, 'page' | 'sort'>> & SearchHavuzInput,
) {
  if (!universityIds.length) return { ids: [], total: 0 };
  const terms = tokensOf(filter.q);
  const conditions: Prisma.Sql[] = [
    Prisma.sql`f."universityId" = ANY(${[...universityIds]}::text[])`,
    Prisma.sql`(q."status" = 'PUBLISHED' OR (q."authorId" = ${userId} AND q."status" IN ('WAITING', 'REVIEW', 'REJECTED')))`,
  ];
  if (filter.category) conditions.push(Prisma.sql`q."category"::text = ${filter.category}`);
  if (filter.departmentId)
    conditions.push(
      Prisma.sql`NOT q."isArchive" AND q."departmentIdAtWrite" = ${filter.departmentId}`,
    );
  if (filter.q?.trim() && !terms.length) conditions.push(Prisma.sql`FALSE`);
  for (const term of terms) {
    const fuzzy =
      term.length >= FUZZY_MIN_LENGTH
        ? Prisma.sql` OR tr_ascii(${term}) <% q."searchKeys"`
        : Prisma.empty;
    conditions.push(
      Prisma.sql`(numnode(plainto_tsquery('turkish', tr_lower(${term}))) = 0 OR q."searchVector" @@ plainto_tsquery('turkish', tr_lower(${term})) OR q."searchVector" @@ plainto_tsquery('simple', tr_ascii(${term})) ${fuzzy})`,
    );
  }
  const where = Prisma.join(conditions, ' AND ');
  const order =
    filter.sort === 'POPULAR'
      ? Prisma.sql`(SELECT count(*) FROM "HavuzInterest" i WHERE i."questionId" = q."id") DESC, q."createdAt" DESC, q."id" DESC`
      : Prisma.sql`q."createdAt" DESC, q."id" DESC`;
  const from = Prisma.sql`FROM "HavuzQuestion" q JOIN "Department" d ON d."id" = q."departmentIdAtWrite" JOIN "Faculty" f ON f."id" = d."facultyId"`;
  const offset = (filter.page - 1) * 20;
  const rows = await db.$queryRaw<{ id: string; total: bigint }[]>(
    Prisma.sql`SELECT q."id", count(*) OVER() AS total ${from} WHERE ${where} ORDER BY ${order} LIMIT 20 OFFSET ${offset}`,
  );
  if (rows.length) return { ids: rows.map((row) => row.id), total: Number(rows[0]!.total) };
  if (!offset) return { ids: [], total: 0 };
  const count = await db.$queryRaw<{ total: bigint }[]>(
    Prisma.sql`SELECT count(*) AS total ${from} WHERE ${where}`,
  );
  return { ids: [], total: Number(count[0]?.total ?? 0) };
}
