'use client';

import { useHydrated } from '@/hooks/use-hydrated';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState } from 'react';

import {
  ActionBar,
  Avatar,
  BackLink,
  Button,
  Card,
  Field,
  Modal,
  Textarea,
  useAction,
} from '@/components/ui';
import {
  MESSAGE_MAX_LENGTH,
  MESSAGE_POLL_INTERVAL_MS,
  conversationThreadSchema,
  sendMessageSchema,
  reportMessageSchema,
  type BlockUserInput,
  type ConversationThread as Thread,
  type DeleteMessageInput,
  type MarkConversationReadInput,
  type MessageItem,
  type MessageDeletionCursor,
  type ReportMessageInput,
  type RespondMessageRequestInput,
  type RespondMessageRequestOutput,
  type SendMessageInput,
  type SendMessageOutput,
} from '@/contracts/messaging';
import type { ActionResult } from '@/contracts/result';
import { userTextLength } from '@/lib/user-text';

import { dayLabel, dayOf, messageTime } from './format';
import { MessageBody } from './message-body';

export type ThreadActions = {
  send: (input: SendMessageInput) => Promise<ActionResult<SendMessageOutput>>;
  respond: (
    input: RespondMessageRequestInput,
  ) => Promise<ActionResult<RespondMessageRequestOutput>>;
  remove: (input: DeleteMessageInput) => Promise<ActionResult<{ messageId: string }>>;
  report: (input: ReportMessageInput) => Promise<ActionResult<{ reported: true }>>;
  block: (input: BlockUserInput) => Promise<ActionResult<{ userId: string }>>;
  markRead: (
    input: MarkConversationReadInput,
  ) => Promise<ActionResult<{ lastReadPosition: number }>>;
};

/** Yenileme: konuşmanın `after` sonrası durumu; `null` sohbet artık görünmüyor (engel, reddetme…) demektir. */
export type FetchThread = (
  conversationId: string,
  after: number,
  deletedAfter?: MessageDeletionCursor | null,
) => Promise<Thread | null>;

/** Varsayılan yenileme: hafif GET uç noktası (websocket/SSE yok). */
export const fetchThreadOverHttp: FetchThread = async (conversationId, after, deletedAfter) => {
  const query = new URLSearchParams({ after: String(after) });
  if (deletedAfter) {
    query.set('deletedAt', deletedAfter.at);
    query.set('deletedPosition', String(deletedAfter.position));
  }
  const response = await fetch(`/api/mesajlar/${encodeURIComponent(conversationId)}?${query}`, {
    cache: 'no-store',
    credentials: 'same-origin',
  });
  if (response.status === 404 || response.status === 403) return null;
  if (!response.ok) throw new Error('refresh');
  return conversationThreadSchema.parse(await response.json());
};

type DialogState =
  | { kind: 'delete'; message: MessageItem }
  | { kind: 'report'; message: MessageItem }
  | { kind: 'block' }
  | null;

/** Yeni gelen mesajları ekler (konuma göre tekrarsız) ve sonradan silinenleri işaretler. */
export function mergeThread(current: Thread, incoming: Thread): Thread {
  const seen = new Set(current.messages.map((message) => message.position));
  const fresh = incoming.messages.filter((message) => !seen.has(message.position));
  const deleted = new Set(incoming.deletedPositions);
  const updated = new Map(incoming.messages.map((message) => [message.position, message]));
  const messages = [...current.messages, ...fresh].map((message) => {
    const senderRemoved =
      message.senderRemoved ||
      updated.get(message.position)?.senderRemoved ||
      (!message.mine && incoming.counterpart.removed);
    // Silinmiş içerik, gecikmiş eski bir yenileme yanıtıyla geri getirilemez.
    const erased =
      message.deleted ||
      updated.get(message.position)?.deleted ||
      deleted.has(message.position) ||
      senderRemoved;
    return erased
      ? { ...message, body: null, deleted: true, senderRemoved: Boolean(senderRemoved) }
      : message;
  });
  return {
    ...incoming,
    messages,
    lastPosition: Math.max(current.lastPosition, incoming.lastPosition),
    deletionCursor:
      current.deletionCursor &&
      (!incoming.deletionCursor ||
        current.deletionCursor.at > incoming.deletionCursor.at ||
        (current.deletionCursor.at === incoming.deletionCursor.at &&
          current.deletionCursor.position > incoming.deletionCursor.position))
        ? current.deletionCursor
        : incoming.deletionCursor,
  };
}

export function ConversationThread({
  initial,
  actions,
  fetchThread = fetchThreadOverHttp,
  pollIntervalMs = MESSAGE_POLL_INTERVAL_MS,
}: {
  initial: Thread;
  actions: ThreadActions;
  fetchThread?: FetchThread;
  pollIntervalMs?: number;
}) {
  const hydrated = useHydrated();
  const t = useTranslations('messaging');
  const router = useRouter();
  const [thread, setThread] = useState(initial);
  const [gone, setGone] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [body, setBody] = useState('');
  const [dialog, setDialog] = useState<DialogState>(null);
  const [reason, setReason] = useState('');
  const [bodyInvalid, setBodyInvalid] = useState(false);
  const [reasonInvalid, setReasonInvalid] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const threadRef = useRef(thread);
  useEffect(() => {
    threadRef.current = thread;
  }, [thread]);
  const endRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const markedRef = useRef(0);
  const polling = useRef(false);
  const counterId = useId();
  const sendAction = useAction();
  const respondAction = useAction();
  const dialogAction = useAction();

  const poll = useCallback(async () => {
    if (polling.current) return;
    polling.current = true;
    const current = threadRef.current;
    try {
      const next = await fetchThread(current.id, current.lastPosition, current.deletionCursor);
      if (next === null) {
        setGone(true);
        return;
      }
      setRefreshFailed(false);
      setThread((state) => mergeThread(state, next));
    } catch {
      // Yenileme süs bilgidir: ağ hatası sohbeti bozmaz, bir sonraki turda yeniden denenir.
      setRefreshFailed(true);
    } finally {
      polling.current = false;
    }
  }, [fetchThread]);

  // Yalnız sayfa görünürken 10–15 sn'de bir yeni mesajları çek; sekme gizliyken dur, görünür olunca hemen yenile.
  useEffect(() => {
    if (gone) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      if (timer === undefined) timer = setInterval(() => void poll(), pollIntervalMs);
    };
    const stop = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void poll();
        start();
      } else stop();
    };
    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [gone, poll, pollIntervalMs]);

  // Okundu işareti: görünen son mesaj sırasına kadar (yalnız ilerler).
  useEffect(() => {
    if (gone || thread.view === 'INCOMING_REQUEST') return;
    if (thread.lastPosition <= markedRef.current) return;
    if (document.visibilityState !== 'visible') return;
    markedRef.current = thread.lastPosition;
    void actions.markRead({ conversationId: thread.id, upTo: thread.lastPosition });
  }, [actions, gone, thread.id, thread.lastPosition, thread.view]);

  // Klavye açılırken yazma alanını bir kez göster; okuyan kişinin kaydırdığı yeri koru.
  useEffect(() => {
    const root = document.documentElement;
    const scrollKeys = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']);
    let frame = 0;
    let keyboardOpen = root.dataset.keyboard === 'open';
    let userScrolled = false;

    const reset = () => {
      cancelAnimationFrame(frame);
      userScrolled = false;
    };
    const resetOnFocusChange = (event: FocusEvent) => {
      if (event.target === bodyRef.current) reset();
    };
    const preserveScroll = () => {
      if (document.activeElement !== bodyRef.current) return;
      userScrolled = true;
      cancelAnimationFrame(frame);
    };
    const onScrollKey = (event: KeyboardEvent) => {
      if (scrollKeys.has(event.key)) preserveScroll();
    };
    const observer = new MutationObserver(() => {
      const open = root.dataset.keyboard === 'open';
      if (open === keyboardOpen) return;
      keyboardOpen = open;
      if (!open) {
        reset();
        return;
      }
      if (document.activeElement !== bodyRef.current) return;
      frame = requestAnimationFrame(() => {
        const field = bodyRef.current;
        if (field === document.activeElement && !userScrolled) {
          field?.scrollIntoView?.({ block: 'nearest' });
        }
      });
    });

    observer.observe(root, { attributes: true, attributeFilter: ['data-keyboard'] });
    window.addEventListener('touchmove', preserveScroll, { passive: true });
    window.addEventListener('wheel', preserveScroll, { passive: true });
    document.addEventListener('keydown', onScrollKey);
    document.addEventListener('focusin', resetOnFocusChange);
    document.addEventListener('focusout', resetOnFocusChange);
    return () => {
      reset();
      observer.disconnect();
      window.removeEventListener('touchmove', preserveScroll);
      window.removeEventListener('wheel', preserveScroll);
      document.removeEventListener('keydown', onScrollKey);
      document.removeEventListener('focusin', resetOnFocusChange);
      document.removeEventListener('focusout', resetOnFocusChange);
    };
  }, []);

  // Sayfanın altındaysa yeni mesajda en alta kay; kullanıcı yukarı kaydırdıysa yerinde bırak.
  useEffect(() => {
    const onScroll = () => {
      const bottom = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
      stick.current = bottom < 160;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const lastCount = thread.messages.length;
  useEffect(() => {
    if (stick.current) endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [lastCount]);

  const length = userTextLength(body);
  const tooLong = length > MESSAGE_MAX_LENGTH;

  async function submit() {
    if (sendAction.busy) return;
    const parsed = sendMessageSchema.safeParse({ conversationId: thread.id, body });
    if (!parsed.success) {
      setBodyInvalid(true);
      bodyRef.current?.focus();
      return;
    }
    setBodyInvalid(false);
    const sent = await sendAction.run(() => actions.send(parsed.data), {
      onOk: ({ message }) => {
        setBody('');
        stick.current = true;
        setThread((state) =>
          mergeThread(state, {
            ...state,
            messages: [message],
            lastPosition: message.position,
            deletedPositions: [],
          }),
        );
      },
    });
    // İstek bekleyen randevulu ikilide gönderim sohbeti açar: durumu sunucudan eşitle.
    if (sent && threadRef.current.view !== 'ACTIVE') void poll();
  }

  function closeDialog() {
    if (dialogAction.busy) return;
    setDialog(null);
    setReason('');
    setReasonInvalid(false);
  }

  const counterpart = thread.counterpart;
  const incoming = thread.view === 'INCOMING_REQUEST';
  const waiting = thread.view === 'OUTGOING_PENDING';

  return (
    <section
      data-hydrated={hydrated ? 'true' : undefined}
      aria-label={t('thread.label', { name: counterpart.name })}
      className="flex min-h-0 min-w-0 flex-col lg:h-full"
    >
      <BackLink href="/mesajlar" className="lg:hidden">
        {t('back')}
      </BackLink>
      <header className="flex items-center gap-3 border-b border-border pb-3">
        <Avatar name={counterpart.name} src={counterpart.photoSrc} size="md" decorative />
        <h1 className="min-w-0 flex-1 truncate text-xl font-semibold text-fg">
          {counterpart.name}
        </h1>
        {!counterpart.removed && (
          <Button variant="secondary" onClick={() => setDialog({ kind: 'block' })}>
            {t('thread.block')}
          </Button>
        )}
      </header>

      {incoming && (
        <Card className="my-3 border-primary">
          <h2 className="text-lg font-semibold text-fg">
            {t('thread.incomingTitle', { name: counterpart.name })}
          </h2>
          <p className="mt-1 text-fg-muted">{t('thread.incomingDescription')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              loading={respondAction.busy}
              onClick={() =>
                void respondAction.run(
                  () => actions.respond({ conversationId: thread.id, decision: 'ACCEPT' }),
                  {
                    success: t('requests.acceptedToast'),
                    onOk: () => {
                      void poll();
                      router.refresh();
                    },
                  },
                )
              }
            >
              {t('requests.accept')}
            </Button>
            <Button
              variant="secondary"
              loading={respondAction.busy}
              onClick={() =>
                void respondAction.run(
                  () => actions.respond({ conversationId: thread.id, decision: 'DECLINE' }),
                  {
                    success: t('requests.declinedToast'),
                    onOk: () => router.push('/mesajlar'),
                  },
                )
              }
            >
              {t('requests.decline')}
            </Button>
          </div>
          {respondAction.error && (
            <p role="alert" className="mt-2 text-danger">
              {respondAction.error}
            </p>
          )}
        </Card>
      )}

      <div
        role="log"
        aria-label={t('thread.messages')}
        aria-live="polite"
        className="flex flex-1 flex-col gap-1 py-3 lg:min-h-0 lg:overflow-y-auto"
      >
        {thread.messages.map((message, index) => {
          const separator =
            index === 0 ||
            dayOf(message.createdAt) !== dayOf(thread.messages[index - 1]!.createdAt);
          return (
            <div key={message.id} className="flex flex-col">
              {separator && (
                <p className="my-2 self-center rounded-full bg-surface-strong px-3 py-0.5 text-sm text-fg-muted">
                  {dayLabel(message.createdAt)}
                </p>
              )}
              <div
                className={message.mine ? 'flex flex-col items-end' : 'flex flex-col items-start'}
              >
                <div
                  className={
                    message.mine
                      ? 'max-w-[85%] rounded-card bg-primary px-3 py-2 text-on-primary'
                      : 'max-w-[85%] rounded-card border border-border bg-surface px-3 py-2 text-fg'
                  }
                >
                  {message.deleted ? (
                    <p className="italic opacity-80">
                      {message.senderRemoved && !message.mine
                        ? t('thread.removed')
                        : t('thread.deleted')}
                    </p>
                  ) : (
                    <MessageBody text={message.body ?? ''} />
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-3 px-1 text-sm text-fg-muted">
                  <time dateTime={message.createdAt}>{messageTime(message.createdAt)}</time>
                  {!message.deleted && message.mine && (
                    <button
                      type="button"
                      className="min-h-11 underline underline-offset-2"
                      onClick={() => setDialog({ kind: 'delete', message })}
                    >
                      {t('thread.delete')}
                    </button>
                  )}
                  {!message.deleted && !message.mine && (
                    <button
                      type="button"
                      className="min-h-11 underline underline-offset-2"
                      onClick={() => setDialog({ kind: 'report', message })}
                    >
                      {t('thread.report')}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {refreshFailed && (
        <p role="status" className="text-sm text-fg-muted">
          {t('thread.refreshFailed')}
        </p>
      )}

      {waiting && !thread.canSend && (
        <Card className="mb-3">
          <h2 className="font-semibold text-fg">{t('thread.waitingTitle')}</h2>
          <p className="text-fg-muted">
            {t('thread.waitingDescription', { name: counterpart.name })}
          </p>
        </Card>
      )}
      {gone || thread.sendBlockedReason === 'UNAVAILABLE' ? (
        <p role="status" className="mb-3 text-fg-muted">
          {t('thread.unavailable')}
        </p>
      ) : (
        thread.canSend && (
          <ActionBar className="py-3 lg:border-t lg:border-border lg:px-0">
            <form
              data-hydrated={hydrated ? 'true' : undefined}
              className="flex items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <div className="min-w-0 flex-1">
                <Textarea
                  ref={bodyRef}
                  rows={2}
                  aria-label={t('thread.composerLabel')}
                  aria-describedby={
                    bodyInvalid
                      ? `${counterId}-error`
                      : length > MESSAGE_MAX_LENGTH * 0.8
                        ? counterId
                        : undefined
                  }
                  invalid={tooLong || bodyInvalid}
                  value={body}
                  placeholder={t('thread.composerPlaceholder')}
                  onChange={(event) => {
                    setBody(event.target.value);
                    setBodyInvalid(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                      event.preventDefault();
                      void submit();
                    }
                  }}
                />
                {bodyInvalid && (
                  <p id={`${counterId}-error`} className="text-sm text-danger">
                    {t('compose.invalidBody', { max: MESSAGE_MAX_LENGTH })}
                  </p>
                )}
                {length > MESSAGE_MAX_LENGTH * 0.8 && (
                  <p
                    id={counterId}
                    className={tooLong ? 'text-sm text-danger' : 'text-sm text-fg-muted'}
                  >
                    {t('thread.counter', { count: length, max: MESSAGE_MAX_LENGTH })}
                  </p>
                )}
              </div>
              <Button type="submit" loading={sendAction.busy} className="shrink-0">
                {t('thread.send')}
              </Button>
            </form>
            {sendAction.error && (
              <p role="alert" className="mt-1 text-danger">
                {sendAction.error}
              </p>
            )}
          </ActionBar>
        )
      )}

      <Modal
        open={dialog?.kind === 'delete'}
        onClose={closeDialog}
        title={t('thread.deleteTitle')}
        description={t('thread.deleteDescription')}
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>
              {t('thread.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={dialogAction.busy}
              onClick={() => {
                if (dialog?.kind !== 'delete') return;
                const target = dialog.message;
                void dialogAction.run(() => actions.remove({ messageId: target.id }), {
                  success: t('thread.deletedToast'),
                  onOk: () => {
                    setThread((state) => ({
                      ...state,
                      messages: state.messages.map((message) =>
                        message.id === target.id
                          ? { ...message, body: null, deleted: true }
                          : message,
                      ),
                    }));
                    setDialog(null);
                  },
                });
              }}
            >
              {t('thread.deleteConfirm')}
            </Button>
          </>
        }
      >
        {dialogAction.error && (
          <p role="alert" className="text-danger">
            {dialogAction.error}
          </p>
        )}
      </Modal>

      <Modal
        open={dialog?.kind === 'report'}
        onClose={closeDialog}
        title={t('thread.reportTitle')}
        description={t('thread.reportDescription')}
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>
              {t('thread.cancel')}
            </Button>
            <Button
              loading={dialogAction.busy}
              onClick={() => {
                if (dialog?.kind !== 'report') return;
                const target = dialog.message;
                const parsed = reportMessageSchema.safeParse({ messageId: target.id, reason });
                if (!parsed.success) {
                  setReasonInvalid(true);
                  reasonRef.current?.focus();
                  return;
                }
                setReasonInvalid(false);
                void dialogAction.run(() => actions.report(parsed.data), {
                  success: t('thread.reportSentToast'),
                  onOk: () => {
                    setDialog(null);
                    setReason('');
                  },
                });
              }}
            >
              {t('thread.reportSubmit')}
            </Button>
          </>
        }
      >
        <Field
          label={t('thread.reportReason')}
          required
          error={reasonInvalid ? t('thread.reportInvalid') : undefined}
        >
          {(props) => (
            <Textarea
              {...props}
              ref={reasonRef}
              rows={4}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setReasonInvalid(false);
              }}
            />
          )}
        </Field>
        {dialogAction.error && (
          <p role="alert" className="mt-3 text-danger">
            {dialogAction.error}
          </p>
        )}
      </Modal>

      <Modal
        open={dialog?.kind === 'block'}
        onClose={closeDialog}
        title={t('thread.blockTitle', { name: counterpart.name })}
        description={t('thread.blockDescription')}
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>
              {t('thread.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={dialogAction.busy}
              onClick={() =>
                void dialogAction.run(() => actions.block({ userId: counterpart.userId }), {
                  success: t('thread.blockedToast'),
                  onOk: () => router.push('/mesajlar'),
                })
              }
            >
              {t('thread.blockConfirm')}
            </Button>
          </>
        }
      >
        {dialogAction.error && (
          <p role="alert" className="text-danger">
            {dialogAction.error}
          </p>
        )}
      </Modal>
    </section>
  );
}
