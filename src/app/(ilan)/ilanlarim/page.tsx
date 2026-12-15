import { submittedPostingId } from '@/components/job-postings/model';
import { MyPostings } from '@/components/job-postings/manage';
import { ErrorState } from '@/components/ui';
import { isCodedError } from '@/lib/errors';
import { requireVerifiedMember } from '@/server/permissions';
import { closeJobPosting, listMyJobPostings } from '@/server/actions/job-postings';
import { postingAuthorRole } from '@/server/rules/jobPosting';
export const dynamic = 'force-dynamic';
export default async function MyPostingsPage({
  searchParams,
}: { searchParams?: Promise<{ ilan?: string | string[] }> } = {}) {
  const focusId = submittedPostingId((await searchParams)?.ilan);
  const [result, actor] = await Promise.all([
    listMyJobPostings(focusId ? { focusId } : {}),
    requireVerifiedMember().then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({
        ok: false as const,
        errorCode: isCodedError(error) ? error.code : ('SERVER_UNEXPECTED' as const),
      }),
    ),
  ]);
  if (!actor.ok) return <ErrorState errorCode={actor.errorCode} />;
  const memberships = actor.value.facts.memberships;
  const now = new Date();
  const editableDepartmentIds = [
    ...new Set(memberships.map((member) => member.departmentId)),
  ].filter((id) => postingAuthorRole(memberships, id, now) !== null);
  return result.ok ? (
    <MyPostings
      key={focusId}
      focusId={focusId}
      initial={result.data}
      canPost={editableDepartmentIds.length > 0}
      editableDepartmentIds={editableDepartmentIds}
      close={closeJobPosting}
      list={listMyJobPostings}
    />
  ) : (
    <ErrorState errorCode={result.errorCode} />
  );
}
