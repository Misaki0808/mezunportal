'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { SavedJobPostingPage } from '@/contracts/job-postings';
import { EmptyState, PageHeader, Pagination, buttonClasses } from '@/components/ui';
import { PostingCard, PostingSections } from './list';
import { savedPostingsHref, savedPostingsQuery } from './model';

export function SavedPostingList({ page }: { page: SavedJobPostingPage }) {
  const t = useTranslations('jobs');
  return (
    <div className="w-full">
      <PageHeader className="mb-3 sm:mb-8" title={t('savedSection')} />
      <PostingSections />
      {page.items.length > 0 ? (
        <div className="grid gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
          {page.items.map((posting) => (
            <PostingCard
              key={posting.id}
              posting={posting}
              listQuery={savedPostingsQuery(page.page)}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          title={t('savedEmptyTitle')}
          description={t('savedEmptyDescription')}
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
