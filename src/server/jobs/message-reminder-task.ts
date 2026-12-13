import 'server-only';
import type { PrismaClient } from '@/generated/prisma/client';
import { getEnv } from '@/lib/env';
import { messageReminderDue } from '../rules/messaging';
import { MESSAGE_REMINDER_TEMPLATE, unreadReminderRecipients } from '../services/message-reminder';
import { enqueueEmail } from './email';
import { notificationCopy as t } from './notification-copy';

/**
 * Okunmamış mesajı bir saatten eski kişilere e-posta: kişi başına 24 saatte en çok bir, ve yalnız son hatırlatmadan sonra yeni
 * okunmamış mesaj geldiyse. E-postada mesaj içeriği ve gönderen adı yoktur.
 * Sınır e-posta kayıtlarından okunur; kuyruktayken gerekçesi kalktığı için gönderilmeyen kayıt sayılmaz. Anahtar bir önceki kayda
 * bağlıdır: aynı anda koşan iki iş aynı anahtarı üretir, çıkış kutusu ikinciyi açmaz.
 */
export async function remindUnreadMessages(db: PrismaClient, now = new Date()) {
  let after = '';
  for (;;) {
    const userIds = await unreadReminderRecipients(db, now, { after, take: 100 });
    if (!userIds.length) break;
    for (const userId of userIds) {
      const mine = { recipientUserId: userId, template: MESSAGE_REMINDER_TEMPLATE };
      const newest = {
        orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }],
        select: { id: true, createdAt: true, sentAt: true, errorCode: true },
      };
      const latest = await db.emailLog.findFirst({ where: mine, ...newest });
      const counted =
        latest?.errorCode === 'MESSAGE_REMINDER_STALE'
          ? await db.emailLog.findFirst({
              where: {
                ...mine,
                OR: [{ errorCode: null }, { errorCode: { not: 'MESSAGE_REMINDER_STALE' } }],
              },
              ...newest,
            })
          : latest;
      const last = counted ? (counted.sentAt ?? counted.createdAt) : null;
      if (!messageReminderDue(last, now)) continue;
      if (last) {
        const newer = await unreadReminderRecipients(db, now, { userId, since: last, take: 1 });
        if (!newer.length) continue;
      }
      const user = await db.user.findUnique({ where: { id: userId }, select: { email: true } });
      if (!user) continue;
      await enqueueEmail({
        to: user.email,
        recipientUserId: userId,
        template: MESSAGE_REMINDER_TEMPLATE,
        idempotencyKey: `message-reminder:${userId}:${latest?.id ?? 'first'}`,
        subject: t('messageReminderSubject'),
        text: t('messageReminderText', { url: new URL('/mesajlar', getEnv().APP_URL).href }),
      });
    }
    after = userIds[userIds.length - 1]!;
  }
}
