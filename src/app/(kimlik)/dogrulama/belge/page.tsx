import { getTranslations } from 'next-intl/server';

import { ErrorState, PageHeader } from '@/components/ui';
import { getVerificationState, listSelectableDepartments } from '@/server/actions/auth';
import { uploadGraduationDocument } from '@/server/actions/graduation-document';
import { requireUser } from '@/server/permissions';
import { guardPage } from '@/server/permissions/page-guard';

import { VerificationPanel } from '../verification-panel';
import { DocumentForm } from './document-form';

export const dynamic = 'force-dynamic';
export default async function GraduationDocumentPage() {
  const guarded = await guardPage('page.graduationDocument', requireUser);
  if (!guarded.ok) return <ErrorState errorCode={guarded.errorCode} />;
  const t = await getTranslations('authScreens.document');
  // Doğrulanmış ya da incelemede olan kullanıcıya form değil durum ekranı gösterilir (sunucu zaten yeni belgeyi reddeder).
  const state = await getVerificationState().catch(() => null);
  if (state?.ok && (state.data.status === 'VERIFIED' || state.data.status === 'AWAITING_REVIEW'))
    return <VerificationPanel state={state.data} />;
  const result = await listSelectableDepartments().catch(() => null);
  if (!result) return <ErrorState errorCode="SERVER_UNEXPECTED" />;
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  return (
    <div className="flex min-h-[calc(100dvh-8rem)] w-full max-w-lg flex-col">
      <PageHeader
        className="mb-8"
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description')}
      >
        <p className="mt-4 rounded-card bg-surface p-4 text-base text-fg-muted">{t('privacy')}</p>
      </PageHeader>
      <DocumentForm departments={result.data.departments} submit={uploadGraduationDocument} />
    </div>
  );
}
