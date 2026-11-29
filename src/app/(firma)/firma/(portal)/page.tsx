import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ErrorState } from '@/components/ui';
import { requireVerifiedCompany } from '@/server/permissions/company';
import { isCodedError } from '@/lib/errors';

export const dynamic = 'force-dynamic';
export default async function CompanyHome() {
  try {
    await requireVerifiedCompany('HOME');
  } catch (error) {
    unstable_rethrow(error);
    return <ErrorState errorCode={isCodedError(error) ? error.code : 'SERVER_UNEXPECTED'} />;
  }
  const t = await getTranslations('companyAccount');
  return (
    <main className="mx-auto max-w-4xl space-y-5 p-5">
      <h1 className="text-2xl font-bold">{t('homeTitle')}</h1>
      <p>{t('homeDescription')}</p>
      <Link
        className="press-row block rounded-card border border-border bg-surface p-5"
        href="/firma/mentorlar"
      >
        {t('mentorsTitle')}
      </Link>
      <Link
        className="press-row block rounded-card border border-border bg-surface p-5"
        href="/firma/deneyimler"
      >
        {t('experiencesTitle')}
      </Link>
      <Link
        className="press-row block rounded-card border border-border bg-surface p-5"
        href="/firma/havuz"
      >
        {t('havuzTitle')}
      </Link>
    </main>
  );
}
