import 'server-only';
import type { PrismaClient } from '@/generated/prisma/client';

/** Gönderim kaydının alıcı bağı bu süreden sonra koparılır (`docs/data.md`). */
export const EMAIL_LOG_RETENTION_MONTHS = 6;
/** Bir turda en çok `BATCH × MAX_BATCHES` satır; kalanı ertesi günkü koşuya kalır. */
const BATCH = 500;
const MAX_BATCHES = 100;

/** Ay sonu taşmasız "n ay önce" (31 Ağustos − 6 ay = 28/29 Şubat, 3 Mart değil). */
function monthsBefore(now: Date, months: number): Date {
  const date = new Date(now);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() - months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date;
}

/** Bu andan eski gönderim kayıtlarının alıcı bağı kopmuştur (ya da bir sonraki koşuda kopar); "eski" `COALESCE(sentAt, createdAt)` ile ölçülür. */
export function emailLogRetentionCutoff(now: Date): Date {
  return monthsBefore(now, EMAIL_LOG_RETENTION_MONTHS);
}

/**
 * Gönderilmesinin üzerinden 6 ay geçen kayıtları alıcı hesabından ayırır (`recipientUserId → null`). Satır SİLİNMEZ:
 * `idempotencyKey` aynı e-postanın ikinci kez gönderilmesini engeller (örneğin görüşme geri bildirimi taraması yanıtlanmamış
 * eski randevuları kayıttan eler). Ölçüt `COALESCE(sentAt, createdAt)`: kuyrukta kalan ve başarısız satırda `sentAt` boştur, o zaman
 * `createdAt`. Mesaj hatırlatması geçmişi aynı zamandan okur (`dueReminders`: `COALESCE(sentAt, createdAt)`); kuyruğu sınırın bir
 * yanında, teslimi öbür yanında olan kayıt teslimden sonra koparılmazsa o hatırlatmadan önceki mesajlar tekrar hatırlatılırdı.
 * Toplu ve sınırlıdır, tekrar çalıştırılabilir (ayrılmış satır süzgeçten düşer); ayrılan satır sayısını döndürür.
 */
export async function detachOldEmailLogs(
  db: Pick<PrismaClient, 'emailLog'>,
  now = new Date(),
  limits: { batchSize?: number; maxBatches?: number } = {},
): Promise<number> {
  const batchSize = limits.batchSize ?? BATCH;
  const maxBatches = limits.maxBatches ?? MAX_BATCHES;
  const cutoff = emailLogRetentionCutoff(now);
  const where = {
    recipientUserId: { not: null },
    OR: [{ sentAt: { lt: cutoff } }, { sentAt: null, createdAt: { lt: cutoff } }],
  };
  let total = 0;
  for (let batch = 0; batch < maxBatches; batch += 1) {
    const rows = await db.emailLog.findMany({
      where,
      select: { id: true },
      orderBy: { createdAt: 'asc' },
      take: batchSize,
    });
    if (!rows.length) break;
    const { count } = await db.emailLog.updateMany({
      where: { ...where, id: { in: rows.map((row) => row.id) } },
      data: { recipientUserId: null },
    });
    total += count;
    if (rows.length < batchSize) break;
  }
  return total;
}
