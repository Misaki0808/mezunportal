'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Button, Modal, useAction } from '@/components/ui';
import type { MyJobPostingView } from '@/contracts/job-postings';
import { withdrawCompanyPosting } from '@/server/actions/company-postings';

export function CompanyPostings({ initial }: { initial: MyJobPostingView[] }) {
  const t = useTranslations('companyAccount');
  const jobs = useTranslations('jobs');
  const [items, setItems] = useState(initial);
  const action = useAction();
  const [closing, setClosing] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <Link
        className="press-control inline-flex min-h-11 items-center rounded-control bg-primary px-5 font-semibold text-on-primary"
        href="/firma/ilanlarim/yeni"
      >
        {t('newPosting')}
      </Link>
      {items.length === 0 ? (
        <p>{t('postingEmpty')}</p>
      ) : (
        <ul className="space-y-4">
          {items.map((item) => (
            <li
              key={item.id}
              className="space-y-3 rounded-card border border-border bg-surface p-5 [overflow-wrap:anywhere]"
            >
              <h2 className="font-semibold">{item.title}</h2>
              <p>{jobs(`status.${item.status}`)}</p>
              {item.moderationNote && <p>{item.moderationNote}</p>}
              {(item.status === 'PENDING' || item.status === 'PUBLISHED') && (
                <Button
                  variant="secondary"
                  loading={action.busy}
                  onClick={() => setClosing(item.id)}
                >
                  {t('postingClose')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <Modal
        open={closing !== null}
        onClose={() => setClosing(null)}
        title={t('postingClose')}
        description={t('postingCloseConfirm')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setClosing(null)}>
              {t('cancel')}
            </Button>
            <Button
              loading={action.busy}
              onClick={() => {
                if (!closing) return;
                const id = closing;
                void action.run(() => withdrawCompanyPosting({ postingId: id }), {
                  success: t('postingClosed'),
                  onOk: () => {
                    setItems((current) =>
                      current.map((row) => (row.id === id ? { ...row, status: 'CLOSED' } : row)),
                    );
                    setClosing(null);
                  },
                });
              }}
            >
              {t('postingClose')}
            </Button>
          </>
        }
      >
        {action.error && (
          <p role="alert" className="text-danger">
            {action.error}
          </p>
        )}
      </Modal>
      {!closing && action.error && (
        <p role="alert" className="text-danger">
          {action.error}
        </p>
      )}
    </div>
  );
}
