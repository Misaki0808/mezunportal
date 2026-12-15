'use client';
import { AdminFrame } from '@/components/admin/frame';
import { AdminList, AdminListItem } from '@/components/admin/list';
import Link from 'next/link';
import { useHydrated } from '@/hooks/use-hydrated';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useQueueFocus } from '@/components/admin/use-queue-focus';
import { useRefillWhenEmpty } from '@/components/admin/use-refill-when-empty';
import {
  jobPostingSectionOf,
  parseApplyUrl,
  reviewJobPostingSchema,
  type JobApplyMethod,
} from '@/contracts/job-postings';
import { ADMIN_REASON_MAX, ADMIN_REASON_MIN } from '@/contracts/admin';
import { userTextLength } from '@/lib/user-text';
import { formatDeadline } from './model';

const sectionOf = (item: { applyMethod: JobApplyMethod | null }) =>
  jobPostingSectionOf(item.applyMethod);
import type {
  CloseJobPostingOutput,
  JobPostingIdInput,
  MyJobPostingPage,
  ListMyJobPostingsInput,
  ListJobPostingModerationQueueInput,
  JobPostingModerationPage,
  ReviewJobPostingInput,
  ReviewJobPostingOutput,
} from '@/contracts/job-postings';
import type { ActionResult } from '@/contracts/result';
import {
  BackLink,
  Badge,
  Button,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Textarea,
  buttonClasses,
  cn,
  useToast,
} from '@/components/ui';

export function MyPostings({
  initial,
  focusId,
  canPost,
  editableDepartmentIds,
  close,
  list,
}: {
  initial: MyJobPostingPage;
  focusId?: string;
  /** Sınıfı yetmeyen öğrencide (eski taslağı olsa da) oluşturma eylemleri gizlenir; varsayılan yok (kapalı başlar). */
  canPost: boolean;
  /** Sunucunun yazarlık kuralından gelen bölüm listesi; sonradan yüklenen kartlarda da geçerli. */
  editableDepartmentIds: readonly string[];
  list: (input: ListMyJobPostingsInput) => Promise<ActionResult<MyJobPostingPage>>;
  close: (input: JobPostingIdInput) => Promise<ActionResult<CloseJobPostingOutput>>;
}) {
  const hydrated = useHydrated();
  const t = useTranslations('jobs');
  const errors = useTranslations('errors.codes');
  const router = useRouter();
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [choice, setChoice] = useState<string>();
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const { rootRef, complete } = useQueueFocus(pending);
  const targetRef = useRef<HTMLLIElement>(null);
  const [highlighted, setHighlighted] = useState(Boolean(focusId));
  useEffect(() => {
    const target = targetRef.current;
    if (!target) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center', behavior: reducedMotion ? 'instant' : 'smooth' });
    const timer = window.setTimeout(() => setHighlighted(false), 1800);
    return () => window.clearTimeout(timer);
  }, [focusId]);
  function loadMore() {
    if (!cursor) return;
    start(async () => {
      const result = await list({ cursor }).catch(
        () => ({ ok: false, errorCode: 'SERVER_UNEXPECTED' }) as const,
      );
      if (!result.ok) {
        setError(errors(result.errorCode));
        return;
      }
      setItems((items) => [
        ...items,
        ...result.data.items.filter((item) => !items.some((row) => row.id === item.id)),
      ]);
      setCursor(result.data.nextCursor);
    });
  }
  function confirm() {
    if (!choice) return;
    // Önceki denemenin hatası, bu deneme başarılı olunca sayfada kalmasın.
    setError('');
    start(async () => {
      const result = await close({ postingId: choice }).catch(
        () => ({ ok: false, errorCode: 'SERVER_UNEXPECTED' }) as const,
      );
      if (!result.ok) {
        setError(errors(result.errorCode));
        return;
      }
      // Kapatılan ilanın düğmesi kalkar; odak gövdeye düşmesin, sıradaki ilanın eylemine ya da başlığa gitsin.
      complete(choice);
      setItems((all) =>
        all.map((item) => (item.id === choice ? { ...item, status: 'CLOSED' } : item)),
      );
      setChoice(undefined);
      router.refresh();
    });
  }
  return (
    <div ref={rootRef} data-hydrated={hydrated ? 'true' : undefined} className="w-full min-w-0">
      <BackLink href="/ilanlar">{t('back')}</BackLink>
      <PageHeader
        className="mb-7"
        title={t('listTitle')}
        actions={
          canPost && items.length > 0 ? (
            <Link href="/ilanlar/yeni" className={buttonClasses()}>
              {t('post')}
            </Link>
          ) : undefined
        }
      />
      {!canPost && <p className="mb-6 text-sm text-fg-muted">{t('studentReason')}</p>}
      {items.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {items.map((item) => (
            <li
              key={item.id}
              ref={item.id === focusId ? targetRef : undefined}
              tabIndex={item.id === focusId ? -1 : undefined}
              data-queue-row={item.id}
              className={cn(
                'flex min-w-0 flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-card',
                item.id === focusId && highlighted && 'ring-2 ring-primary',
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-fg-muted">
                    {item.organizationName ?? '—'}
                  </p>
                  <h2 className="mt-1 break-words text-xl font-bold">
                    {item.title ?? t('draftEmpty')}
                  </h2>
                </div>
                <Badge
                  tone={
                    item.status === 'PUBLISHED'
                      ? 'success'
                      : item.status === 'REJECTED'
                        ? 'danger'
                        : item.status === 'PENDING'
                          ? 'info'
                          : 'neutral'
                  }
                >
                  {t(`status.${item.status}`)}
                </Badge>
              </div>
              {sectionOf(item) && (
                <p className="text-sm text-fg-muted" data-posting-section={sectionOf(item)}>
                  {t(sectionOf(item) === 'PERSONAL' ? 'sectionPersonalOne' : 'sectionExternalOne')}
                  {' · '}
                  {t(item.kind)}
                </p>
              )}
              {item.publishedAt && item.matchReach && (
                <p className="text-sm text-fg-muted">
                  {item.matchReach.belowThreshold
                    ? t('reachFew')
                    : t('reachCount', { count: item.matchReach.count })}
                </p>
              )}
              {item.moderationNote && (
                <p className="break-words rounded-control bg-accent-soft p-3 text-sm text-on-accent-soft">
                  {t('moderationReason', { reason: item.moderationNote })}
                </p>
              )}
              <div className="mt-auto flex flex-wrap gap-3">
                {editableDepartmentIds.includes(item.departmentId) &&
                  (item.status === 'DRAFT' || item.status === 'REJECTED') && (
                    <Link
                      href={`/ilanlar/${encodeURIComponent(item.id)}/duzenle`}
                      className={buttonClasses({ variant: 'secondary' })}
                    >
                      {t('edit')}
                    </Link>
                  )}
                {(item.status === 'PENDING' || item.status === 'PUBLISHED') && (
                  <Button
                    data-queue-action
                    variant="danger-outline"
                    onClick={() => {
                      setError('');
                      setChoice(item.id);
                    }}
                  >
                    {t('close')}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title={t('listEmpty')}
          action={
            canPost ? (
              <Link href="/ilanlar/yeni" className={buttonClasses()}>
                {t('post')}
              </Link>
            ) : undefined
          }
        />
      )}
      {cursor && (
        <Button variant="secondary" loading={pending} onClick={loadMore}>
          {t('loadMore')}
        </Button>
      )}
      {error && !choice && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <Modal
        open={!!choice}
        onClose={() => setChoice(undefined)}
        title={t('close')}
        description={t('closeConfirm')}
        footer={
          <>
            <Button variant="danger" loading={pending} onClick={confirm}>
              {t('close')}
            </Button>
            <Button variant="secondary" onClick={() => setChoice(undefined)}>
              {t('cancel')}
            </Button>
          </>
        }
      >
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
      </Modal>
    </div>
  );
}
export function PostingModeration({
  initial,
  review,
  list,
}: {
  initial: JobPostingModerationPage;
  list: (
    input: ListJobPostingModerationQueueInput,
  ) => Promise<ActionResult<JobPostingModerationPage>>;
  review: (input: ReviewJobPostingInput) => Promise<ActionResult<ReviewJobPostingOutput>>;
}) {
  const hydrated = useHydrated();
  const t = useTranslations('jobs');
  const errors = useTranslations('errors.codes');
  const admin = useTranslations('admin');
  const formText = useTranslations('formText');
  const router = useRouter();
  const toast = useToast();
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [choice, setChoice] = useState<{ id: string; decision: 'PUBLISH' | 'REJECT' }>();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const { rootRef, complete } = useQueueFocus(pending);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  function loadMore() {
    if (!cursor) return;
    start(async () => {
      const result = await list({ cursor }).catch(
        () => ({ ok: false, errorCode: 'SERVER_UNEXPECTED' }) as const,
      );
      if (!result.ok) {
        setError(errors(result.errorCode));
        return;
      }
      setItems((items) => [...items, ...result.data.items]);
      setCursor(result.data.nextCursor);
    });
  }
  useRefillWhenEmpty({ empty: items.length === 0, cursor, busy: pending, load: loadMore });
  function confirm() {
    if (!choice) return;
    // Her denemede önceki hata silinir: doğrulama hatası düzeltilip karar verilince ekranda kalmaz.
    setError('');
    const parsed = reviewJobPostingSchema.safeParse(
      choice.decision === 'PUBLISH'
        ? { postingId: choice.id, decision: 'PUBLISH' }
        : { postingId: choice.id, decision: 'REJECT', reason },
    );
    if (!parsed.success) {
      setError(
        userTextLength(reason) < ADMIN_REASON_MIN
          ? admin('reasonInvalid')
          : formText('tooLong', { max: ADMIN_REASON_MAX }),
      );
      reasonRef.current?.focus();
      return;
    }
    start(async () => {
      const result = await review(parsed.data).catch(
        () => ({ ok: false, errorCode: 'SERVER_UNEXPECTED' }) as const,
      );
      if (!result.ok) {
        setError(errors(result.errorCode));
        return;
      }
      complete(choice.id);
      setItems((all) => all.filter((item) => item.id !== choice.id));
      setChoice(undefined);
      toast.show({
        message: t(choice.decision === 'PUBLISH' ? 'published' : 'rejected'),
        tone: 'success',
      });
      router.refresh();
    });
  }
  return (
    <div ref={rootRef} data-hydrated={hydrated ? 'true' : undefined}>
      <AdminFrame title={t('moderationTitle')}>
        {items.length || cursor ? (
          <AdminList>
            {items.map((item) => (
              <AdminListItem
                key={item.id}
                data-queue-row={item.id}
                className="lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-x-6"
              >
                <div className="flex flex-wrap gap-2">
                  <Badge tone="warning" className="w-fit">
                    {t('status.PENDING')}
                  </Badge>
                  <Badge tone="info" className="w-fit" data-posting-section={sectionOf(item)}>
                    {t(
                      sectionOf(item) === 'PERSONAL' ? 'sectionPersonalOne' : 'sectionExternalOne',
                    )}
                  </Badge>
                  <Badge tone="category" className="w-fit">
                    {t(item.kind)}
                  </Badge>
                </div>
                <p className="mt-2 break-words text-sm text-fg-muted">
                  {item.organizationName ? `${item.organizationName} · ` : ''}
                  {t('reviewedBy', { name: item.author.displayName })}
                  {item.author.role === 'STUDENT' && ` (${t('roleStudent')})`}
                </p>
                <h2 className="mt-2 break-words text-xl font-bold">{item.title}</h2>
                <p className="mt-3 whitespace-pre-wrap break-words">{item.description}</p>
                {item.applyMethod === 'URL' && item.applyUrl && parseApplyUrl(item.applyUrl) && (
                  <p className="mt-3 break-all text-sm">
                    <span className="text-fg-muted">{t('applyUrl')}: </span>
                    <a
                      href={parseApplyUrl(item.applyUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center text-primary underline underline-offset-4"
                    >
                      {item.applyUrl}
                      <span className="sr-only"> {t('newTab')}</span>
                    </a>
                  </p>
                )}
                <p className="mt-3 text-sm text-fg-muted">
                  {item.targetDepartments.map((d) => d.name).join(', ')} ·{' '}
                  {item.deadlineOn ? formatDeadline(item.deadlineOn) : '—'}
                </p>
                <div className="mt-5 flex flex-col gap-3 sm:flex-row lg:col-start-2 lg:row-start-1 lg:row-span-5 lg:mt-0">
                  <Button
                    data-queue-action
                    onClick={() => {
                      setError('');
                      setChoice({ id: item.id, decision: 'PUBLISH' });
                    }}
                  >
                    {t('publish')}
                  </Button>
                  <Button
                    data-queue-action
                    variant="danger-outline"
                    onClick={() => {
                      setReason('');
                      setError('');
                      setChoice({ id: item.id, decision: 'REJECT' });
                    }}
                  >
                    {t('reject')}
                  </Button>
                </div>
              </AdminListItem>
            ))}
          </AdminList>
        ) : (
          <EmptyState title={t('moderationEmpty')} />
        )}
        {cursor && (
          <Button variant="secondary" loading={pending} onClick={loadMore}>
            {t('loadMore')}
          </Button>
        )}
        {error && !choice && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <Modal
          open={!!choice}
          onClose={() => setChoice(undefined)}
          title={t(choice?.decision === 'REJECT' ? 'reject' : 'publish')}
          description={
            choice ? t(choice.decision === 'REJECT' ? 'rejectText' : 'publishText') : undefined
          }
          footer={
            <>
              <Button
                variant={choice?.decision === 'REJECT' ? 'danger' : 'primary'}
                loading={pending}
                onClick={confirm}
              >
                {t(choice?.decision === 'REJECT' ? 'rejectConfirm' : 'confirm')}
              </Button>
              <Button variant="secondary" onClick={() => setChoice(undefined)}>
                {t('cancel')}
              </Button>
            </>
          }
        >
          {choice?.decision === 'REJECT' && (
            <Field
              label={t('reason')}
              required
              error={error}
              hint={formText('counter', { count: userTextLength(reason), max: ADMIN_REASON_MAX })}
            >
              {(p) => (
                <Textarea
                  {...p}
                  ref={reasonRef}
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setError('');
                  }}
                />
              )}
            </Field>
          )}
          {error && choice?.decision !== 'REJECT' && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
        </Modal>
      </AdminFrame>
    </div>
  );
}
