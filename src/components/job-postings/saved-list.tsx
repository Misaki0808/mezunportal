'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import type { SavedJobPostingPage } from '@/contracts/job-postings';
import { Badge, Card, EmptyState, PageHeader, Pagination, buttonClasses } from '@/components/ui';
import { PostingCard, PostingSections } from './list';
import { formatDeadline, savedPostingsHref, savedPostingsQuery } from './model';
import { SavePostingButton } from './save-posting-button';

export function SavedPostingList({
  page,
  focusId,
}: {
  page: SavedJobPostingPage;
  focusId?: string;
}) {
  const t = useTranslations('jobs');
  const targetId = focusId ? `saved-posting-${focusId}` : undefined;
  useEffect(() => {
    if (!targetId) return;
    const card = document.getElementById(targetId);
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: 'center' });
  }, [targetId]);
  return (
    <div className="w-full">
      <PageHeader className="mb-3 sm:mb-8" title={t('savedSection')} />
      <PostingSections />
      {page.items.length > 0 ? (
        <div className="grid gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
          {page.items.map((posting) =>
            posting.closed ? (
              <Card
                as="article"
                key={posting.id}
                id={`saved-posting-${posting.id}`}
                tabIndex={posting.id === focusId ? -1 : undefined}
                className="flex min-w-0 items-start justify-between gap-3 focus:outline-2 focus:outline-primary"
              >
                <div className="min-w-0 space-y-1">
                  <Badge>{t('savedClosed')}</Badge>
                  <h2 className="wrap-anywhere text-lg font-semibold">{posting.title}</h2>
                  {posting.organizationName && (
                    <p className="wrap-anywhere text-sm text-fg-muted">
                      {posting.organizationName}
                    </p>
                  )}
                  <p className="text-sm text-fg-muted">
                    <time dateTime={posting.closedOn}>{formatDeadline(posting.closedOn)}</time>
                  </p>
                </div>
                <SavePostingButton
                  postingId={posting.id}
                  title={posting.title}
                  initialSaved
                  removeOnly
                />
              </Card>
            ) : (
              <PostingCard
                key={posting.id}
                posting={posting}
                listQuery={savedPostingsQuery(page.page)}
              />
            ),
          )}
        </div>
      ) : (
        <EmptyState
          title={t(page.hasSavedPostings ? 'savedUnavailableTitle' : 'savedEmptyTitle')}
          description={page.hasSavedPostings ? undefined : t('savedEmptyDescription')}
          action={
            <Link href="/ilanlar" className={buttonClasses()}>
              {t('browsePostings')}
            </Link>
          }
        />
      )}
      <Pagination
        className="mt-6"
        page={page.page}
        pageCount={Math.ceil(page.total / page.pageSize)}
        hrefFor={savedPostingsHref}
      />
    </div>
  );
}
