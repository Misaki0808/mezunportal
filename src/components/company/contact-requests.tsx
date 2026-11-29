'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, useAction } from '@/components/ui';
import type { ContactRequestPage } from '@/contracts/contact-request';
import {
  listCompanyContactRequests,
  withdrawCompanyContact,
} from '@/server/actions/company-contact';

export function CompanyContactRequests({ initial }: { initial: ContactRequestPage }) {
  const t = useTranslations('companyAccount');
  const statuses = useTranslations('privacyScreens.contacts');
  const labels = useTranslations('privacyScreens.fields');
  const [data, setData] = useState(initial);
  const action = useAction();
  return (
    <div className="space-y-4">
      {data.items.length === 0 ? (
        <p>{t('requestsEmpty')}</p>
      ) : (
        <ul className="space-y-4">
          {data.items.map((item) => (
            <li
              key={item.id}
              className="space-y-3 rounded-card border border-border bg-surface p-5 [overflow-wrap:anywhere]"
            >
              <h2 className="font-semibold">{item.counterpart?.name ?? item.origin?.title}</h2>
              <p>{statuses(item.status)}</p>
              {item.revealed && (
                <dl>
                  {Object.entries(item.revealed).map(([field, value]) => (
                    <div key={field}>
                      <dt className="font-medium">
                        {labels(field as 'EMAIL' | 'PHONE' | 'SOCIAL_LINKS' | 'LINKEDIN')}
                      </dt>
                      <dd>
                        {typeof value === 'object'
                          ? Object.entries(value)
                              .map(([key, url]) => `${key}: ${url}`)
                              .join(', ')
                          : value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {item.status === 'PENDING' && (
                <Button
                  variant="secondary"
                  loading={action.busy}
                  onClick={() =>
                    void action.run(() => withdrawCompanyContact({ requestId: item.id }), {
                      success: t('withdrawn'),
                      onOk: () =>
                        setData((current) => ({
                          ...current,
                          items: current.items.map((row) =>
                            row.id === item.id ? { ...row, status: 'WITHDRAWN' } : row,
                          ),
                        })),
                    })
                  }
                >
                  {t('withdraw')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {action.error && (
        <p role="alert" className="text-danger">
          {action.error}
        </p>
      )}
      {data.nextCursor && (
        <Button
          variant="secondary"
          loading={action.busy}
          onClick={() =>
            void action.run(() => listCompanyContactRequests({ cursor: data.nextCursor! }), {
              onOk: (next) =>
                setData((current) => ({ ...next, items: [...current.items, ...next.items] })),
            })
          }
        >
          {t('more')}
        </Button>
      )}
    </div>
  );
}
