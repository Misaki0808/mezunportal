'use client';

import { useHydrated } from '@/hooks/use-hydrated';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  buttonClasses,
  cn,
  useAction,
} from '@/components/ui';
import type {
  ConversationList as ConversationListData,
  ConversationSummary,
  RespondMessageRequestInput,
  RespondMessageRequestOutput,
} from '@/contracts/messaging';
import type { ActionResult } from '@/contracts/result';

import { listTime } from './format';

export type ConversationListActions = {
  respond: (
    input: RespondMessageRequestInput,
  ) => Promise<ActionResult<RespondMessageRequestOutput>>;
};

function Preview({ item }: { item: ConversationSummary }) {
  const t = useTranslations('messaging.chats');
  if (item.lastDeleted) return <span className="italic">{t('deletedLast')}</span>;
  if (item.lastPreview === null) return <span>{t('noPreview')}</span>;
  return (
    <span>
      {item.lastMine ? t('you') : ''}
      {item.lastPreview}
    </span>
  );
}

/** Karar bekleyen gelen istek: kabul / reddet. Reddetmek karşı tarafa bildirilmez. */
function RequestRow({
  item,
  actions,
}: {
  item: ConversationSummary;
  actions: ConversationListActions;
}) {
  const t = useTranslations('messaging');
  const router = useRouter();
  const action = useAction();
  return (
    <li className="rounded-control border border-border bg-surface p-3">
      <div className="flex items-start gap-3">
        <Avatar name={item.counterpart.name} src={item.counterpart.photoSrc} size="md" decorative />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-fg">{item.counterpart.name}</p>
          <p className="line-clamp-3 text-fg-muted break-words">
            <Preview item={item} />
          </p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          loading={action.busy}
          onClick={() =>
            void action.run(
              () => actions.respond({ conversationId: item.id, decision: 'ACCEPT' }),
              {
                success: t('requests.acceptedToast'),
                onOk: () => router.push(`/mesajlar/${encodeURIComponent(item.id)}`),
              },
            )
          }
        >
          {t('requests.accept')}
        </Button>
        <Button
          variant="secondary"
          loading={action.busy}
          onClick={() =>
            void action.run(
              () => actions.respond({ conversationId: item.id, decision: 'DECLINE' }),
              { success: t('requests.declinedToast'), onOk: () => router.refresh() },
            )
          }
        >
          {t('requests.decline')}
        </Button>
        <Link
          href={`/mesajlar/${encodeURIComponent(item.id)}`}
          className="inline-flex min-h-11 items-center px-2 text-base font-medium text-primary underline-offset-2 hover:underline"
        >
          {t('chats.incoming')}
        </Link>
      </div>
      {action.error && (
        <p role="alert" className="mt-2 text-danger">
          {action.error}
        </p>
      )}
    </li>
  );
}

function ChatRow({ item, active }: { item: ConversationSummary; active: boolean }) {
  const t = useTranslations('messaging.chats');
  return (
    <li>
      <Link
        href={`/mesajlar/${encodeURIComponent(item.id)}`}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'press-row flex min-h-16 items-center gap-3 rounded-control px-3 py-2',
          active ? 'bg-primary-soft' : 'hover:bg-surface-strong',
        )}
      >
        <Avatar name={item.counterpart.name} src={item.counterpart.photoSrc} size="md" decorative />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span
              className={cn('truncate text-fg', item.unread > 0 ? 'font-semibold' : 'font-medium')}
            >
              {item.counterpart.name}
            </span>
            {item.lastAt && (
              <time dateTime={item.lastAt} className="shrink-0 text-sm text-fg-muted">
                {listTime(item.lastAt)}
              </time>
            )}
          </span>
          <span className="flex items-center justify-between gap-2">
            <span className="line-clamp-1 min-w-0 text-fg-muted break-words">
              {item.view === 'OUTGOING_PENDING' ? (
                <span className="italic">{t('pending')}</span>
              ) : (
                <Preview item={item} />
              )}
            </span>
            {item.unread > 0 && (
              <Badge tone="accent" aria-label={t('unread', { count: item.unread })}>
                {item.unread > 99 ? '99+' : item.unread}
              </Badge>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** Sohbet listesi: önce karar bekleyen istekler, ardından sohbetler (en yeni üstte). */
export function ConversationList({
  list,
  activeId,
  actions,
}: {
  list: ConversationListData;
  activeId?: string;
  actions: ConversationListActions;
}) {
  const hydrated = useHydrated();
  const t = useTranslations('messaging');
  if (list.requests.length === 0 && list.chats.length === 0) {
    return (
      <Card>
        <EmptyState
          title={t('empty.title')}
          description={t('empty.description')}
          action={
            <Link href="/mesajlar/yeni" className={buttonClasses({ variant: 'primary' })}>
              {t('recipients.title')}
            </Link>
          }
        />
      </Card>
    );
  }
  return (
    <div data-hydrated={hydrated ? 'true' : undefined} className="flex flex-col gap-4">
      {list.requests.length > 0 && (
        <section aria-labelledby="message-requests">
          <h2 id="message-requests" className="text-lg font-semibold text-fg">
            {t('requests.title')}
          </h2>
          <p className="mb-2 text-fg-muted">{t('requests.description')}</p>
          <ul className="flex flex-col gap-2">
            {list.requests.map((item) => (
              <RequestRow key={item.id} item={item} actions={actions} />
            ))}
          </ul>
        </section>
      )}
      {list.chats.length > 0 && (
        <section aria-labelledby="message-chats">
          <h2 id="message-chats" className="mb-1 text-lg font-semibold text-fg">
            {t('chats.title')}
          </h2>
          <ul className="flex flex-col">
            {list.chats.map((item) => (
              <ChatRow key={item.id} item={item} active={item.id === activeId} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
