import 'server-only';

import { Prisma, type PrismaClient } from '@/generated/prisma/client';

type BlockReader = Pick<PrismaClient, 'messageBlock'>;

export function withoutRequestBlock(viewerId: string): Prisma.UserWhereInput {
  return {
    blocksGiven: { none: { blockedId: viewerId } },
    blocksReceived: { none: { blockerId: viewerId } },
  };
}

export async function hasRequestBlock(db: BlockReader, viewerId: string, targetId: string) {
  const block = await db.messageBlock.findFirst({
    where: {
      OR: [
        { blockerId: viewerId, blockedId: targetId },
        { blockerId: targetId, blockedId: viewerId },
      ],
    },
    select: { blockerId: true },
  });
  return block !== null;
}

export async function blockedRequestTargets(
  db: BlockReader,
  viewerId: string,
  targetIds: string[],
): Promise<Set<string>> {
  if (targetIds.length === 0) return new Set();
  const blocks = await db.messageBlock.findMany({
    where: {
      OR: [
        { blockerId: viewerId, blockedId: { in: targetIds } },
        { blockerId: { in: targetIds }, blockedId: viewerId },
      ],
    },
    select: { blockerId: true, blockedId: true },
  });
  return new Set(blocks.map((row) => (row.blockerId === viewerId ? row.blockedId : row.blockerId)));
}

/** Match the exclusive User lock already used by blockUser. Hold both locks through the request and its outbox write. */
export async function lockRequestParticipants(
  tx: Prisma.TransactionClient,
  from: string,
  to: string,
) {
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" IN (${from}, ${to}) ORDER BY "id" FOR SHARE`;
}
