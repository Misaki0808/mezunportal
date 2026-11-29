import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ErrorState } from '@/components/ui';
import { CompanyHavuzReport } from '@/components/company/havuz-report';
import { getCompanyHavuz } from '@/server/actions/company-havuz';

export const dynamic = 'force-dynamic';
export default async function CompanyHavuzDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sayfa?: string }>;
}) {
  const t = await getTranslations('companyAccount');
  const { id } = await params;
  const raw = Number((await searchParams).sayfa ?? 1);
  const page = Number.isInteger(raw) && raw >= 1 && raw <= 200 ? raw : 1;
  const result = await getCompanyHavuz({ id, page });
  if (
    !result.ok &&
    (result.errorCode === 'RESOURCE_NOT_FOUND' || result.errorCode === 'VALIDATION_INVALID')
  )
    notFound();
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  const { question, answers, total } = result.data;
  return (
    <main className="mx-auto min-w-0 max-w-4xl space-y-5 p-5 [overflow-wrap:anywhere]">
      <Link className="text-primary underline" href="/firma/havuz">
        {t('backHavuz')}
      </Link>
      <h1 className="text-2xl font-bold">{question.text}</h1>
      <p>
        {[
          question.authorName,
          question.authorRole ? t(`role.${question.authorRole}`) : null,
          question.departmentName,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <CompanyHavuzReport id={question.id} target="QUESTION" text={question.text} />
      <h2 className="text-xl font-semibold">{t('answersTitle')}</h2>
      {answers.length === 0 ? (
        <p>{t('answersEmpty')}</p>
      ) : (
        <ul className="space-y-3">
          {answers.map((answer) => (
            <li key={answer.id} className="rounded-card border border-border bg-surface p-5">
              <p>{answer.text}</p>
              <p className="text-sm text-fg-muted">
                {[
                  answer.authorName,
                  answer.authorRole ? t(`role.${answer.authorRole}`) : null,
                  answer.departmentName,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <CompanyHavuzReport id={answer.id} target="ANSWER" text={answer.text} />
            </li>
          ))}
        </ul>
      )}
      <nav className="flex gap-4">
        {page > 1 && <Link href={`/firma/havuz/${id}?sayfa=${page - 1}`}>{t('previous')}</Link>}
        {page * 50 < total && (
          <Link href={`/firma/havuz/${id}?sayfa=${page + 1}`}>{t('next')}</Link>
        )}
      </nav>
    </main>
  );
}
