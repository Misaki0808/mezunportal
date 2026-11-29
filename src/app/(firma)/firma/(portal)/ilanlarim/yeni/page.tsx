import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { CompanyPostingForm } from '@/components/company/posting-form';

export default async function NewCompanyPosting() {
  const t = await getTranslations('companyAccount');
  return (
    <main className="mx-auto max-w-2xl space-y-5 p-5">
      <Link href="/firma/ilanlarim" className="text-primary underline">
        {t('postingsTitle')}
      </Link>
      <h1 className="text-2xl font-bold">{t('newPosting')}</h1>
      <p>{t('postingDescription')}</p>
      <CompanyPostingForm />
    </main>
  );
}
