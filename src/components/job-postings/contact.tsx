'use client';
import Link from 'next/link';
import { useHydrated } from '@/hooks/use-hydrated';
import { userTextLength } from '@/lib/user-text';
import { useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CONTACT_FIELDS, type ContactField } from '@/contracts/privacy';
import { CONTACT_MESSAGE_MAX, type SendContactRequestOutput } from '@/contracts/contact-request';
import { requestJobPostingContactSchema } from '@/contracts/job-postings';
import type { ActionResult } from '@/contracts/result';
import {
  ActionBar,
  Button,
  Checkbox,
  Field,
  Textarea,
  buttonClasses,
  useAction,
} from '@/components/ui';

/** Yazar kimliği tarayıcıya gönderilmez; sunucu eylemi hedefi ilan kimliğiyle çözer. */
export function PostingContactForm({
  postingId,
  requestableFields,
  send,
}: {
  postingId: string;
  requestableFields: ContactField[];
  send: (input: {
    jobPostingId: string;
    fields: ContactField[];
    message: string;
  }) => Promise<ActionResult<SendContactRequestOutput>>;
}) {
  const hydrated = useHydrated();
  const t = useTranslations('privacyScreens.contacts');
  const formText = useTranslations('formText');
  const labels = useTranslations('privacyScreens.fields');
  const errors = useTranslations('errors.codes');
  const [fields, setFields] = useState<ContactField[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [fieldInvalid, setFieldInvalid] = useState(false);
  const [messageError, setMessageError] = useState('');
  const fieldErrorId = useId();
  const firstField = useRef<HTMLInputElement>(null);
  const messageField = useRef<HTMLTextAreaElement>(null);
  const firstAvailable = CONTACT_FIELDS.find((field) => requestableFields.includes(field));
  const [sent, setSent] = useState(false);
  const action = useAction();
  const pending = action.busy;
  const sentStatus = useRef<HTMLParagraphElement>(null);
  return (
    <form
      data-hydrated={hydrated ? 'true' : undefined}
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (sent) return;
        setError('');
        setFieldInvalid(false);
        setMessageError('');
        const input = { jobPostingId: postingId, fields, message };
        const parsed = requestJobPostingContactSchema.safeParse(input);
        if (!parsed.success) {
          const invalidFields = parsed.error.issues.some((issue) => issue.path[0] === 'fields');
          const invalidMessage = parsed.error.issues.some((issue) => issue.path[0] === 'message');
          if (invalidMessage) setMessageError(formText('tooLong', { max: CONTACT_MESSAGE_MAX }));
          if (invalidFields) {
            setFieldInvalid(true);
            firstField.current?.focus();
          } else if (invalidMessage) {
            messageField.current?.focus();
          } else setError(errors('VALIDATION_INVALID'));
          return;
        }
        void action.run(() => send({ ...input, message: parsed.data.message ?? '' }), {
          success: t('sentToast'),
          onOk: () => setSent(true),
          focusTarget: () => sentStatus.current,
          onFailure: (failure) => {
            if (failure.fieldErrors?.fields) {
              setFieldInvalid(true);
              firstField.current?.focus();
            } else if (failure.fieldErrors?.message) {
              setMessageError(
                userTextLength(message) > CONTACT_MESSAGE_MAX
                  ? formText('tooLong', { max: CONTACT_MESSAGE_MAX })
                  : errors(failure.fieldErrors.message),
              );
              messageField.current?.focus();
            } else setError(errors(failure.errorCode));
          },
        });
      }}
    >
      <fieldset
        hidden={sent}
        className="space-y-3 rounded-card border border-border bg-surface p-5"
      >
        <legend className="font-semibold">{t('fieldLegend')}</legend>
        <p className="text-fg-muted">{t('requestableHelp')}</p>
        {CONTACT_FIELDS.map((field) => (
          <div key={field}>
            <Checkbox
              label={labels(field)}
              ref={field === firstAvailable ? firstField : undefined}
              checked={fields.includes(field)}
              disabled={pending || !requestableFields.includes(field)}
              aria-invalid={fieldInvalid && requestableFields.includes(field) ? true : undefined}
              aria-describedby={
                [
                  !requestableFields.includes(field) ? `${field}-unavailable` : undefined,
                  fieldInvalid && requestableFields.includes(field) ? fieldErrorId : undefined,
                ]
                  .filter(Boolean)
                  .join(' ') || undefined
              }
              onChange={(event) => {
                setFieldInvalid(false);
                setFields((old) =>
                  event.target.checked ? [...old, field] : old.filter((x) => x !== field),
                );
              }}
            />
            {!requestableFields.includes(field) && (
              <p id={`${field}-unavailable`} className="pl-9 text-sm text-fg-muted">
                {t('fieldUnavailable')}
              </p>
            )}
          </div>
        ))}
        {fieldInvalid && (
          <p id={fieldErrorId} role="alert" className="text-danger">
            {t('fieldError')}
          </p>
        )}
      </fieldset>
      <div hidden={sent} className="rounded-card border border-border bg-surface p-5">
        <Field
          label={t('message')}
          hint={`${t('messageHelp', { max: CONTACT_MESSAGE_MAX })} ${formText('counter', { count: userTextLength(message), max: CONTACT_MESSAGE_MAX })}`}
          error={messageError || undefined}
        >
          {(props) => (
            <Textarea
              {...props}
              ref={messageField}
              rows={4}
              value={message}
              onChange={(event) => {
                setMessage(event.target.value);
                setMessageError('');
              }}
              placeholder={t('notePlaceholder')}
            />
          )}
        </Field>
      </div>
      <ActionBar className="py-2 lg:py-0">
        {error && (
          <p role="alert" className="mb-2 text-danger">
            {error}
          </p>
        )}
        {sent ? (
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <p ref={sentStatus} role="status" tabIndex={-1} className="font-semibold text-fg">
              {t('PENDING')}
            </p>
            <Link
              href="/hesap/iletisim?box=OUTGOING"
              className={buttonClasses({ variant: 'secondary' })}
            >
              {t('myRequests')}
            </Link>
          </div>
        ) : (
          <Button type="submit" loading={pending} fullWidth>
            {t('send')}
          </Button>
        )}
      </ActionBar>
    </form>
  );
}
