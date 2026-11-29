import { getTranslations } from 'next-intl/server';
import { ErrorState, PageHeader } from '@/components/ui';
import { HavuzQuestionForm } from '@/components/havuz/havuz-forms';
import { requirePageVerifiedMember } from '@/server/permissions';
import { guardPage } from '@/server/permissions/page-guard';

export default async function AskHavuzPage() {
  const guarded = await guardPage('page.askHavuz', requirePageVerifiedMember);
  if (!guarded.ok) return <ErrorState errorCode={guarded.errorCode} />;
  const t = await getTranslations('havuz');
  return (
    <div className="flex w-full min-w-0 max-w-3xl flex-col gap-5">
      <PageHeader title={t('ask')} description={t('description')} />
      <HavuzQuestionForm />
    </div>
  );
}
