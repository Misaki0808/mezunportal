import 'server-only';

import { Prisma, type PrismaClient } from '@/generated/prisma/client';

import { MESSAGE_REMINDER_AFTER_MS, MESSAGE_REMINDER_INTERVAL_MS } from '../rules/messaging';
import { emailLogRetentionCutoff } from './email-log-cleanup';

export const MESSAGE_REMINDER_TEMPLATE = 'message.unreadReminder';

type Db = Pick<PrismaClient, '$queryRaw'>;

/**
 * Hatırlatılabilir okunmamış mesajlar (`m` alıcının üyeliği, `msg` mesaj). Zamanlanmış iş ve gönderim anı denetimi aynı koşulları
 * kullanır.
 *
 * Sayılmayanlar: okunmuş ya da silinmiş mesaj, reddedilmiş sohbet, iki yönden birinde engel, silinmiş/askıdaki gönderen, doğrulanmış
 * üyeliği olmayan alıcı (firma hesabı dahil), bekleyen istekte eski konuşmadan kalan mesaj ve "Mesaj istekleri" kapalıyken istek.
 */
function unreadMessages(now: Date) {
  const cutoff = new Date(now.getTime() - MESSAGE_REMINDER_AFTER_MS);
  return Prisma.sql`
    FROM "ConversationMember" m
    JOIN "Conversation" c ON c."id" = m."conversationId" AND c."messageCount" > m."lastReadPosition"
    JOIN "Message" msg ON msg."conversationId" = c."id" AND msg."position" > m."lastReadPosition"
    JOIN "User" s ON s."id" = msg."senderId"
    WHERE msg."senderId" <> m."userId"
      AND msg."deletedAt" IS NULL
      AND msg."createdAt" <= ${cutoff}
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
           OR (b."blockerId" = msg."senderId" AND b."blockedId" = m."userId"))`;
}

/**
 * Gönderim anı denetimi: alıcının hâlâ hatırlatılacak mesajı var mı? `since` (son gönderilen hatırlatma) verilirse yalnız ondan sonra
 * yazılmış mesaj sayılır. Alıcının hesap durumu ve tercihi bütün e-postalarla aynı yerde (`decideNotification`) okunur.
 */
export async function hasUnreadToRemind(db: Db, now: Date, userId: string, since?: Date) {
  const newer = since ? Prisma.sql`AND msg."createdAt" > ${since}` : Prisma.empty;
  const rows = await db.$queryRaw<unknown[]>`
    SELECT 1 ${unreadMessages(now)} AND m."userId" = ${userId} ${newer} LIMIT 1`;
  return rows.length > 0;
}

export type DueReminder = {
  userId: string;
  email: string;
  latestLogId: string | null;
  /** Okunmamış mesajların en yenisi; geçmişi olmayan alıcıda iş anahtarını ayırır. */
  newestAt: Date;
};

/**
 * Şimdi hatırlatılacak kişiler (kimlik sırasıyla), tek sorguda: geçmiş, yeni mesaj, hesap durumu ve tercih alıcı başına ayrıca
 * okunmaz. Son hatırlatmadan beri 24 saat geçmiş ve o zamandan sonra yeni okunmamış mesaj gelmiş olmalıdır. Hiç taşıma denemesi
 * olmadan iptal edilen kayıt (tercih kapatıldı, mesaj okundu) hatırlatma sayılmaz. `latestLogId` iş anahtarını bağlar.
 *
 * Gönderim kaydının alıcı bağı 6 ay sonra kopar (`detachOldEmailLogs`); geçmişi olmayan alıcı "hiç hatırlatılmadı" gibi görünür. Bu
 * yüzden hiç hatırlatılmamış kişi yalnız son 6 ayın mesajı için sayılır: eski bir mesaj için kopmuş geçmişi "yeni" sanıp tekrar
 * hatırlatmayız. Bağı kopan kaydın gönderim zamanı (`COALESCE(sentAt, createdAt)`, geçmişi okuyan sorguyla aynı) bu sınırdan eskidir; sınırdan yeni her mesaj o hatırlatmadan sonra gelmiştir.
 */
export function dueReminders(db: Db, now: Date, page: { after: string; take: number }) {
  const dayAgo = new Date(now.getTime() - MESSAGE_REMINDER_INTERVAL_MS);
  const horizon = emailLogRetentionCutoff(now);
  return db.$queryRaw<DueReminder[]>`
    SELECT w."userId", u."email", latest."id" AS "latestLogId", w."newest" AS "newestAt"
    FROM (
      SELECT m."userId", MAX(msg."createdAt") AS "newest"
      ${unreadMessages(now)} AND m."userId" > ${page.after}
      GROUP BY m."userId"
    ) w
    JOIN "User" u ON u."id" = w."userId" AND u."deletedAt" IS NULL AND (NOT u."banned" OR u."banExpires" <= ${now})
    LEFT JOIN LATERAL (
      SELECT e."id" FROM "EmailLog" e
      WHERE e."recipientUserId" = w."userId" AND e."template" = ${MESSAGE_REMINDER_TEMPLATE}
      ORDER BY e."createdAt" DESC, e."id" DESC LIMIT 1
    ) latest ON TRUE
    LEFT JOIN LATERAL (
      SELECT COALESCE(e."sentAt", e."createdAt") AS "at" FROM "EmailLog" e
      WHERE e."recipientUserId" = w."userId" AND e."template" = ${MESSAGE_REMINDER_TEMPLATE}
        AND (e."status" <> 'FAILED' OR (e."attempts" > 0 AND e."errorCode" IS DISTINCT FROM 'MESSAGE_REMINDER_STALE'))
      ORDER BY e."createdAt" DESC, e."id" DESC LIMIT 1
    ) reminded ON TRUE
    WHERE ((reminded."at" IS NULL AND w."newest" > ${horizon})
        OR (reminded."at" <= ${dayAgo} AND w."newest" > reminded."at"))
      AND NOT EXISTS (
        SELECT 1 FROM "NotificationPreference" p
        WHERE p."userId" = w."userId" AND p."type" = 'MESSAGE_REMINDER' AND NOT p."enabled")
    ORDER BY w."userId"
    LIMIT ${page.take}`;
}
