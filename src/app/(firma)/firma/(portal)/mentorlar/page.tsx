import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ErrorState } from '@/components/ui';
import { listCompanyMentors } from '@/server/actions/company-mentors';

export const dynamic = 'force-dynamic';
export default async function CompanyMentorsPage() {
  const t = await getTranslations('companyAccount');
  const result = await listCompanyMentors();
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  return (
    <main className="mx-auto min-w-0 max-w-4xl space-y-5 p-5 [overflow-wrap:anywhere]">
      <Link href="/firma" className="text-primary underline">
        {t('backHome')}
      </Link>
      <h1 className="text-2xl font-bold">{t('mentorsTitle')}</h1>
      <p>{t('mentorsDescription')}</p>
      {result.data.length === 0 ? (
        <p>{t('mentorsEmpty')}</p>
      ) : (
        <ol className="grid gap-4 sm:grid-cols-2">
          {result.data.map((mentor) => (
            <li
              key={mentor.id}
              className="space-y-2 rounded-card border border-border bg-surface p-5"
            >
              <h2 className="font-semibold">{mentor.name}</h2>
              <p>{[mentor.title, mentor.company].filter(Boolean).join(' · ')}</p>
              <p>
                {t('completedMeetings', { count: mentor.completedMeetings })} ·{' '}
                {t('points', { count: mentor.points })}
              </p>
              <p>
                {mentor.rating === null
                  ? t('ratingHidden')
                  : t('rating', {
                      value: mentor.rating.toLocaleString('tr-TR', { maximumFractionDigits: 1 }),
                    })}
              </p>
              <Link
                className="press-control inline-flex min-h-11 items-center font-semibold text-primary underline"
                href={`/firma/mentorlar/${mentor.id}/iletisim`}
                aria-label={t('contactMentor', { name: mentor.name })}
              >
                {t('contactRequestTitle')}
              </Link>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
