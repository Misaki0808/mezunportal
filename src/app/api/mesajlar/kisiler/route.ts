import { messageRecipientSearchSchema } from '@/contracts/messaging';
import { getDb } from '@/server/db';
import { messagingJson, readMessagingJsonBody } from '@/server/messaging-route';
import { searchMessageRecipients } from '@/server/services/message-recipients';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function POST(request: Request) {
  return messagingJson('mesajlarKisiler', async (_userId, actor) => {
    // Search names belong in the request body, outside URL access logs.
    const { query } = messageRecipientSearchSchema.parse(await readMessagingJsonBody(request));
    return searchMessageRecipients(getDb(), actor, query);
  });
}
