import { getTranslations } from 'next-intl/server';
import { PageHeader } from '@/components/ui';
import { HavuzQuestionForm } from '@/components/havuz/havuz-forms';
export default async function AskHavuzPage() {
  const t = await getTranslations('havuz');
  return (
    <div className="flex w-full min-w-0 max-w-3xl flex-col gap-5">
      <PageHeader title={t('ask')} description={t('description')} />
      <HavuzQuestionForm />
    </div>
  );
}
