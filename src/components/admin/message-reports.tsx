'use client';

import { useHydrated } from '@/hooks/use-hydrated';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { Button, EmptyState, Field, Modal, Textarea } from '@/components/ui';
import {
  resolveMessageReportSchema,
  type ListMessageReportsInput,
  type MessageReportPage,
  type ResolveMessageReportInput,
  type ResolveMessageReportOutput,
} from '@/contracts/messaging';
import type { ActionResult } from '@/contracts/result';
import type { ErrorCode } from '@/lib/errors';
import { safeClientAction } from '@/lib/safe-client-action';

import { AdminList, AdminListItem } from './list';

export type MessageReportActions = {
  list: (input: ListMessageReportsInput) => Promise<ActionResult<MessageReportPage>>;
  resolve: (input: ResolveMessageReportInput) => Promise<ActionResult<ResolveMessageReportOutput>>;
};

/**
 * Şikâyet edilen mesajlar (kart 582). Yönetici sohbeti okuyamaz: her satırda yalnız şikâyet edilen mesajın şikâyet anındaki
 * kopyası, göndericinin adı ve şikâyet nedeni vardır. Karar gerekçesi zorunludur (kişisel veri yazılmaz).
 */
export function MessageReports({
  initial,
  actions,
  hideEmpty = false,
  onEmptyChange,
}: {
  initial: MessageReportPage;
  actions: MessageReportActions;
  hideEmpty?: boolean;
  onEmptyChange?: (empty: boolean) => void;
}) {
  const hydrated = useHydrated();
  const t = useTranslations('messaging.admin');
  const errors = useTranslations('errors.codes');
  const admin = useTranslations('admin');
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [choice, setChoice] = useState<{ id: string; decision: 'REMOVE' | 'DISMISS' }>();
  const [reason, setReason] = useState('');
  const [reasonInvalid, setReasonInvalid] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ErrorCode>();
  const [notice, setNotice] = useState<'REMOVE' | 'DISMISS'>();
  const reasonRef = useRef<HTMLTextAreaElement>(null);

  function open(id: string, decision: 'REMOVE' | 'DISMISS') {
    setError(undefined);
    setReason('');
    setReasonInvalid(false);
    setChoice({ id, decision });
  }
  function close() {
    if (pending) return;
    setChoice(undefined);
    setReason('');
    setReasonInvalid(false);
    setError(undefined);
  }

  async function confirm() {
    if (!choice || pending) return;
    const parsed = resolveMessageReportSchema.safeParse({
      reportId: choice.id,
      decision: choice.decision,
      reason,
    });
    if (!parsed.success) {
      setReasonInvalid(true);
      reasonRef.current?.focus();
      return;
    }
    setPending(true);
    setReasonInvalid(false);
    setError(undefined);
    const result = await safeClientAction(() => actions.resolve(parsed.data));
    setPending(false);
    if (!result.ok) {
      setError(result.errorCode);
      return;
    }
    const remaining = items.filter((item) => item.id !== choice.id);
    onEmptyChange?.(remaining.length === 0 && !cursor);
    setItems(remaining);
    setNotice(choice.decision);
    setChoice(undefined);
    setReason('');
  }

  async function more() {
    if (!cursor || pending) return;
    setPending(true);
    const result = await safeClientAction(() => actions.list({ cursor }));
    setPending(false);
    if (!result.ok) {
      setError(result.errorCode);
      return;
    }
    onEmptyChange?.(items.length + result.data.items.length === 0 && !result.data.nextCursor);
    setItems((current) => [...current, ...result.data.items]);
    setCursor(result.data.nextCursor);
  }

  if (hideEmpty && items.length === 0 && !cursor) {
    return notice ? (
      <p role="status">{notice === 'REMOVE' ? t('removedToast') : t('dismissedToast')}</p>
    ) : null;
  }

  return (
    <section
      data-hydrated={hydrated ? 'true' : undefined}
      aria-labelledby="message-reports-title"
      className="mt-10 space-y-4"
    >
      <div>
        <h2 id="message-reports-title" className="text-xl font-semibold">
          {t('title')}
        </h2>
        <p className="text-fg-muted">{t('description')}</p>
      </div>
      {notice && (
        <p role="status">{notice === 'REMOVE' ? t('removedToast') : t('dismissedToast')}</p>
      )}
      {error && !choice && (
        <p role="alert" className="text-danger">
          {errors(error)}
        </p>
      )}
      {items.length === 0 && !cursor ? (
        <EmptyState title={t('empty')} />
      ) : (
        <AdminList>
          {items.map((item) => (
            <AdminListItem
              key={item.id}
              className="lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-x-5"
            >
              <p className="font-semibold break-words">{t('sender', { name: item.senderName })}</p>
              <p className="mt-1 text-sm text-fg-muted">
                {t('openAbout', { count: item.openAboutSender })}
              </p>
              <p className="mt-3 text-sm font-medium text-fg-muted">{t('snapshot')}</p>
              <blockquote className="mt-1 rounded-control border border-border bg-surface-strong p-3 whitespace-pre-wrap break-words">
                {item.snapshot}
              </blockquote>
              {item.messageDeleted && (
                <p className="mt-1 text-sm text-fg-muted">{t('deletedNote')}</p>
              )}
              <p className="mt-3 text-sm font-medium text-fg-muted">{t('reason')}</p>
              <p className="whitespace-pre-wrap break-words">{item.reason}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => open(item.id, 'DISMISS')}>
                  {t('dismiss')}
                </Button>
                <Button variant="danger-outline" onClick={() => open(item.id, 'REMOVE')}>
                  {t('remove')}
                </Button>
              </div>
            </AdminListItem>
          ))}
        </AdminList>
      )}
      {cursor && (
        <Button variant="secondary" loading={pending} onClick={() => void more()}>
          {t('loadMore')}
        </Button>
      )}
      <Modal
        open={!!choice}
        onClose={close}
        title={choice?.decision === 'REMOVE' ? t('removeTitle') : t('dismissTitle')}
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              {t('cancel')}
            </Button>
            <Button loading={pending} onClick={() => void confirm()}>
              {t('confirm')}
            </Button>
          </>
        }
      >
        <Field
          label={t('reasonLabel')}
          hint={t('reasonHint')}
          required
          error={reasonInvalid ? admin('reasonInvalid') : undefined}
        >
          {(props) => (
            <Textarea
              {...props}
              ref={reasonRef}
              value={reason}
              maxLength={1000}
              rows={4}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </Field>
        {error && (
          <p role="alert" className="mt-3 text-danger">
            {errors(error)}
          </p>
        )}
      </Modal>
    </section>
  );
}
