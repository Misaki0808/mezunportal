import { postingReturnQuery, type PostingSearchParams } from '@/components/job-postings/model';
import { PostingDetail } from '@/components/job-postings/detail';
import { PostingMessageEntry } from '@/components/job-postings/message-entry';
import { ErrorState } from '@/components/ui';
import { requestPostingDetail } from '@/app/detail-route';
import { previewJobPostingContact } from '@/server/actions/job-postings';
export const dynamic = 'force-dynamic';
export default async function DetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<PostingSearchParams>;
}) {
  const listQuery = postingReturnQuery(await searchParams);
  const { id } = await params;
  const result = await requestPostingDetail(id);
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  // Yalnız okuyucuya gerekli alanlar: geçiş dönemindeki servis yanıtından yazar kimliği istemciye geçmez.
  const {
    id: postingId,
    kind,
    title,
    organizationName,
    companyId,
    location,
    isRemote,
    deadlineOn,
    daysLeft,
    applyMethod,
    publishedAt,
    authorKind,
    sourceHost,
    matchTags,
    targetDepartments,
    description,
    applyUrl,
    saved,
  } = result.data;
  const contact =
    applyMethod === 'CONTACT_REQUEST'
      ? await previewJobPostingContact({ jobPostingId: postingId }).catch(() => null)
      : null;
  return (
    <PostingDetail
      listQuery={listQuery}
      messageEntry={
        applyMethod === 'CONTACT_REQUEST' ? (
          <PostingMessageEntry postingId={postingId} />
        ) : undefined
      }
      canRequestContact={contact?.ok === true && contact.data.canRequest}
      posting={{
        id: postingId,
        kind,
        title,
        organizationName,
        companyId,
        location,
        isRemote,
        deadlineOn,
        daysLeft,
        applyMethod,
        publishedAt,
        authorKind,
        sourceHost,
        matchTags,
        targetDepartments,
        description,
        applyUrl,
        saved,
      }}
    />
  );
}
