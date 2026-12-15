import { BackLink } from '@/components/ui';
import { getTranslations } from 'next-intl/server';
import { CompanyPostingForm } from '@/components/company/posting-form';

export default async function NewCompanyPosting() {
  const t = await getTranslations('companyAccount');
  return (
    <main className="mx-auto max-w-2xl space-y-5 p-5">
      <BackLink href="/firma/ilanlarim" flush>
        {t('postingsTitle')}
      </BackLink>
      <h1 className="bg-bg text-2xl font-bold text-fg">{t('newPosting')}</h1>
      <p>{t('postingDescription')}</p>
      <CompanyPostingForm />
    </main>
  );
}
