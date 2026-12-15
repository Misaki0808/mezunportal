'use client';

import Link from 'next/link';
import messages from '../../../messages/tr.json';
import { useTranslations } from 'next-intl';
import type {
  JobPostingCard,
  JobPostingPage,
  SearchJobPostingsInput,
  JobPostingFilterOptions,
} from '@/contracts/job-postings';
import { Card, Badge, IconChip, EmptyState, Pagination, buttonClasses } from '@/components/ui';
import { PostingFilters } from './filters';
import { SharedBy } from './shared-by';
import { SECTION_PARAM, savedPostingsHref, savedPostingsQuery, sectionHref } from './model';
import { SavePostingButton } from './save-posting-button';

export function PostingCard({
  posting,
  savedPage,
}: {
  posting: JobPostingCard;
  savedPage?: number;
}) {
  const savedQuery = savedPage ? savedPostingsQuery(savedPage) : '';
  const href = `/ilanlar/${encodeURIComponent(posting.id)}${savedQuery}`;
  const t = useTranslations('jobs');
  const ui = useTranslations('ui');
  const tagLabels = useTranslations('profileTags');
  const initials = (posting.organizationName ?? posting.title)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toLocaleUpperCase('tr-TR');
  return (
    <Card
      as="article"
      padding="none"
      className="group flex min-w-0 flex-col gap-1 rounded-card border border-border bg-surface p-2 shadow-sm transition-[translate,box-shadow] hover:-translate-y-0.5 sm:gap-5 hover:shadow-md motion-reduce:transform-none sm:p-6"
    >
      <div className="flex min-w-0 items-start gap-3 sm:gap-4">
        <IconChip
          tone={posting.kind === 'JOB' ? 'success' : 'primary'}
          className="rounded-control font-bold sm:size-14 sm:text-lg"
        >
          {initials}
        </IconChip>
        <div className="min-w-0 flex-1">
          {/* Proje / ekip arkadaşı ilanında girişim/ekip adı isteğe bağlıdır; boşsa satır çizilmez. */}
          {posting.organizationName && (
            <p
              className="text-xs font-semibold text-fg-muted sm:text-sm"
              title={posting.organizationName}
            >
              {/* Kurum adı telefonda en çok 2 satır (sonra üç nokta); metin iç kutuda kısalır, bağlantı inline-flex olduğundan bağlantıda değil. */}
              {posting.companyId ? (
                <Link
                  className="inline-flex min-h-11 max-w-full items-center underline decoration-border-control underline-offset-4"
                  href={`/sirketler/${posting.companyId}`}
                >
                  <span className="line-clamp-2 min-w-0 break-words sm:line-clamp-none">
                    {posting.organizationName}
                  </span>
                </Link>
              ) : (
                <span className="line-clamp-2 break-words sm:line-clamp-none">
                  {posting.organizationName}
                </span>
              )}
            </p>
          )}
          <h2 className="mt-0.5 break-words text-lg font-bold leading-tight text-fg sm:mt-1 sm:text-xl">
            <Link
              className="press-control flex min-h-11 items-center rounded-sm focus-visible:outline-2 focus-visible:outline-primary"
              href={href}
            >
              <span className="line-clamp-2 sm:line-clamp-none">{posting.title}</span>
              <span aria-hidden="true" className="ml-auto pl-2 text-primary sm:hidden">
                →
              </span>
            </Link>
          </h2>
        </div>
        {posting.saved !== undefined && (
          <SavePostingButton
            postingId={posting.id}
            title={posting.title}
            initialSaved={posting.saved}
          />
        )}
      </div>
      <div className="flex flex-wrap gap-1.5 sm:gap-2">
        <Badge title={posting.location ?? undefined} className="max-w-full">
          {/* Rozet inline-flex olduğundan `truncate` kapsayıcıda üç nokta çizmez; metin kendi kutusunda kesilir. */}
          <span className="min-w-0 truncate">
            {posting.location ?? (posting.isRemote ? t('remoteLabel') : t('unknownLocation'))}
          </span>
        </Badge>
        {posting.location && posting.isRemote && <Badge tone="category">{t('remoteLabel')}</Badge>}
        <Badge tone={posting.daysLeft <= 7 ? 'accent' : 'info'}>
          {posting.daysLeft === 0 ? t('today') : t('daysLeft', { count: posting.daysLeft })}
        </Badge>
        <Badge tone="category">{t(posting.kind)}</Badge>
      </div>
      {!!posting.matchTags?.length && (
        <div className="flex min-w-0 items-center gap-1.5 text-xs sm:flex-col sm:items-start sm:gap-2">
          <p className="shrink-0 font-semibold">{t('whyMatch')}</p>
          <div className="flex min-w-0 gap-1 overflow-x-auto sm:flex-wrap sm:gap-2">
            {posting.matchTags.map((tag) => (
              <Badge key={tag.slug} tone="info" className="max-w-full shrink-0">
                {tag.label ??
                  (tag.slug in messages.profileTags
                    ? tagLabels(tag.slug as keyof typeof messages.profileTags)
                    : tag.slug)}
              </Badge>
            ))}
          </div>
        </div>
      )}
      <div className="mt-auto flex min-w-0 items-end justify-between gap-3 border-t border-border pt-2 sm:flex-wrap sm:pt-4">
        <p
          className="min-w-0 truncate text-xs text-fg-muted sm:break-words sm:whitespace-normal sm:text-sm"
          title={posting.targetDepartments.map((d) => d.name).join(', ')}
        >
          <span className="sr-only font-semibold sm:not-sr-only">{t('target')}:</span>{' '}
          {posting.targetDepartments.map((d) => d.name).join(', ')}
        </p>
        <SharedBy
          posting={posting}
          className="min-w-0 max-w-[55%] break-words text-right text-xs text-fg-muted sm:order-first sm:max-w-full sm:basis-full sm:text-left sm:text-sm"
        />
        <Link
          href={href}
          aria-label={ui('namedAction', { action: t('open'), target: posting.title })}
          className="press-control hidden min-h-11 shrink-0 sm:inline-flex items-center gap-1 font-semibold text-primary hover:underline"
        >
          {t('open')} <span aria-hidden="true">→</span>
        </Link>
      </div>
    </Card>
  );
}
export function PostingSections({
  filters = {},
  page,
}: {
  filters?: SearchJobPostingsInput;
  page?: Pick<JobPostingPage, 'section' | 'counts'>;
}) {
  const t = useTranslations('jobs');
  const tabs = [
    {
      section: 'PERSONAL',
      label: t('sectionPersonal'),
      count: page?.counts.personal,
      href: sectionHref(filters, 'PERSONAL'),
    },
    {
      section: 'EXTERNAL',
      label: t('sectionExternal'),
      count: page?.counts.external,
      href: sectionHref(filters, 'EXTERNAL'),
    },
    { section: 'SAVED', label: t('savedSection'), count: undefined, href: savedPostingsHref() },
  ] as const;
  return (
    <div className="mb-2 sm:mb-5">
      <nav
        aria-label={t('sectionsLabel')}
        className="grid grid-cols-3 gap-1 rounded-card border border-border bg-surface-strong p-1"
      >
        {tabs.map((tab) => {
          const current = tab.section === (page?.section ?? 'SAVED');
          return (
            <Link
              key={tab.section}
              href={tab.href}
              aria-current={current ? 'page' : undefined}
              data-section-tab={tab.section}
              className={`press-control flex min-h-11 min-w-0 flex-wrap content-center items-center justify-center gap-x-1 rounded-control px-1 py-1 text-center text-sm font-semibold leading-tight focus-visible:outline-2 focus-visible:outline-primary sm:gap-x-2 sm:px-2 sm:text-base ${current ? 'bg-primary text-on-primary shadow-sm' : 'text-fg hover:bg-surface'}`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`text-xs sm:text-sm ${current ? 'text-on-primary' : 'text-fg-muted'}`}
                >
                  ({tab.count})
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      {page && (
        <p className="mt-2 hidden text-sm text-fg-muted sm:block">
          {t(page.section === 'PERSONAL' ? 'sectionPersonalHint' : 'sectionExternalHint')}
        </p>
      )}
    </div>
  );
}

export function PostingList({
  page,
  filters,
  options,
  canPost,
  sectors = [],
}: {
  page: JobPostingPage;
  filters: SearchJobPostingsInput;
  options: JobPostingFilterOptions;
  canPost: boolean;
  sectors?: readonly { id: string; name: string }[];
}) {
  const t = useTranslations('jobs');
  const directory = useTranslations('directory');
  const active = useTranslations('ui.activeFilters');
  const section = page.section;
  const sectionParam = SECTION_PARAM[section];
  const otherSection = section === 'PERSONAL' ? ('EXTERNAL' as const) : ('PERSONAL' as const);
  const otherCount = section === 'PERSONAL' ? page.counts.external : page.counts.personal;
  const otherLabel = otherSection === 'PERSONAL' ? 'sectionPersonal' : 'sectionExternal';
  const filtered = Boolean(
    filters.q ||
    filters.departmentId ||
    filters.sectorId ||
    filters.companyId ||
    filters.organizationName ||
    filters.location ||
    filters.kind ||
    filters.remote ||
    filters.withinDays !== undefined,
  );
  function pageHref(target: number) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (
        key !== 'page' &&
        key !== 'pageSize' &&
        key !== 'section' &&
        value !== undefined &&
        value !== false
      )
        params.set(key, String(value));
    }
    params.set('tur', sectionParam);
    if (target > 1) params.set('page', String(target));
    return `/ilanlar${params.size ? `?${params}` : ''}`;
  }
  return (
    <div className="w-full">
      <header className="mb-3 flex items-start justify-between gap-3 sm:mb-8 sm:gap-4">
        <div className="min-w-0 max-w-2xl">
          <p className="sr-only font-semibold text-accent-strong sm:not-sr-only">{t('eyebrow')}</p>
          <h1 className="text-2xl font-bold tracking-tight text-fg sm:mt-2 sm:text-4xl">
            <span className="sm:hidden">{t('compactTitle')}</span>
            <span className="hidden sm:inline">{t('title')}</span>
          </h1>
          {/* Telefonda kısa açıklama (ilk ekrana iki kart sığmalı); tam metin sm ve üstünde. İkisi de kabul garantisi ima etmez. */}
          <p className="hidden min-[390px]:block mt-1 text-sm text-fg-muted sm:mt-3 sm:text-base">
            <span className="hidden min-[390px]:inline sm:hidden">{t('compactSubtitle')}</span>
            <span className="hidden sm:inline">{t(canPost ? 'subtitle' : 'subtitleReader')}</span>
          </p>
          {!canPost && (
            <p className="mt-1 text-xs text-fg-muted sm:text-sm">{t('studentReason')}</p>
          )}
        </div>
        {canPost && (
          <div className="flex shrink-0 flex-col items-stretch gap-1 sm:flex-row sm:gap-3">
            {(page.total > 0 || filtered) && (
              <Link className={buttonClasses()} href="/ilanlar/yeni">
                {t('post')}
              </Link>
            )}
            <Link className={buttonClasses({ variant: 'secondary' })} href="/ilanlarim">
              {t('mine')}
            </Link>
          </div>
        )}
      </header>
      <PostingSections filters={filters} page={page} />
      <PostingFilters
        filters={filters}
        section={section}
        options={options}
        sectors={sectors}
        searchVariant={canPost ? 'secondary' : undefined}
      />
      {(page.total > 0 || filtered) && (
        <p className="mb-2 font-semibold text-fg sm:mb-4">{t('results', { count: page.total })}</p>
      )}
      {page.items.length === 0 && page.total > 0 ? (
        // Aralık dışı sayfa: ilan var ama bu sayfa boş; "henüz ilan yok" demek sayaçla çelişir.
        <div className="rounded-card border border-dashed border-border bg-surface">
          <EmptyState
            title={directory('pageEmptyTitle')}
            description={directory('pageEmptyDescription')}
            action={
              <Link href={pageHref(1)} className={buttonClasses({ variant: 'secondary' })}>
                {directory('firstPage')}
              </Link>
            }
          />
        </div>
      ) : page.items.length ? (
        <div className="grid gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
          {page.items.map((posting) => (
            <PostingCard key={posting.id} posting={posting} />
          ))}
        </div>
      ) : (
        <div className="rounded-card border border-dashed border-border bg-surface">
          <EmptyState
            title={t(
              filtered
                ? 'emptyTitle'
                : otherCount === 0
                  ? 'emptyNoneTitle'
                  : section === 'PERSONAL'
                    ? 'emptyPersonalTitle'
                    : 'emptyExternalTitle',
            )}
            description={
              otherCount > 0
                ? t('otherSectionHint', { section: t(otherLabel), count: otherCount })
                : t(filtered ? 'emptyFiltered' : canPost ? 'emptyBodyPoster' : 'emptyBody')
            }
            action={
              otherCount > 0 ? (
                <Link
                  href={sectionHref(filters, otherSection)}
                  className={buttonClasses({ variant: 'secondary' })}
                >
                  {t('openSection', { section: t(otherLabel) })}
                </Link>
              ) : filtered ? (
                <Link
                  href={`/ilanlar?tur=${sectionParam}`}
                  className={buttonClasses({ variant: 'secondary' })}
                >
                  {active('clear')}
                </Link>
              ) : canPost ? (
                <Link href="/ilanlar/yeni" className={buttonClasses()}>
                  {t('post')}
                </Link>
              ) : (
                <Link href="/profil" className={buttonClasses({ variant: 'secondary' })}>
                  {t('emptyProfile')}
                </Link>
              )
            }
          />
        </div>
      )}
      <Pagination
        className="mt-6"
        page={page.page}
        pageCount={Math.ceil(page.total / page.pageSize)}
        hrefFor={pageHref}
      />
    </div>
  );
}
