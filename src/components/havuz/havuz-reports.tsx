'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button, Field, Modal, Textarea } from '@/components/ui';
import { useAction } from '@/components/ui/use-action';
import { resolveHavuzReportSchema } from '@/contracts/havuz';
import { resolveHavuzReport } from '@/server/actions/havuz';
import type { listHavuzModeration } from '@/server/services/havuz-moderation';

type Reports = Awaited<ReturnType<typeof listHavuzModeration>>['reports'];
export function HavuzReports({ reports }: { reports: Reports }) {
  const t = useTranslations('havuz');
  const ui = useTranslations('ui');
  const router = useRouter();
  const action = useAction();
  const [choice, setChoice] = useState<{ id: string; decision: 'REMOVE' | 'DISMISS' }>();
  const [reason, setReason] = useState('');
  const [invalid, setInvalid] = useState(false);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  if (!reports.length) return null;
  return (
    <section className="mt-6 flex min-w-0 flex-col gap-4">
      <h2 className="text-xl font-semibold">
        {t('reportQueue')} · {t('title')}
      </h2>
      <ul className="flex flex-col gap-3">
        {reports.map((report) => (
          <li
            key={report.id}
            className="flex min-w-0 flex-col gap-3 rounded-card border border-border bg-surface p-4"
          >
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              {report.question?.text ?? report.answer?.text}
            </p>
            <p className="whitespace-pre-wrap text-sm text-fg-muted [overflow-wrap:anywhere]">
              {report.reason}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                aria-label={ui('namedAction', { action: t('resolve'), target: report.reason })}
                onClick={() => setChoice({ id: report.id, decision: 'DISMISS' })}
              >
                {t('resolve')}
              </Button>
              <Button
                variant="secondary"
                aria-label={ui('namedAction', {
                  action: t('removeReported'),
                  target: report.reason,
                })}
                onClick={() => setChoice({ id: report.id, decision: 'REMOVE' })}
              >
                {t('removeReported')}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Modal open={Boolean(choice)} onClose={() => setChoice(undefined)} title={t('reportQueue')}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const parsed = resolveHavuzReportSchema.safeParse({ ...choice, reason });
            if (!parsed.success) {
              setInvalid(true);
              reasonRef.current?.focus();
              return;
            }
            setInvalid(false);
            void action.run(() => resolveHavuzReport(parsed.data), {
              success: t('reportResolved'),
              onOk: () => {
                setChoice(undefined);
                setReason('');
                router.refresh();
              },
            });
          }}
          noValidate
        >
          <Field label={t('reportReason')} required error={invalid ? t('invalid') : undefined}>
            {(control) => (
              <Textarea
                {...control}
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
            {choice?.decision === 'REMOVE' ? t('removeReported') : t('resolve')}
          </Button>
        </form>
      </Modal>
    </section>
  );
}
