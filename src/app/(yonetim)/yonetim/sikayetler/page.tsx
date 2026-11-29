import { unstable_rethrow } from 'next/navigation';
import { adminAccess } from '@/components/admin/access';
import { MessageReports } from '@/components/admin/message-reports';
import { AdminReports } from '@/components/admin/reports';
import { ErrorState } from '@/components/ui';
import { listAdminReports } from '@/server/actions/admin';
import { resolveExperienceReport } from '@/server/actions/experience';
import { listJobPostingReports } from '@/server/actions/job-postings';
import { listMessageReports, resolveMessageReport } from '@/server/actions/messaging';
import { listHavuzModeration } from '@/server/actions/havuz';
export const dynamic = 'force-dynamic';
export default async function ReportsPage() {
  const access = await adminAccess('reports');
  if (!access.ok) return <ErrorState errorCode={access.errorCode} />;
  const result = await listAdminReports({}).catch(() => null);
  if (!result) return <ErrorState errorCode="SERVER_UNEXPECTED" />;
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  const jobs = await listJobPostingReports({}).catch(() => null);
  if (!jobs) return <ErrorState errorCode="SERVER_UNEXPECTED" />;
  if (!jobs.ok) return <ErrorState errorCode={jobs.errorCode} />;
  const havuz = await listHavuzModeration().catch((error: unknown) => {
    unstable_rethrow(error);
    return null;
  });
  if (!havuz) return <ErrorState errorCode="SERVER_UNEXPECTED" />;
  if (!havuz.ok) return <ErrorState errorCode={havuz.errorCode} />;
  const messages = await listMessageReports({}).catch((error: unknown) => {
    unstable_rethrow(error);
    return null;
  });
  if (!messages) return <ErrorState errorCode="SERVER_UNEXPECTED" />;
  if (!messages.ok) return <ErrorState errorCode={messages.errorCode} />;
  return (
    <>
      <AdminReports
        initial={result.data}
        jobReports={jobs.data}
        havuzReports={havuz.data.reports}
        list={listAdminReports}
        resolve={resolveExperienceReport}
      />
      <MessageReports
        initial={messages.data}
        actions={{ list: listMessageReports, resolve: resolveMessageReport }}
      />
    </>
  );
}
