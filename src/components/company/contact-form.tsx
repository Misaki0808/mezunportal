'use client';
import { useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Button, Checkbox, Field, Textarea, useAction } from '@/components/ui';
import { companyContactSchema, type CompanyContactTarget } from '@/contracts/company-seekers';
import { sendContactRequestSchema } from '@/contracts/contact-request';
import { type ContactField } from '@/contracts/privacy';
import { requestCompanyContact } from '@/server/actions/company-contact';
import { useHydrated } from '@/hooks/use-hydrated';

export function CompanyContactForm({
  target,
  fields,
}: {
  target: CompanyContactTarget;
  fields: ContactField[];
}) {
  const t = useTranslations('companyAccount');
  const hydrated = useHydrated();
  const labels = useTranslations('privacyScreens.fields');
  const [selected, setSelected] = useState<ContactField[]>([]);
  const [message, setMessage] = useState('');
  const [invalidFields, setInvalidFields] = useState(false);
  const [invalidMessage, setInvalidMessage] = useState(false);
  const [sent, setSent] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const action = useAction();
  const fieldsErrorId = useId();
  return sent ? (
    <div className="space-y-3">
      <p role="status">{t('contactSent')}</p>
      <Link
        href="/firma/talepler"
        className="inline-flex min-h-11 items-center text-primary underline"
      >
        {t('requestsTitle')}
      </Link>
    </div>
  ) : (
    <form
      data-hydrated={hydrated || undefined}
      className="space-y-4 rounded-card border border-border bg-surface p-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = companyContactSchema.safeParse({ target, fields: selected, message });
        if (!parsed.success) {
          const fieldsBad = !sendContactRequestSchema.shape.fields.safeParse(selected).success;
          const messageBad = !sendContactRequestSchema.shape.message.safeParse(message).success;
          setInvalidFields(fieldsBad);
          setInvalidMessage(messageBad);
          (fieldsBad ? first : messageRef).current?.focus();
          return;
        }
        setInvalidFields(false);
        setInvalidMessage(false);
        void action.run(() => requestCompanyContact(parsed.data), {
          success: t('contactSent'),
          onOk: () => setSent(true),
        });
      }}
    >
      <fieldset aria-describedby={invalidFields ? fieldsErrorId : undefined}>
        <legend className="font-semibold">{t('contactFields')}</legend>
        {fields.map((field, index) => (
          <Checkbox
            key={field}
            ref={index === 0 ? first : undefined}
            aria-invalid={invalidFields || undefined}
            label={labels(field)}
            checked={selected.includes(field)}
            onChange={(event) => {
              setInvalidFields(false);
              setSelected((current) =>
                event.target.checked
                  ? [...current, field]
                  : current.filter((item) => item !== field),
              );
            }}
          />
        ))}
      </fieldset>
      <Field label={t('contactMessage')} error={invalidMessage ? t('contactInvalid') : undefined}>
        {(props) => (
          <Textarea
            {...props}
            ref={messageRef}
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
              setInvalidMessage(false);
            }}
          />
        )}
      </Field>
      {invalidFields && (
        <p id={fieldsErrorId} role="alert" className="text-danger">
          {t('contactInvalid')}
        </p>
      )}
      {action.error && (
        <p role="alert" className="text-danger">
          {action.error}
        </p>
      )}
      <Button type="submit" loading={action.busy}>
        {t('contactSubmit')}
      </Button>
    </form>
  );
}
