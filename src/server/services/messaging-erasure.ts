import 'server-only';

import type { Prisma } from '@/generated/prisma/client';
import { markMessagesDeleted } from './message-deletion';

/**
 * Hesap silmede mesajlaşma verisi (kart 582, KVKK). Kişinin yazdığı mesajların içeriği silinir (satır "mesaj kaldırıldı" olarak karşı
 * tarafın sohbetinde kalır), şikâyetlerdeki kopyası temizlenir, kendi şikâyet metni ve engel kayıtları kalkar, bekleyen istekler kapanır.
 * Kullanıcı satırı anonimleşir; karşı tarafta "Silinmiş kullanıcı" görünür. Hesap silme işleminin İÇİNDE çağrılır.
 */
export async function eraseMessagingData(
  tx: Prisma.TransactionClient,
  userId: string,
  now: Date,
  erasedText: string,
): Promise<void> {
  // Moderasyonla ortak sıra: önce bütün mesajlar, sonra bütün ilgili şikâyetler.
  await tx.$queryRaw`SELECT "id" FROM "Message" WHERE "senderId" = ${userId} ORDER BY "id" FOR UPDATE`;
  await tx.$queryRaw`SELECT "id" FROM "MessageReport" WHERE "senderId" = ${userId} OR "reporterId" = ${userId} ORDER BY "id" FOR UPDATE`;
  await markMessagesDeleted(tx, { senderId: userId }, now);
  // Yönetici kuyruğundaki kopya kişinin içeriğidir: yer tutucuya döner (şikâyet kaydı ve karar kalır).
  await tx.messageReport.updateMany({
    where: { senderId: userId },
    data: { snapshot: erasedText },
  });
  await tx.messageReport.updateMany({
    where: { reporterId: userId },
    data: { reporterId: null, reason: erasedText },
  });
  await tx.messageBlock.deleteMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
  });
  // Gelen bekleyen istekler reddedilmiş, giden bekleyen istekler kapanmış olur (alıcıda hayalet istek kalmaz).
  await tx.conversation.updateMany({
    where: { status: 'REQUESTED', members: { some: { userId } } },
    data: { status: 'DECLINED', decidedAt: now },
  });
}
