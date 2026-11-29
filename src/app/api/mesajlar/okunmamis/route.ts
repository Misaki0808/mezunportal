import { getDb } from '@/server/db';
import { messagingJson } from '@/server/messaging-route';
import { countUnread } from '@/server/services/messaging';

// Gezinme rozeti (kart 582): yalnız OTURUMDAKİ kullanıcının okunmamış mesaj sayısı (üst sınırlı), 60 sn'de bir çağrılır.
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function GET() {
  return messagingJson('mesajlarOkunmamis', (userId) => countUnread(getDb(), userId));
}
