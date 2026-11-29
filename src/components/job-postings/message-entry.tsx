import { unstable_rethrow } from 'next/navigation';

import { MessageLink } from '@/components/messages/message-link';
import { getDb } from '@/server/db';
import { requirePageVerifiedMember } from '@/server/permissions';
import { getPostingMessageTarget } from '@/server/services/job-posting-messaging';

/** Onaylanmamış ilanda yazar kimliği RSC/HTML'e de gönderilmez. */
export async function PostingMessageEntry({ postingId }: { postingId: string }) {
  try {
    const actor = await requirePageVerifiedMember();
    const target = await getPostingMessageTarget(getDb(), actor.userId, postingId);
    return target ? <MessageLink userId={target.userId} name={target.name} /> : null;
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}
