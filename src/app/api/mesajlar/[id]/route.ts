import { getDb } from '@/server/db';
import { messagingJson } from '@/server/messaging-route';
import { getConversation } from '@/server/services/messaging';

// Açık sohbetin yenilemesi (kart 582): `?after=<son mesaj sırası>` ile yalnız yeni mesajlar gelir. Üye olmayan, reddeden ve engelleyen 404 alır.
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const raw = new URL(request.url).searchParams.get('after');
  const after = raw === null ? undefined : Number(raw);
  return messagingJson('mesajlarSohbet', (userId) =>
    getConversation(getDb(), userId, { conversationId: id, after }),
  );
}
