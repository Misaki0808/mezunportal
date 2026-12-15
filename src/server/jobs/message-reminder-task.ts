import 'server-only';
import type { PrismaClient } from '@/generated/prisma/client';
import { getEnv } from '@/lib/env';
import { dueReminders, MESSAGE_REMINDER_TEMPLATE } from '../services/message-reminder';
import { enqueueEmail } from './email';
import { notificationCopy as t } from './notification-copy';

const PAGE = 100;

/**
 * Okunmamış mesajı bir saatten eski kişilere e-posta: kişi başına 24 saatte en çok bir, ve yalnız son hatırlatmadan sonra yeni
 * okunmamış mesaj geldiyse. E-postada mesaj içeriği ve gönderen adı yoktur. İş anahtarı bir önceki kayda bağlıdır: aynı anda koşan
 * iki iş aynı anahtarı üretir, çıkış kutusu ikinciyi açmaz. Sınır gönderim anında alıcı başına sıralı olarak yeniden denetlenir.
 * Geçmişi olmayan alıcıda (hiç hatırlatılmamış ya da 6 aydan eski kayıtların alıcı bağı kopmuş) anahtar en yeni okunmamış mesajın
 * zamanını taşır; sabit bir `first` anahtarı, bağı kopmuş eski ilk hatırlatmanın anahtarıyla çakışıp yeni işi sessizce düşürürdü.
 */
export async function remindUnreadMessages(db: PrismaClient, now = new Date()) {
  let after = '';
  for (;;) {
    const due = await dueReminders(db, now, { after, take: PAGE });
    for (const { userId, email, latestLogId, newestAt } of due) {
      await enqueueEmail({
        to: email,
        recipientUserId: userId,
        template: MESSAGE_REMINDER_TEMPLATE,
        idempotencyKey: `message-reminder:${userId}:${latestLogId ?? `first-${newestAt.getTime()}`}`,
        subject: t('messageReminderSubject'),
        text: t('messageReminderText', { url: new URL('/mesajlar', getEnv().APP_URL).href }),
      });
    }
    if (due.length < PAGE) return;
    after = due[due.length - 1]!.userId;
  }
}
