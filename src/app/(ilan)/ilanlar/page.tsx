import { redirect } from 'next/navigation';
import { PostingList } from '@/components/job-postings/list';
import { SavedPostingList } from '@/components/job-postings/saved-list';
import {
  mayPost,
  parseJobFilters,
  savedPostingPage,
  savedPostingsHref,
  submittedPostingId,
} from '@/components/job-postings/model';
import { ErrorState } from '@/components/ui';
import { requireVerifiedMember } from '@/server/permissions';
import { isCodedError } from '@/lib/errors';
import { lastPageIfPast } from '@/lib/list-params';
import {
  getJobPostingFilterOptions,
  listSavedJobPostings,
  searchJobPostings,
} from '@/server/actions/job-postings';
import { listSearchSectors } from '@/server/actions/search';
export const dynamic = 'force-dynamic';
export default async function PostingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw))
    if (typeof value === 'string') params.set(key, value);
  const savedPage = savedPostingPage(params);
  if (savedPage !== undefined) {
    const focusId = submittedPostingId(raw.ilan);
    const result = await listSavedJobPostings({ page: savedPage, ...(focusId && { focusId }) });
    if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
    const { page, total, pageSize } = result.data;
    const last = lastPageIfPast(page, total, pageSize);
    if (last !== null) redirect(savedPostingsHref(last));
    return <SavedPostingList page={result.data} focusId={focusId} />;
  }
  const [actor, options, sectors] = await Promise.all([
    requireVerifiedMember().then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({
        ok: false as const,
        errorCode: isCodedError(error) ? error.code : ('SERVER_UNEXPECTED' as const),
      }),
    ),
    getJobPostingFilterOptions().catch(() => null),
    listSearchSectors().catch(() => null),
  ]);
  if (!actor.ok) return <ErrorState errorCode={actor.errorCode} />;
  if (!sectors) return <ErrorState errorCode="SERVER_UNEXPECTED" />;
  if (!sectors.ok) return <ErrorState errorCode={sectors.errorCode} />;
  if (!options) return <ErrorState errorCode="SERVER_UNEXPECTED" />;
  if (!options.ok) return <ErrorState errorCode={options.errorCode} />;
  const filters = parseJobFilters(params, options.data.organizations);
  const result = await searchJobPostings(filters).catch(() => null);
  if (!result) return <ErrorState errorCode="SERVER_UNEXPECTED" />;
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  // Aralık dışı sayfa (ör. ?page=999): 404 değil, son geçerli sayfaya yönlendirilir.
  const last = lastPageIfPast(filters.page ?? 1, result.data.total, result.data.pageSize);
  if (last !== null) {
    const next = new URLSearchParams(params);
    if (last > 1) next.set('page', String(last));
    else next.delete('page');
    redirect(`/ilanlar${next.size ? `?${next}` : ''}`);
  }
  return (
    <PostingList
      key={JSON.stringify(filters)}
      page={result.data}
      filters={filters}
      options={options.data}
      sectors={sectors.data.sectors}
      canPost={mayPost(actor.value.facts.memberships, new Date())}
    />
  );
}
