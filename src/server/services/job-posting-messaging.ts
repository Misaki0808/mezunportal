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
  return db.$transaction(
    async (tx) => {
      // İlk okumadan sonra geri alınmış onay geçersizdir. SHARE kilidi, kimlik üretilirken
      // durumun güncellenmesini de bekletir (KEY SHARE, durum güncellemesini engellemez).
      const [current] = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "ContactRequest"
        WHERE "id" = ${approved.id} AND "requesterId" = ${userId}
          AND "targetId" = ${author.authorId} AND "jobPostingId" = ${postingId}
          AND "source" = 'JOB_POSTING' AND "status" = 'APPROVED'
        FOR SHARE`;
      if (!current) return null;
      const target = await getMessageTarget(tx, userId, { targetUserId: author.authorId }, now);
      return target.mode === 'UNAVAILABLE' ? null : target.target;
    },
    { timeout: 20_000, maxWait: 10_000 },
  );
}
