import { notFound, unstable_rethrow } from 'next/navigation';

import { requestConversation } from '@/app/detail-route';
import { ConversationList } from '@/components/messages/conversation-list';
import { ConversationThread } from '@/components/messages/conversation-thread';
import { ListRefresher } from '@/components/messages/list-refresher';
import { ErrorState } from '@/components/ui';
import {
  blockUser,
  deleteMessage,
  listConversations,
  markConversationRead,
  reportMessage,
  respondMessageRequest,
  sendMessage,
} from '@/server/actions/messaging';

export const dynamic = 'force-dynamic';

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [thread, list] = await Promise.all([
    requestConversation(id).catch((error: unknown) => {
      unstable_rethrow(error);
      return null;
    }),
    listConversations().catch((error: unknown) => {
      unstable_rethrow(error);
      return null;
    }),
  ]);
  if (!thread) return <ErrorState errorCode="SERVER_UNEXPECTED" />;
  if (!thread.ok) {
    if (thread.errorCode === 'RESOURCE_NOT_FOUND') notFound();
    return <ErrorState errorCode={thread.errorCode} />;
  }
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <aside className="hidden lg:block">
        <ListRefresher intervalMs={30_000} desktopOnly />
        {list?.ok ? (
          <ConversationList
            list={list.data}
            activeId={id}
            actions={{ respond: respondMessageRequest }}
          />
        ) : (
          <ErrorState errorCode={list && !list.ok ? list.errorCode : 'SERVER_UNEXPECTED'} />
        )}
      </aside>
      <div className="lg:h-[calc(100dvh-9rem)]">
        <ConversationThread
          key={id}
          initial={thread.data}
          actions={{
            send: sendMessage,
            respond: respondMessageRequest,
            remove: deleteMessage,
            report: reportMessage,
            block: blockUser,
            markRead: markConversationRead,
          }}
        />
      </div>
    </div>
  );
}
