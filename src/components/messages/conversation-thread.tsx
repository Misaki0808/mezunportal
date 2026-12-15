'use client';

import { useHydrated } from '@/hooks/use-hydrated';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

import {
  ActionBar,
  Avatar,
  Button,
  Card,
  cn,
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
import type { ActionFailure, ActionResult } from '@/contracts/result';
import { AlertIcon, ChevronLeftIcon, TrashIcon } from '@/components/ui/icons';
import { userTextLength } from '@/lib/user-text';

import { dayLabel, dayOf, messageTime } from './format';
import { MessageBody } from './message-body';
import { useVisiblePolling } from './use-visible-polling';
import { refreshMessageUnreadCount } from './unread';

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
  cache?: { etag: string | null },
) => Promise<Thread | null | undefined>;

/** Varsayılan yenileme: hafif GET uç noktası (websocket/SSE yok). */
export const fetchThreadOverHttp: FetchThread = async (
  conversationId,
  after,
  deletedAfter,
  cache,
) => {
  const query = new URLSearchParams({ after: String(after) });
  if (deletedAfter) {
    query.set('deletedAt', deletedAfter.at);
    query.set('deletedPosition', String(deletedAfter.position));
  }
  const response = await fetch(`/api/mesajlar/${encodeURIComponent(conversationId)}?${query}`, {
    cache: 'no-store',
    credentials: 'same-origin',
    headers: cache?.etag ? { 'If-None-Match': cache.etag } : undefined,
  });
  if (response.status === 304) return undefined;
  if ([401, 403, 404].includes(response.status)) return null;
  if (!response.ok) throw new Error('refresh');
  const thread = conversationThreadSchema.parse(await response.json());
  if (cache) cache.etag = response.headers.get('etag');
  return thread;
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
  const messages = [...current.messages, ...fresh]
    .sort((a, b) => a.position - b.position)
    .map((message) => {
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

type OutboxItem = {
  clientMessageId: string;
  body: string;
  error?: ActionFailure['errorCode'];
};

function newClientMessageId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function groupedWith(a: MessageItem, b: MessageItem | undefined) {
  return (
    !!b &&
    a.mine === b.mine &&
    dayOf(a.createdAt) === dayOf(b.createdAt) &&
    Math.abs(Date.parse(a.createdAt) - Date.parse(b.createdAt)) < 5 * 60 * 1000
  );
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
  const errors = useTranslations('errors.codes');
  const router = useRouter();
  const [thread, setThread] = useState(initial);
  const [gone, setGone] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [body, setBody] = useState('');
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [nearEnd, setNearEnd] = useState(true);
  const [seenPosition, setSeenPosition] = useState(initial.messages.at(-1)?.position ?? 0);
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
  const panelRef = useRef<HTMLElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const etag = useRef({ etag: null as string | null });
  const sending = useRef(false);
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
      const next = await fetchThread(
        current.id,
        current.lastPosition,
        current.deletionCursor,
        etag.current,
      );
      if (next === null) {
        setGone(true);
        return true;
      }
      setRefreshFailed(false);
      if (!next) return true;
      setThread((state) => mergeThread(state, next));
      // A poll can see our committed message before its action response reaches this tab.
      if (next.messages.some((message) => message.mine)) {
        const delivered = new Set(
          next.messages
            .filter((message) => message.mine)
            .map((message) => message.id.split('.').at(-1)),
        );
        setOutbox((items) => items.filter((item) => !delivered.has(item.clientMessageId)));
      }
      return true;
    } catch {
      // Yenileme süs bilgidir: ağ hatası sohbeti bozmaz, bir sonraki turda yeniden denenir.
      setRefreshFailed(true);
      return false;
    } finally {
      polling.current = false;
    }
  }, [fetchThread]);

  useVisiblePolling(poll, { intervalMs: pollIntervalMs, enabled: !gone });

  // Okundu işareti: görünen son mesaj sırasına kadar (yalnız ilerler).
  useEffect(() => {
    if (gone || thread.view === 'INCOMING_REQUEST') return;
    const markRead = () => {
      const upTo = thread.lastPosition;
      if (upTo <= markedRef.current || document.visibilityState !== 'visible') return;
      const previous = markedRef.current;
      markedRef.current = upTo;
      const reset = () => {
        if (markedRef.current === upTo) markedRef.current = previous;
      };
      void actions
        .markRead({ conversationId: thread.id, upTo })
        .then((result) => {
          if (result.ok) refreshMessageUnreadCount();
          else reset();
        })
        .catch(reset);
    };
    markRead();
    document.addEventListener('visibilitychange', markRead);
    return () => document.removeEventListener('visibilitychange', markRead);
  }, [actions, gone, thread.id, thread.lastPosition, thread.view]);

  // Klavye açılırken yazma alanını bir kez göster; okuyan kişinin kaydırdığı yeri koru.
  useEffect(() => {
    const root = document.documentElement;
    const panel = panelRef.current;
    const viewport = window.visualViewport;
    const sizePanel = () => {
      if (viewport?.height)
        panel?.style.setProperty('--conversation-viewport', `${viewport.height}px`);
    };
    sizePanel();
    viewport?.addEventListener('resize', sizePanel);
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
      viewport?.removeEventListener('resize', sizePanel);
      window.removeEventListener('touchmove', preserveScroll);
      window.removeEventListener('wheel', preserveScroll);
      document.removeEventListener('keydown', onScrollKey);
      document.removeEventListener('focusin', resetOnFocusChange);
      document.removeEventListener('focusout', resetOnFocusChange);
    };
  }, []);

  const latestPosition = thread.messages.at(-1)?.position ?? 0;

  const followEnd = useCallback(() => {
    const log = logRef.current;
    if (stick.current && log) log.scrollTop = log.scrollHeight;
  }, []);

  useLayoutEffect(followEnd, [followEnd, thread.messages, outbox]);
  useEffect(() => {
    const log = logRef.current;
    if (!log || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(followEnd);
    observer.observe(log);
    return () => observer.disconnect();
  }, [followEnd]);

  const length = userTextLength(body);
  const tooLong = length > MESSAGE_MAX_LENGTH;

  async function send(item: OutboxItem, fromComposer = false) {
    if (sending.current) return;
    sending.current = true;
    if (fromComposer) {
      setBodyInvalid(false);
      setBody('');
      bodyRef.current?.focus({ preventScroll: true });
    }
    setOutbox((items) => [
      ...items.filter((previous) => previous.clientMessageId !== item.clientMessageId),
      { ...item, error: undefined },
    ]);
    try {
      const sent = await sendAction.run(
        () =>
          actions
            .send({
              conversationId: thread.id,
              body: item.body,
              clientMessageId: item.clientMessageId,
            })
            .catch(() => ({ ok: false, errorCode: 'MESSAGE_CONNECTION_FAILED' }) as const),
        {
          focusTarget: () => bodyRef.current,
          onOk: ({ message }) => {
            // A send response acknowledges one message. Only GET advances the contiguous read cursor.
            setThread((state) =>
              mergeThread(state, { ...state, messages: [message], deletedPositions: [] }),
            );
            setOutbox((items) =>
              items.filter((previous) => previous.clientMessageId !== item.clientMessageId),
            );
          },
          onFailure: ({ errorCode }) => {
            setOutbox((items) =>
              items.map((previous) =>
                previous.clientMessageId === item.clientMessageId
                  ? { ...previous, error: errorCode }
                  : previous,
              ),
            );
          },
        },
      );
      if (sent && threadRef.current.view !== 'ACTIVE') void poll();
    } finally {
      sending.current = false;
    }
  }

  function submit() {
    const parsed = sendMessageSchema.safeParse({ conversationId: thread.id, body });
    if (!parsed.success) {
      if (!sending.current) {
        setBodyInvalid(true);
        bodyRef.current?.focus();
      }
      return;
    }
    void send({ clientMessageId: newClientMessageId(), body: parsed.data.body }, true);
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
      ref={panelRef}
      data-hydrated={hydrated ? 'true' : undefined}
      aria-label={t('thread.label', { name: counterpart.name })}
      className="flex h-[max(14rem,calc(100dvh-6rem-max(4.5rem,var(--bottom-nav-height,0px))))] min-h-0 min-w-0 flex-col [:root[data-keyboard=open]_&]:h-[max(14rem,calc(var(--conversation-viewport,100dvh)-4.5rem))] lg:h-full"
    >
      <header className="flex shrink-0 items-center gap-2 border-b border-border pb-2 sm:gap-3">
        <Link
          href="/mesajlar"
          aria-label={t('back')}
          className="press-row inline-flex size-11 shrink-0 items-center justify-center rounded-control text-primary hover:bg-primary-soft hover:text-on-primary-soft lg:hidden"
        >
          <ChevronLeftIcon />
        </Link>
        <Avatar name={counterpart.name} src={counterpart.photoSrc} size="md" decorative />
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold text-fg">
          {counterpart.name}
        </h1>
        {!counterpart.removed && (
          <Button
            variant="ghost"
            className="px-2 sm:px-4"
            onClick={() => setDialog({ kind: 'block' })}
          >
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

      <div className="relative min-h-0 flex-1">
        <div
          ref={logRef}
          role="log"
          aria-label={t('thread.messages')}
          aria-live="polite"
          tabIndex={0}
          onScroll={(event) => {
            const log = event.currentTarget;
            const bottom = log.scrollHeight - log.clientHeight - log.scrollTop < 40;
            if (bottom || stick.current) setSeenPosition(latestPosition);
            stick.current = bottom;
            setNearEnd(bottom);
          }}
          className="flex h-full flex-col overflow-y-auto overscroll-contain px-1 py-3 [overflow-anchor:none] before:shrink-0 before:grow before:basis-0 focus-visible:outline-2 focus-visible:-outline-offset-2"
        >
          {thread.messages.map((message, index) => {
            const previous = thread.messages[index - 1];
            const separator = !previous || dayOf(message.createdAt) !== dayOf(previous.createdAt);
            const continues = groupedWith(message, previous);
            const continued = groupedWith(message, thread.messages[index + 1]);
            return (
              <div
                key={message.id}
                className={cn('flex shrink-0 flex-col', continues ? 'mt-0.5' : 'mt-2')}
              >
                {separator && (
                  <p className="my-2 self-center rounded-full bg-surface-strong px-3 py-0.5 text-xs text-fg-muted">
                    {dayLabel(message.createdAt)}
                  </p>
                )}
                <div className={cn('flex items-center gap-1', message.mine && 'flex-row-reverse')}>
                  <div
                    className={cn(
                      'max-w-[min(80%,38rem)] min-w-0 rounded-[1.125rem] px-3 py-2',
                      message.mine ? 'bg-primary text-on-primary' : 'bg-surface-strong text-fg',
                      continues && (message.mine ? 'rounded-tr-md' : 'rounded-tl-md'),
                      continued && (message.mine ? 'rounded-br-md' : 'rounded-bl-md'),
                    )}
                  >
                    {message.deleted ? (
                      <p className="italic">
                        {message.senderRemoved && !message.mine
                          ? t('thread.removed')
                          : t('thread.deleted')}
                      </p>
                    ) : (
                      <MessageBody text={message.body ?? ''} />
                    )}
                  </div>
                  {!message.deleted && (
                    <button
                      type="button"
                      aria-label={t(message.mine ? 'thread.delete' : 'thread.report')}
                      title={t(message.mine ? 'thread.delete' : 'thread.report')}
                      className="grid size-11 shrink-0 place-items-center rounded-control text-fg-muted hover:bg-surface-strong"
                      onClick={() =>
                        setDialog({ kind: message.mine ? 'delete' : 'report', message })
                      }
                    >
                      {message.mine ? (
                        <TrashIcon className="size-4" />
                      ) : (
                        <AlertIcon className="size-4" />
                      )}
                    </button>
                  )}
                </div>
                <time
                  dateTime={message.createdAt}
                  className={cn(
                    'px-1 text-xs text-fg-muted',
                    message.mine ? 'self-end' : 'self-start',
                    continued && 'sr-only',
                  )}
                >
                  {messageTime(message.createdAt)}
                </time>
              </div>
            );
          })}
          {outbox.map((item) => (
            <div key={item.clientMessageId} className="mt-2 flex shrink-0 flex-col items-end gap-1">
              <div
                id={`outbox-${item.clientMessageId}`}
                aria-hidden="true"
                className="max-w-[min(80%,38rem)] min-w-0 rounded-[1.125rem] bg-primary-soft px-3 py-2 text-on-primary-soft"
              >
                <MessageBody text={item.body} />
              </div>
              {item.error ? (
                <div className="flex flex-wrap items-center justify-end gap-x-2 text-sm">
                  <p role="alert" className="text-danger">
                    {t('thread.sendFailed')} <span>{errors(item.error)}</span>
                  </p>
                  {thread.canSend && !gone && (
                    <Button
                      variant="ghost"
                      loading={sendAction.busy}
                      aria-describedby={`outbox-${item.clientMessageId}`}
                      onClick={() => void send(item)}
                    >
                      {t('thread.retry')}
                    </Button>
                  )}
                </div>
              ) : (
                <span className="px-1 text-xs text-fg-muted">{t('thread.sending')}</span>
              )}
            </div>
          ))}
        </div>
        {!nearEnd && (latestPosition > seenPosition || outbox.length > 0) && (
          <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
            <Button
              variant="secondary"
              className="pointer-events-auto shadow-sm"
              onClick={() => {
                stick.current = true;
                setNearEnd(true);
                setSeenPosition(latestPosition);
                followEnd();
                logRef.current?.focus({ preventScroll: true });
              }}
            >
              {t('thread.newer')} <span aria-hidden="true">↓</span>
            </Button>
          </div>
        )}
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
          <ActionBar enabled={false} className="shrink-0 border-t border-border bg-bg pt-2">
            <form
              data-hydrated={hydrated ? 'true' : undefined}
              className="flex items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              <div className="min-w-0 flex-1">
                <Textarea
                  ref={bodyRef}
                  rows={1}
                  className="field-sizing-content max-h-28 resize-none"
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
                      submit();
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
