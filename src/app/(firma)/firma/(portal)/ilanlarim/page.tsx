import { getTranslations } from 'next-intl/server';
import { ErrorState } from '@/components/ui';
import { CompanyPostings } from '@/components/company/postings';
import { getCompanyPostings } from '@/server/actions/company-postings';

export const dynamic = 'force-dynamic';
export default async function CompanyPostingsPage() {
  const t = await getTranslations('companyAccount');
  const result = await getCompanyPostings();
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  return (
    <main className="mx-auto max-w-4xl space-y-5 p-5">
      <h1 className="text-2xl font-bold">{t('postingsTitle')}</h1>
      <CompanyPostings initial={result.data} />
    </main>
  );
}
