'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { Avatar, Button, Card, EmptyState, Field, Input } from '@/components/ui';
import { ChevronRightIcon } from '@/components/ui/icons';
import { useHydrated } from '@/hooks/use-hydrated';
import {
  MESSAGE_RECIPIENT_QUERY_MAX,
  messageRecipientQuerySchema,
  messageRecipientsSchema,
  type MessageRecipient,
} from '@/contracts/messaging';

type SearchResult = { query: string; recipients: MessageRecipient[] | null; rateLimited?: boolean };

export function RecipientPicker() {
  const t = useTranslations('messaging.recipients');
  const errors = useTranslations('errors.codes');
  const hydrated = useHydrated();
  const [attempt, setAttempt] = useState(0);
  const [name, setName] = useState('');
  const [result, setResult] = useState<SearchResult>();
  const parsed = messageRecipientQuerySchema.safeParse(name);
  const query = parsed.success ? parsed.data : '';
  const searching = query !== '' && query !== result?.query;
  const recipients = query && query === result?.query ? result.recipients : undefined;

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch('/api/mesajlar/kisiler', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query }),
          signal: controller.signal,
          cache: 'no-store',
        });
        if (response.status === 429) {
          if (!controller.signal.aborted) setResult({ query, recipients: null, rateLimited: true });
          return;
        }
        if (!response.ok) throw new Error('recipient search');
        const recipients = messageRecipientsSchema.parse(await response.json());
        if (!controller.signal.aborted) setResult({ query, recipients });
      } catch {
        if (!controller.signal.aborted) setResult({ query, recipients: null });
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, attempt]);

  return (
    <div data-hydrated={hydrated ? 'true' : undefined} className="flex flex-col gap-4">
      <Field label={t('label')} hint={t('hint')}>
        {(props) => (
          <Input
            {...props}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={MESSAGE_RECIPIENT_QUERY_MAX}
            placeholder={t('placeholder')}
            value={name}
            onChange={(event) => {
              const next = event.target.value;
              setName(next);
              if (next.trim().normalize('NFC') !== query) setResult(undefined);
            }}
          />
        )}
      </Field>
      {!query && <p className="text-sm text-fg-muted">{t('emptyDescription')}</p>}
      <div aria-busy={searching}>
        {searching && (
          <p role="status" className="text-fg-muted">
            {t('searching')}
          </p>
        )}
        {recipients === null && (
          <div className="flex flex-wrap items-center gap-2">
            <p role="alert" className="text-danger">
              {result?.rateLimited ? errors('RATE_LIMITED') : t('error')}
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                setResult(undefined);
                setAttempt((count) => count + 1);
              }}
            >
              {t('retry')}
            </Button>
          </div>
        )}
        {recipients?.length === 0 && (
          <Card>
            <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
          </Card>
        )}
        {!!recipients?.length && (
          <Card className="p-2">
            <ul aria-label={t('results')} className="divide-y divide-border">
              {recipients.map((person) => (
                <li key={person.userId}>
                  <Link
                    href={
                      person.conversationId
                        ? `/mesajlar/${encodeURIComponent(person.conversationId)}`
                        : `/mesajlar/yeni?kime=${encodeURIComponent(person.userId)}`
                    }
                    prefetch={false}
                    className="press-row flex min-h-14 items-center gap-3 rounded-control px-3 py-2 hover:bg-surface-strong"
                  >
                    <Avatar name={person.name} src={person.photoSrc} size="md" decorative />
                    <span className="min-w-0 flex-1 font-medium break-words text-fg">
                      {person.name}
                    </span>
                    <ChevronRightIcon className="size-4 shrink-0 text-fg-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
