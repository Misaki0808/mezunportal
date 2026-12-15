import { unstable_rethrow } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';

import { RefreshingConversationList } from '@/components/messages/list-refresher';
import { Card, EmptyState, ErrorState, PageHeader, buttonClasses } from '@/components/ui';
import { SlidersIcon } from '@/components/ui/icons';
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
        className="max-lg:flex-row max-lg:items-center max-lg:justify-between"
        actions={
          <>
            <Link href="/mesajlar/yeni" className={buttonClasses({ variant: 'secondary' })}>
              <span aria-hidden="true" className="text-xl leading-none">
                +
              </span>
              {t('recipients.title')}
            </Link>
            <Link
              href="/mesajlar/ayarlar"
              aria-label={t('settingsLink')}
              title={t('settingsLink')}
              className="press-row inline-flex size-11 items-center justify-center rounded-control border border-border-control bg-bg text-fg hover:bg-surface-strong"
            >
              <SlidersIcon />
            </Link>
          </>
        }
      />
      <div className="lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <RefreshingConversationList
          initial={result.data}
          actions={{ respond: respondMessageRequest }}
        />
        <Card className="hidden lg:block">
          <EmptyState title={t('pick.title')} description={t('pick.description')} />
        </Card>
      </div>
    </div>
  );
}
