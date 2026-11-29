'use client';
import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Field, Modal, Textarea, useAction } from '@/components/ui';
import { havuzReportSchema } from '@/contracts/havuz';
import { submitCompanyHavuzReport } from '@/server/actions/company-havuz';

export function CompanyHavuzReport({
  id,
  target,
  text,
}: {
  id: string;
  target: 'QUESTION' | 'ANSWER';
  text: string;
}) {
  const t = useTranslations('havuz');
  const ui = useTranslations('ui');
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [invalid, setInvalid] = useState(false);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const action = useAction();
  return (
    <>
      <Button
        variant="secondary"
        aria-label={ui('namedAction', { action: t('report'), target: text })}
        onClick={() => setOpen(true)}
      >
        {t('report')}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t('report')}>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const parsed = havuzReportSchema.safeParse({ id, target, reason });
            if (!parsed.success) {
              setInvalid(true);
              reasonRef.current?.focus();
              return;
            }
            setInvalid(false);
            void action.run(() => submitCompanyHavuzReport(parsed.data), {
              success: t('reported'),
              onOk: () => {
                setReason('');
                setOpen(false);
              },
            });
          }}
        >
          <Field label={t('reportReason')} required error={invalid ? t('invalid') : undefined}>
            {(props) => (
              <Textarea
                {...props}
                ref={reasonRef}
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                  setInvalid(false);
                }}
              />
            )}
          </Field>
          {action.error && (
            <p role="alert" className="text-danger">
              {action.error}
            </p>
          )}
          <Button type="submit" loading={action.busy}>
            {t('reportSubmit')}
          </Button>
        </form>
      </Modal>
    </>
  );
}
