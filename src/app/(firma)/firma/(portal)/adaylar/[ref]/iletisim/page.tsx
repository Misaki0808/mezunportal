import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ErrorState } from '@/components/ui';
import { CompanyContactForm } from '@/components/company/contact-form';
import { previewCompanyContactTarget } from '@/server/actions/company-contact';

export const dynamic = 'force-dynamic';
export default async function CompanyCandidateContact({
  params,
}: {
  params: Promise<{ ref: string }>;
}) {
  const t = await getTranslations('companyAccount');
  const { ref } = await params;
  const target = { kind: 'SEEKER' as const, ref };
  const result = await previewCompanyContactTarget(target);
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  return (
    <main className="mx-auto max-w-2xl space-y-5 p-5">
      <Link href="/firma/adaylar" className="text-primary underline">
        {t('candidatesTitle')}
      </Link>
      <h1 className="text-2xl font-bold">{t('contactRequestTitle')}</h1>
      {result.data.canRequest ? (
        <>
          <p>{result.data.title}</p>
          <p>{t('contactDescription')}</p>
          <CompanyContactForm target={target} fields={result.data.fields} />
        </>
      ) : (
        <p>{t('contactUnavailable')}</p>
      )}
    </main>
  );
}
