import { unstable_rethrow } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';

import { ConversationList } from '@/components/messages/conversation-list';
import { ListRefresher } from '@/components/messages/list-refresher';
import { Card, EmptyState, ErrorState, PageHeader, buttonClasses } from '@/components/ui';
import { MESSAGE_POLL_INTERVAL_MS } from '@/contracts/messaging';
import { listConversations, respondMessageRequest } from '@/server/actions/messaging';

export const dynamic = 'force-dynamic';

export default async function MessagesPage() {
  const result = await listConversations().catch((error: unknown) => {
    unstable_rethrow(error);
    return null;
  });
  if (!result) return <ErrorState errorCode="SERVER_UNEXPECTED" />;
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  const t = await getTranslations('messaging');
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <Link href="/mesajlar/ayarlar" className={buttonClasses({ variant: 'secondary' })}>
            {t('settingsLink')}
          </Link>
        }
      />
      <ListRefresher intervalMs={MESSAGE_POLL_INTERVAL_MS} />
      <div className="lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <ConversationList list={result.data} actions={{ respond: respondMessageRequest }} />
        <Card className="hidden lg:block">
          <EmptyState title={t('pick.title')} description={t('pick.description')} />
        </Card>
      </div>
    </div>
  );
}
