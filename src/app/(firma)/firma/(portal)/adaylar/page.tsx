import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ErrorState } from '@/components/ui';
import { SeekerCardView } from '@/components/job-seekers/card';
import { searchCompanyCandidates } from '@/server/actions/company-seekers';

export const dynamic = 'force-dynamic';
export default async function CompanyCandidatesPage({
  searchParams,
}: {
  searchParams: Promise<{ sayfa?: string }>;
}) {
  const t = await getTranslations('companyAccount');
  const raw = Number((await searchParams).sayfa ?? 1);
  const page = Number.isInteger(raw) && raw >= 1 && raw <= 100 ? raw : 1;
  const result = await searchCompanyCandidates({ page });
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  return (
    <main className="mx-auto min-w-0 max-w-4xl space-y-5 p-5 [overflow-wrap:anywhere]">
      <h1 className="text-2xl font-bold">{t('candidatesTitle')}</h1>
      <p>{t('candidatesDescription')}</p>
      <p className="text-sm text-fg-muted">
        {t('remainingCards', { count: result.data.remainingCardsToday })}
      </p>
      {result.data.items.length === 0 ? (
        <p>{t('candidatesEmpty')}</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {result.data.items.map((card, index) => (
            <li
              key={card.ref}
              className="space-y-3 rounded-card border border-border bg-surface p-4"
            >
              <SeekerCardView card={card} />
              <p>{t('candidateMeetings', { count: card.completedMeetings })}</p>
              <section>
                <h2 className="font-semibold">{t('supportSummary')}</h2>
                {card.supportSummary ? (
                  <>
                    <p>{t('supportInterested', { count: card.supportSummary.interested })}</p>
                    <p>
                      {t(card.supportSummary.prepared ? 'supportPrepared' : 'supportNotPrepared')}
                    </p>
                    <p>
                      {t(card.supportSummary.punctual ? 'supportPunctual' : 'supportNotPunctual')}
                    </p>
                  </>
                ) : (
                  <p>{t('supportInsufficient')}</p>
                )}
              </section>
              <Link
                className="press-control inline-flex min-h-11 items-center font-semibold text-primary underline"
                href={`/firma/adaylar/${card.ref}/iletisim`}
                aria-label={t('contactCandidate', {
                  number: (page - 1) * result.data.pageSize + index + 1,
                })}
              >
                {t('contactRequestTitle')}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <nav className="flex gap-4">
        {page > 1 && <Link href={`/firma/adaylar?sayfa=${page - 1}`}>{t('previous')}</Link>}
        {page * result.data.pageSize < result.data.total && (
          <Link href={`/firma/adaylar?sayfa=${page + 1}`}>{t('next')}</Link>
        )}
      </nav>
    </main>
  );
}
