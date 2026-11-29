import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { CompanyApplicationForm } from '@/components/company/application-form';
import { ErrorState } from '@/components/ui';
import { companyDepartments, myCompanyApplication } from '@/server/actions/company-account';

export const dynamic = 'force-dynamic';
export default async function CompanyApplicationPage() {
  const t = await getTranslations('companyAccount');
  const status = await myCompanyApplication();
  if (!status.ok && status.errorCode === 'AUTH_UNAUTHENTICATED')
    redirect('/giris?donus=%2Ffirma%2Fbasvuru');
  if (!status.ok && status.errorCode === 'CONSENT_REQUIRED')
    redirect('/onay?donus=%2Ffirma%2Fbasvuru');
  if (!status.ok) return <ErrorState errorCode={status.errorCode} />;
  const account = status.data;
  if (account?.status === 'PENDING')
    return (
      <main className="mx-auto max-w-lg space-y-4 p-5">
        <h1 className="text-2xl font-bold">{t('pendingTitle')}</h1>
        <p>{t('pendingDescription')}</p>
      </main>
    );
  if (account?.status === 'VERIFIED')
    return (
      <main className="mx-auto max-w-lg space-y-4 p-5">
        <h1 className="text-2xl font-bold">{t('verifiedTitle')}</h1>
        <Link href="/firma" className="text-primary underline">
          {t('goHome')}
        </Link>
      </main>
    );
  const departments = await companyDepartments();
  if (!departments.ok) return <ErrorState errorCode={departments.errorCode} />;
  return (
    <main className="mx-auto max-w-lg space-y-4 p-5">
      <h1 className="text-2xl font-bold">{t(account ? 'rejectedTitle' : 'title')}</h1>
      <p>{t(account ? 'reapply' : 'intro')}</p>
      {account?.rejectReason && (
        <p>
          {t('reason')}: {account.rejectReason}
        </p>
      )}
      <CompanyApplicationForm departments={departments.data} />
    </main>
  );
}
