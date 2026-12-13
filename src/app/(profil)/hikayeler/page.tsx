import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { EmptyState, ErrorState, PageHeader, buttonClasses } from '@/components/ui';
import { StoryShowcase } from '@/components/alumni-story/showcase';
import { listPublishedStories } from '@/server/actions/alumni-story';
export const dynamic = 'force-dynamic';
export default async function ArchivePage() {
  const t = await getTranslations('alumniStory');
  const result = await listPublishedStories();
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  const { stories, canWrite } = result.data;
  return (
    <div className="w-full min-w-0 max-w-2xl space-y-6">
      <PageHeader title={t('archiveTitle')} description={t('intro')} />
      {stories.length ? (
        stories.map((story) => (
          <StoryShowcase key={`${story.id}-${story.month}`} story={story} showMonth />
        ))
      ) : (
        <EmptyState
          title={t('archiveEmpty')}
          description={t(canWrite ? 'archiveEmptyAlumniHint' : 'archiveEmptyHint')}
          action={
            <Link href={canWrite ? '/hesap/hikayem' : '/deneyimler'} className={buttonClasses()}>
              {t(canWrite ? 'archiveWrite' : 'archiveEmptyAction')}
            </Link>
          }
        />
      )}
    </div>
  );
}
