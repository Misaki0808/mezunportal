import { redirect, unstable_rethrow } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { ComposeForm } from '@/components/messages/compose-form';
import { RecipientPicker } from '@/components/messages/recipient-picker';
import { BackLink, ErrorState, PageHeader } from '@/components/ui';
import { getMessageTarget, startConversation } from '@/server/actions/messaging';

export const dynamic = 'force-dynamic';

export default async function NewMessagePage({
  searchParams,
}: {
  searchParams: Promise<{ kime?: string | string[] }>;
}) {
  const { kime } = await searchParams;
  const t = await getTranslations('messaging');
  if (kime === undefined) {
    return (
      <div className="flex max-w-xl flex-col gap-5">
        <BackLink href="/mesajlar" flush>
          {t('back')}
        </BackLink>
        <PageHeader title={t('recipients.title')} />
        <RecipientPicker />
      </div>
    );
  }
  const targetUserId = typeof kime === 'string' ? kime : '';
  const result = await getMessageTarget({ targetUserId }).catch((error: unknown) => {
    unstable_rethrow(error);
    return null;
  });
  if (!result) return <ErrorState errorCode="SERVER_UNEXPECTED" />;
  // Geçersiz ya da eksik hedef de aynı genel "gönderemezsin" ekranına düşer (kimlik taraması bilgi vermez).
  const target = result.ok
    ? result.data
    : ({ mode: 'UNAVAILABLE', target: null, conversationId: null } as const);
  if (target.mode === 'EXISTING' && target.conversationId)
    redirect(`/mesajlar/${encodeURIComponent(target.conversationId)}`);
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <BackLink href="/mesajlar" flush>
        {t('back')}
      </BackLink>
      <PageHeader title={t('compose.title')} />
      <ComposeForm target={target} actions={{ start: startConversation }} />
    </div>
  );
}
