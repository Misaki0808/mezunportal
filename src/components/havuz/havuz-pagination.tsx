'use client';
import { Pagination } from '@/components/ui';
export function HavuzPagination({
  page,
  pageCount,
  query,
}: {
  page: number;
  pageCount: number;
  query: string;
}) {
  return (
    <Pagination
      page={page}
      pageCount={pageCount}
      hrefFor={(next) => {
        const params = new URLSearchParams(query);
        if (next > 1) params.set('page', String(next));
        else params.delete('page');
        return `/havuz${params.size ? `?${params}` : ''}`;
      }}
    />
  );
}
