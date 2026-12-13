import 'server-only';

import { Prisma, type PrismaClient } from '@/generated/prisma/client';

import { MESSAGE_REMINDER_AFTER_MS } from '../rules/messaging';

export const MESSAGE_REMINDER_TEMPLATE = 'message.unreadReminder';

/**
 * Hatırlatılacak okunmamış mesajı olan kişiler (kimlik sırasıyla). Zamanlanmış iş ve gönderim anı denetimi aynı sorguyu kullanır.
 *
 * Sayılmayanlar: okunmuş ya da silinmiş mesaj, reddedilmiş sohbet, iki yönden birinde engel, silinmiş/askıdaki gönderen, doğrulanmış
 * üyeliği olmayan alıcı (firma hesabı dahil), bekleyen istekte eski konuşmadan kalan mesaj ve "Mesaj istekleri" kapalıyken istek.
 * Alıcının hesap durumu ve hatırlatma tercihi burada DEĞİL, bütün e-postalarla aynı yerde (`decideNotification`) okunur.
 * `since` (son hatırlatmanın anı) verilirse yalnız ondan sonra yazılmış okunmamış mesaj sayılır: aynı mesaj ikinci kez hatırlatılmaz.
 */
export async function unreadReminderRecipients(
  db: Pick<PrismaClient, '$queryRaw'>,
  now: Date,
  page: { userId?: string; after?: string; since?: Date; take: number },
): Promise<string[]> {
  const cutoff = new Date(now.getTime() - MESSAGE_REMINDER_AFTER_MS);
  const only = page.userId ? Prisma.sql`AND m."userId" = ${page.userId}` : Prisma.empty;
  const newer = page.since ? Prisma.sql`AND msg."createdAt" > ${page.since}` : Prisma.empty;
  const rows = await db.$queryRaw<{ userId: string }[]>`
    SELECT DISTINCT m."userId"
    FROM "ConversationMember" m
    JOIN "Conversation" c ON c."id" = m."conversationId" AND c."messageCount" > m."lastReadPosition"
    JOIN "Message" msg ON msg."conversationId" = c."id" AND msg."position" > m."lastReadPosition"
    JOIN "User" s ON s."id" = msg."senderId"
    WHERE m."userId" > ${page.after ?? ''} ${only}
      AND msg."senderId" <> m."userId"
      AND msg."deletedAt" IS NULL
      AND msg."createdAt" <= ${cutoff} ${newer}
      AND (c."status" = 'ACCEPTED' OR (
        c."status" = 'REQUESTED' AND msg."position" = c."messageCount" AND NOT EXISTS (
          SELECT 1 FROM "NotificationPreference" p
          WHERE p."userId" = m."userId" AND p."type" = 'MESSAGE_REQUEST' AND NOT p."enabled")))
      AND s."deletedAt" IS NULL AND (NOT s."banned" OR s."banExpires" <= ${now})
      AND EXISTS (
        SELECT 1 FROM "Membership" ms
        WHERE ms."userId" = m."userId" AND ms."endedAt" IS NULL AND ms."verificationStatus" = 'VERIFIED')
      AND NOT EXISTS (
        SELECT 1 FROM "MessageBlock" b
        WHERE (b."blockerId" = m."userId" AND b."blockedId" = msg."senderId")
           OR (b."blockerId" = msg."senderId" AND b."blockedId" = m."userId"))
    ORDER BY m."userId"
    LIMIT ${page.take}`;
  return rows.map((row) => row.userId);
}
