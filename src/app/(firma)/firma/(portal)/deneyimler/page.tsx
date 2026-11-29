import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ErrorState } from '@/components/ui';
import { listCompanyExperiences } from '@/server/actions/company-experiences';

export const dynamic = 'force-dynamic';
export default async function CompanyExperiencesPage() {
  const t = await getTranslations('companyAccount');
  const result = await listCompanyExperiences();
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  return (
    <main className="mx-auto max-w-4xl space-y-5 p-5">
      <Link href="/firma" className="text-primary underline">
        {t('backHome')}
      </Link>
      <h1 className="text-2xl font-bold">{t('experiencesTitle')}</h1>
      <p>{t('experiencesDescription')}</p>
      {result.data.length === 0 ? (
        <p>{t('experiencesEmpty')}</p>
      ) : (
        <ul className="space-y-4">
          {result.data.map((experience) => (
            <li
              key={experience.id}
              className="space-y-3 rounded-card border border-border bg-surface p-5 [overflow-wrap:anywhere]"
            >
              <h2 className="text-lg font-semibold">{experience.organizationName}</h2>
              <p className="text-sm text-fg-muted">
                {experience.departmentName}
                {experience.authorRole ? ` · ${t(`role.${experience.authorRole}`)}` : ''}
              </p>
              {experience.whatLearned && (
                <section>
                  <h3 className="font-semibold">{t('learned')}</h3>
                  <p>{experience.whatLearned}</p>
                </section>
              )}
              {experience.advice && (
                <section>
                  <h3 className="font-semibold">{t('advice')}</h3>
                  <p>{experience.advice}</p>
                </section>
              )}
              {experience.processSteps.length > 0 && (
                <section>
                  <h3 className="font-semibold">{t('process')}</h3>
                  <ol>
                    {experience.processSteps.map((step, index) => (
                      <li key={index}>
                        <strong>{step.title}</strong>
                        <p>{step.description}</p>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              {experience.interviewQuestions.length > 0 && (
                <section>
                  <h3 className="font-semibold">{t('questions')}</h3>
                  <ul>
                    {experience.interviewQuestions.map((question, index) => (
                      <li key={index}>{question}</li>
                    ))}
                  </ul>
                </section>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
