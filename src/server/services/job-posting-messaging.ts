import 'server-only';

import type { PrismaClient } from '@/generated/prisma/client';
import { resolveContactAuthor } from './job-postings';
import { getMessageTarget } from './messaging';

/** Kişisel ilanın kimliği yalnız aynı ilan kaynaklı D7 onayından sonra mesaj girişine taşınır. */
export async function getPostingMessageTarget(
  db: PrismaClient,
  userId: string,
  postingId: string,
  now = new Date(),
): Promise<{ userId: string; name: string } | null> {
  // Yetki, rıza, üniversite, yayın ve son tarih mevcut ilan kapısından geçer.
  const author = await resolveContactAuthor({ db, now: () => now }, userId, postingId);
  if (!author || author.authorId === userId) return null;
  const approved = await db.contactRequest.findFirst({
    where: {
      requesterId: userId,
      targetId: author.authorId,
      source: 'JOB_POSTING',
      jobPostingId: postingId,
      status: 'APPROVED',
    },
    select: { id: true },
  });
  if (!approved) return null;
  const target = await getMessageTarget(db, userId, { targetUserId: author.authorId }, now);
  return target.mode === 'UNAVAILABLE' ? null : target.target;
}
