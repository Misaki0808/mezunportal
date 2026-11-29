import { unstable_rethrow } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { MessageSettings } from '@/components/messages/message-settings';
import { BackLink, ErrorState, PageHeader } from '@/components/ui';
import {
  getMessageSettings,
  setMessageRequestsOpen,
  unblockUser,
} from '@/server/actions/messaging';

export const dynamic = 'force-dynamic';

export default async function MessageSettingsPage() {
  const result = await getMessageSettings().catch((error: unknown) => {
    unstable_rethrow(error);
    return null;
  });
  if (!result) return <ErrorState errorCode="SERVER_UNEXPECTED" />;
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  const t = await getTranslations('messaging');
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <BackLink href="/mesajlar" flush>
        {t('back')}
      </BackLink>
      <PageHeader title={t('settings.title')} description={t('settings.description')} />
      <MessageSettings
        initial={result.data}
        actions={{ setOpen: setMessageRequestsOpen, unblock: unblockUser }}
      />
    </div>
  );
}
