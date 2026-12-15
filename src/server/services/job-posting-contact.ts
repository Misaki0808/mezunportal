import 'server-only';
import messages from '../../../messages/tr.json';

import {
  JOB_POSTING_CONTACT_NOT_REQUESTABLE,
  jobPostingContactPreviewSchema,
  previewJobPostingContactSchema,
  requestJobPostingContactOutputSchema,
  requestJobPostingContactSchema,
  type JobPostingContactPreview,
  type PreviewJobPostingContactInput,
  type RequestJobPostingContactInput,
  type RequestJobPostingContactOutput,
} from '@/contracts/job-postings';
import { codedNotFound, codedValidation } from '@/lib/errors';

import { requestableFieldsOf, sendContactRequest } from './contactRequest';
import { resolveContactAuthor, type JobPostingDeps } from './job-postings';
import { RATE_LIMITS, consumeRateLimit } from './rateLimit';
import { hasRequestBlock } from './request-block';

/**
 * İlan üzerinden iletişim talebi (D7; docs/faz2-plan.md P2-04). Okuyucu YAZAR kimliğini hiçbir aşamada görmez: girdi ilan
 * kimliğidir, sunucu yazarı ilandan çözer ve MEVCUT iletişim talebi akışını (`ContactRequest` kaydı, bildirim, olay, hız sınırı)
 * kullanır. Önizleme ad değil ilan başlığı/kurum gösterir; yazarın adı yalnız talep onaylanınca açılır (mevcut D7 akışı).
 */

const nowOf = (deps: JobPostingDeps) => (deps.now ?? (() => new Date()))();

/**
 * Önizleme. Talep edilemeyen her durum (ilan yok/kapsam dışı/açık değil/iletişim yöntemi değil, kendi ilanı, yazar askıda ya da
 * silinmiş, açık alan yok) TEK genel yanıta düşer. Hız sınırı önce: ilan kimliği taraması yavaşlar.
 */
export async function previewJobPostingContact(
  deps: JobPostingDeps,
  userId: string,
  input: PreviewJobPostingContactInput,
): Promise<JobPostingContactPreview> {
  const parsed = previewJobPostingContactSchema.parse(input);
  await consumeRateLimit(deps.db, RATE_LIMITS.contactPreview, userId, nowOf(deps));
  const target = await resolveContactAuthor(deps, userId, parsed.jobPostingId);
  // Olumsuz durumlarda da aynı sorgu akışını uygula (süre farkı kaba azaltılır; sabit süre garantisi değildir).
  const fields = await requestableFieldsOf(deps.db, target?.authorId ?? userId, nowOf(deps));
  if (
    !target ||
    target.authorId === userId ||
    fields.length === 0 ||
    (await hasRequestBlock(deps.db, userId, target.authorId))
  )
    return JOB_POSTING_CONTACT_NOT_REQUESTABLE;
  return jobPostingContactPreviewSchema.parse({
    canRequest: true,
    postingTitle: target.title,
    organizationName: target.organizationName,
    requestableFields: fields,
  });
}

/** İlanın yazarına iletişim talebi gönderir; yazarın adı/kimliği çıktıda yoktur. */
export async function requestJobPostingContact(
  deps: JobPostingDeps,
  userId: string,
  input: RequestJobPostingContactInput,
): Promise<RequestJobPostingContactOutput> {
  const parsed = requestJobPostingContactSchema.parse(input);
  const target = await resolveContactAuthor(deps, userId, parsed.jobPostingId);
  if (!target) throw codedNotFound('RESOURCE_NOT_FOUND');
  if (target.authorId === userId) throw codedValidation('CONTACT_REQUEST_SELF');
  const sent = await sendContactRequest(
    deps.db,
    userId,
    {
      targetUserId: target.authorId,
      fields: parsed.fields,
      // Not olduğu gibi (kırpılmış, NFC) saklanır; ilan başlığı ve kurum aşağıdaki kaynak alanlarında ayrı durur.
      message: parsed.message ?? null,
    },
    nowOf(deps),
    // D7: kaynak sunucuda yazılır; talep eden onaydan önce yazarın adını/kimliğini görmez.
    {
      source: 'JOB_POSTING',
      jobPostingId: parsed.jobPostingId,
      title: target.title,
      // Proje / ekip arkadaşı ilanında ekip adı isteğe bağlıdır; talep özeti (DB CHECK: dolu) türün adıyla tamamlanır.
      organization: target.organizationName ?? messages.jobs.PROJECT,
    },
  );
  return requestJobPostingContactOutputSchema.parse({
    requestId: sent.requestId,
    status: 'PENDING',
  });
}
