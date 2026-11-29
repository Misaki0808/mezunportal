import { getTranslations } from 'next-intl/server';
import { ErrorState } from '@/components/ui';
import { CompanyContactRequests } from '@/components/company/contact-requests';
import { listCompanyContactRequests } from '@/server/actions/company-contact';

export const dynamic = 'force-dynamic';
export default async function CompanyRequestsPage() {
  const t = await getTranslations('companyAccount');
  const result = await listCompanyContactRequests();
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  return (
    <main className="mx-auto max-w-4xl space-y-5 p-5">
      <h1 className="text-2xl font-bold">{t('requestsTitle')}</h1>
      <CompanyContactRequests initial={result.data} />
    </main>
  );
}
