import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ErrorState } from '@/components/ui';
import { listCompanyHavuz } from '@/server/actions/company-havuz';

export const dynamic = 'force-dynamic';
export default async function CompanyHavuzPage({
  searchParams,
}: {
  searchParams: Promise<{ sayfa?: string }>;
}) {
  const t = await getTranslations('companyAccount');
  const raw = Number((await searchParams).sayfa ?? 1);
  const page = Number.isInteger(raw) && raw >= 1 && raw <= 200 ? raw : 1;
  const result = await listCompanyHavuz({ page });
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  return (
    <main className="mx-auto min-w-0 max-w-4xl space-y-5 p-5 [overflow-wrap:anywhere]">
      <Link className="text-primary underline" href="/firma">
        {t('backHome')}
      </Link>
      <h1 className="text-2xl font-bold">{t('havuzTitle')}</h1>
      <p>{t('havuzDescription')}</p>
      {result.data.items.length === 0 ? (
        <p>{t('havuzEmpty')}</p>
      ) : (
        <ul className="space-y-3">
          {result.data.items.map((row) => (
            <li key={row.id}>
              <Link
                className="press-row block rounded-card border border-border bg-surface p-5"
                href={`/firma/havuz/${row.id}`}
              >
                <span className="block font-semibold">{row.text}</span>
                <span className="block text-sm text-fg-muted">
                  {[
                    row.authorName,
                    row.authorRole ? t(`role.${row.authorRole}`) : null,
                    row.departmentName,
                    t('answerCount', { count: row.answerCount }),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <nav className="flex gap-4">
        {page > 1 && <Link href={`/firma/havuz?sayfa=${page - 1}`}>{t('previous')}</Link>}
        {page * 20 < result.data.total && (
          <Link href={`/firma/havuz?sayfa=${page + 1}`}>{t('next')}</Link>
        )}
      </nav>
    </main>
  );
}
