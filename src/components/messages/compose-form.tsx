'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import {
  Button,
  Card,
  EmptyState,
  Field,
  Textarea,
  buttonClasses,
  useAction,
} from '@/components/ui';
import {
  MESSAGE_MAX_LENGTH,
  MESSAGE_REQUEST_MAX_LENGTH,
  type MessageTargetView,
  type StartConversationInput,
  type StartConversationOutput,
} from '@/contracts/messaging';
import type { ActionResult } from '@/contracts/result';
import { userTextLength } from '@/lib/user-text';

export type ComposeActions = {
  start: (input: StartConversationInput) => Promise<ActionResult<StartConversationOutput>>;
};

/**
 * "Mesaj gönder" yazma formu. Randevulu ikilide doğrudan sohbet açılır; diğerlerinde ilk mesaj bir istek olarak gider
 * (alıcı kabul edene kadar tek mesaj, ≤ 500 karakter). Erişilemeyen kişide neden söylenmez (engel dahil).
 */
export function ComposeForm({
  target,
  actions,
}: {
  target: MessageTargetView;
  actions: ComposeActions;
}) {
  const t = useTranslations('messaging.compose');
  const router = useRouter();
  const action = useAction();
  const [body, setBody] = useState('');

  if (target.mode === 'UNAVAILABLE' || !target.target) {
    return (
      <Card>
        <EmptyState
          title={t('unavailableTitle')}
          description={t('unavailableDescription')}
          action={
            <Link href="/mesajlar" className={buttonClasses({ variant: 'secondary' })}>
              {t('toList')}
            </Link>
          }
        />
      </Card>
    );
  }
  if (target.mode === 'EXISTING' && target.conversationId) {
    return (
      <Card>
        <EmptyState
          title={t('existingTitle')}
          description={t('existingDescription')}
          action={
            <Link
              href={`/mesajlar/${encodeURIComponent(target.conversationId)}`}
              className={buttonClasses({ variant: 'primary' })}
            >
              {t('openExisting')}
            </Link>
          }
        />
      </Card>
    );
  }

  const request = target.mode === 'REQUEST';
  const max = request ? MESSAGE_REQUEST_MAX_LENGTH : MESSAGE_MAX_LENGTH;
  const length = userTextLength(body);
  const tooLong = length > max;
  const name = target.target.name;
  const targetUserId = target.target.userId;

  return (
    <Card>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (action.busy || length === 0 || tooLong) return;
          void action.run(() => actions.start({ targetUserId, body }), {
            success: (data) => (data.mode === 'REQUEST' ? t('requestSentToast') : t('sentToast')),
            onOk: (data) => router.push(`/mesajlar/${encodeURIComponent(data.conversationId)}`),
          });
        }}
      >
        <p className="text-lg font-semibold text-fg">{t('to', { name })}</p>
        <p className="text-fg-muted">
          {request ? t('requestDescription', { name, max }) : t('directDescription', { name })}
        </p>
        <Field
          label={t('bodyLabel')}
          hint={`${length} / ${max}`}
          error={tooLong ? `${length} / ${max}` : undefined}
        >
          {(props) => (
            <Textarea
              {...props}
              rows={5}
              value={body}
              onChange={(event) => setBody(event.target.value)}
            />
          )}
        </Field>
        {action.error && (
          <p role="alert" className="text-danger">
            {action.error}
          </p>
        )}
        <div>
          <Button type="submit" loading={action.busy}>
            {request ? t('sendRequest') : t('send')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
