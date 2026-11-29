import { ErrorState } from '@/components/ui';
import { CompanyApplications } from '@/components/admin/company-applications';
import { companyApplicationQueue } from '@/server/actions/company-account';

export const dynamic = 'force-dynamic';
export default async function CompanyApplicationsPage() {
  const result = await companyApplicationQueue();
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  return <CompanyApplications initial={result.data} />;
}
