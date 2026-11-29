import 'server-only';

import type { Prisma } from '@/generated/prisma/client';

/**
 * Çağıran önce Message (varsa sonra MessageReport) satırlarını kilitler. Silme saati konuşma içinde
 * commit sırasıyla ilerler: eski başlayan bir işlem daha geç bitince artımlı imlecin gerisinde kalmaz.
 * Aynı toplu silmenin eşit saatli satırları position ile sayfalanır; içerik yalnız NULL olur.
 */
export async function markMessagesDeleted(
  tx: Prisma.TransactionClient,
  where: Prisma.MessageWhereInput,
  now: Date,
): Promise<void> {
  const conversations = await tx.message.findMany({
    where: { ...where, deletedAt: null },
    distinct: ['conversationId'],
    select: { conversationId: true },
    orderBy: { conversationId: 'asc' },
  });
  for (const { conversationId } of conversations) {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`message-deletion:${conversationId}`}, 0))::text`;
    const latest = await tx.message.aggregate({
      where: { conversationId },
      _max: { deletedAt: true },
    });
    const deletedAt = new Date(
      Math.max(now.getTime(), (latest._max.deletedAt?.getTime() ?? -1) + 1),
    );
    await tx.message.updateMany({
      where: { ...where, conversationId, deletedAt: null },
      data: { body: null, deletedAt },
    });
  }
}
