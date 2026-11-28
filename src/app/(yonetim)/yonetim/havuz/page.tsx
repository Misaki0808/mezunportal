import { getTranslations } from 'next-intl/server';
import { unstable_rethrow } from 'next/navigation';
import { AdminFrame } from '@/components/admin/frame';
import { HavuzModeration } from '@/components/havuz/havuz-moderation';
import { ErrorState } from '@/components/ui';
import { listHavuzModeration } from '@/server/actions/havuz';
export const dynamic = 'force-dynamic';
export default async function HavuzModerationPage() {
  const result = await listHavuzModeration().catch((error: unknown) => {
    unstable_rethrow(error);
    return null;
  });
  if (!result) return <ErrorState errorCode="SERVER_UNEXPECTED" />;
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  const t = await getTranslations('havuz');
  return (
    <AdminFrame title={t('moderationTitle')} description={t('moderationDescription')}>
      <HavuzModeration queue={result.data} />
    </AdminFrame>
  );
}
