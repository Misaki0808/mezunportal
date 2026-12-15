import { getDb } from '@/server/db';
import { messagingJson } from '@/server/messaging-route';
import { listConversations } from '@/server/services/messaging';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function GET(request: Request) {
  return messagingJson('mesajlarListe', (userId) => listConversations(getDb(), userId), request);
}
