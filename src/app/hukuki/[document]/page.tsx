import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getMessages, getTranslations } from 'next-intl/server';
import { CURRENT_CONSENT_VERSIONS } from '@/contracts/privacy';
import { Badge, Card } from '@/components/ui';
const documents = {
  aydinlatma: 'PRIVACY_NOTICE',
  'profil-fotografi': 'PROFILE_PHOTO_VISIBILITY',
  'kullanim-sartlari': 'TERMS_OF_USE',
  'yurt-disi-aktarim': 'CROSS_BORDER_TRANSFER',
  'staj-arayan-gorunurlugu': 'JOB_SEEKER_VISIBILITY',
  'firma-aday-gorunurlugu': 'JOB_SEEKER_COMPANY_VISIBILITY',
} as const;
function renderLegalText(text: string) {
  return text
    .split(/(\[hukuk görüşü gerekir:[^\]]+\])/u)
    .map((part, index) => (index % 2 === 0 ? part : <em key={index}>{part}</em>));
}

export default async function LegalPage({ params }: { params: Promise<{ document: string }> }) {
  const slug = (await params).document;
  if (!Object.hasOwn(documents, slug)) notFound();
  const key = documents[slug as keyof typeof documents];
  const t = await getTranslations('privacyScreens');
  const catalog = await getMessages();
  const sections = Object.entries(
    catalog.privacyScreens.documents[key].sections as Record<
      string,
      { title: string; body?: string; items?: Record<string, string>; noticeLink?: string }
    >,
  );
  const hasOpenQuestions = sections.some(([, { body, items }]) =>
    [body, ...Object.values(items ?? {})].some((text) => text?.includes('[hukuk görüşü gerekir:')),
  );
  return (
    <article className="mx-auto max-w-[72ch] space-y-6 px-5 py-8 [overflow-wrap:anywhere] sm:py-12 [.app-content_&]:px-0">
      <Link
        href="/onay"
        className="press-row inline-flex min-h-11 items-center font-medium text-primary"
      >
        ← {t('legal.back')}
      </Link>
      <div>
        <Badge tone="warning">{t('legal.draft')}</Badge>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">{t(`consent.${key}`)}</h1>
        <p className="mt-3 text-base text-fg-muted">
          {t('legal.version', { version: CURRENT_CONSENT_VERSIONS[key] })}
        </p>
      </div>
      {hasOpenQuestions && (
        <p className="rounded-control bg-warning-soft p-4 text-base text-on-warning-soft">
          {t('legal.placeholder')}
        </p>
      )}
      {sections.length >= 6 && (
        <nav aria-label={t('legal.contents')} className="rounded-control border border-border p-4">
          <p className="font-semibold">{t('legal.contents')}</p>
          <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">
            {sections.map(([id, section]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="press-row inline-flex min-h-11 items-center py-2 text-primary underline underline-offset-4"
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {sections.map(([id, section]) => (
        <Card key={id}>
          <h2 id={id} className="scroll-mt-24 text-lg font-semibold">
            {section.title}
          </h2>
          {section.body && (
            <p className="mt-3 text-base leading-relaxed text-fg-muted">
              {renderLegalText(section.body)}
            </p>
          )}
          {section.items && (
            <ul className="mt-3 list-disc space-y-3 pl-5 text-base leading-relaxed text-fg-muted">
              {Object.values(section.items).map((item) => (
                <li key={item}>{renderLegalText(item)}</li>
              ))}
            </ul>
          )}
          {section.noticeLink && (
            <Link
              href="/hukuki/aydinlatma"
              className="press-row mt-3 inline-flex min-h-11 items-center text-primary underline underline-offset-4"
            >
              {section.noticeLink}
            </Link>
          )}
        </Card>
      ))}
    </article>
  );
}
