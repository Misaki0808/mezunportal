import 'server-only';
import type { ConsentDocument, RecordConsentsInput } from '@/contracts/privacy';
import type { Prisma } from '@/generated/prisma/client';

/** Eski eşit zamanlı satırlarda geri alma kararı önceliklidir. */
export const latestConsentOrder: Prisma.ConsentOrderByWithRelationInput[] = [
  { createdAt: 'desc' },
  { granted: 'asc' },
  { id: 'desc' },
];

export function readConsentRecords(db: Pick<Prisma.TransactionClient, 'consent'>, userId: string) {
  return db.consent.findMany({
    where: { userId },
    select: { documentType: true, version: true, granted: true, createdAt: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
}

/** Read Committed işleminde kullanıcı kilidi alındıktan sonra çağrılır. Her belge için
 * sonraki zaman, işlem başlangıcından bağımsız olarak son kaydı kesin olarak geçer. */
export async function appendConsentDecisions(
  tx: Pick<Prisma.TransactionClient, '$queryRaw' | 'consent'>,
  userId: string,
  decisions: readonly RecordConsentsInput['decisions'][number][],
): Promise<void> {
  if (decisions.length === 0) return;
  const documents = [...new Set(decisions.map((decision) => decision.documentType))];
  const rows = await tx.$queryRaw<{ documentType: ConsentDocument; decidedAt: Date }[]>`
    SELECT document.kind AS "documentType",
      GREATEST(
        (statement_timestamp() AT TIME ZONE 'UTC')::timestamp(3),
        latest."createdAt" + INTERVAL '1 millisecond'
      ) AS "decidedAt"
    FROM unnest(${documents}::text[]) AS document(kind)
    LEFT JOIN LATERAL (
      SELECT "createdAt" FROM "Consent"
      WHERE "userId"=${userId} AND "documentType"=document.kind::"ConsentDocument"
      ORDER BY "createdAt" DESC LIMIT 1
    ) AS latest ON true`;
  const nextTimes = new Map(rows.map((row) => [row.documentType, row.decidedAt]));
  await tx.consent.createMany({
    data: decisions.map((decision) => {
      const createdAt = nextTimes.get(decision.documentType);
      if (!createdAt) throw new Error('CONSENT_CLOCK_UNAVAILABLE');
      nextTimes.set(decision.documentType, new Date(createdAt.getTime() + 1));
      return { ...decision, userId, createdAt };
    }),
  });
}
