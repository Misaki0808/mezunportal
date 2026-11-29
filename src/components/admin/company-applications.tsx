'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { companyDecisionSchema } from '@/contracts/company-account';
import { Button, Field, Textarea, useAction } from '@/components/ui';
import { reviewCompanyApplication } from '@/server/actions/company-account';
import { AdminFrame } from './frame';

type Application = {
  id: string;
  contactTitle: string;
  company: { name: string };
  department: { name: string };
  user: { name: string };
  maskedEmail: string;
};

function Decision({ application, done }: { application: Application; done: () => void }) {
  const t = useTranslations('companyAccount');
  const action = useAction();
  const [reason, setReason] = useState('');
  const [invalid, setInvalid] = useState(false);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const decide = (decision: 'APPROVE' | 'REJECT') => {
    const parsed = companyDecisionSchema.safeParse({ id: application.id, decision, reason });
    if (!parsed.success) {
      setInvalid(true);
      reasonRef.current?.focus();
      return;
    }
    setInvalid(false);
    void action.run(() => reviewCompanyApplication(parsed.data), {
      success: t('decisionSaved'),
      onOk: done,
    });
  };
  return (
    <li className="min-w-0 space-y-4 rounded-card border border-border bg-surface p-4">
      <h2 className="font-semibold">{application.company.name}</h2>
      <p className="break-words text-sm text-fg-muted">
        {application.department.name} · {application.user.name} · {application.contactTitle} ·{' '}
        {application.maskedEmail}
      </p>
      <Field
        label={t('decisionReason')}
        required
        error={invalid ? t('decisionInvalid') : undefined}
      >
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
      <div className="flex flex-wrap gap-3">
        <Button type="button" loading={action.busy} onClick={() => decide('APPROVE')}>
          {t('approve')}
        </Button>
        <Button
          type="button"
          variant="secondary"
          loading={action.busy}
          onClick={() => decide('REJECT')}
        >
          {t('reject')}
        </Button>
      </div>
    </li>
  );
}

export function CompanyApplications({ initial }: { initial: Application[] }) {
  const t = useTranslations('companyAccount');
  const [rows, setRows] = useState(initial);
  return (
    <AdminFrame title={t('queueTitle')} description={t('queueDescription')}>
      {rows.length === 0 ? (
        <p>{t('queueEmpty')}</p>
      ) : (
        <ul className="space-y-4">
          {rows.map((row) => (
            <Decision
              key={row.id}
              application={row}
              done={() => setRows((current) => current.filter((item) => item.id !== row.id))}
            />
          ))}
        </ul>
      )}
    </AdminFrame>
  );
}
