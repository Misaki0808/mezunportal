'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { captureFocus, rescueFocus } from '@/components/ui/focus-rescue';
import type { ActionResult } from '@/contracts/result';
import { safeClientAction } from '@/lib/safe-client-action';
import { isExpectedState } from '@/lib/expected-states';
import { getInterviewQuestions } from '@/server/actions/interview-questions';
import type { InterviewFilters, InterviewQuestionBank } from '@/contracts/interview-questions';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Select,
  SkeletonText,
  buttonClasses,
} from '@/components/ui';

type Group = InterviewQuestionBank['groups'][number];
function QuestionCards({
  groups,
  total = 0,
  filtered = false,
  firstPageHref = '/mulakat-tuyolari',
}: {
  groups: Group[];
  /** Süzgece uyan toplam şirket: sayfa boşken bile > 0 ise sorun "kayıt yok" değil "bu sayfa boş"tur. */
  total?: number;
  /** Şirket, sektör ya da arama süzgeci var: boş sonuç "henüz yok" değil "eşleşme yok" demektir. */
  filtered?: boolean;
  firstPageHref?: string;
}) {
  const t = useTranslations('interviewBank');
  if (!groups.length) {
    // Aralık dışı sayfa: toplam var, bu sayfa boş (gizlilik ya da "henüz yok" değil).
    if (total > 0)
      return (
        <EmptyState
          title={t('pageEmpty')}
          description={t('pageEmptyHint')}
          action={
            <Link href={firstPageHref} className={buttonClasses({ variant: 'secondary' })}>
              {t('firstPage')}
            </Link>
          }
        />
      );
    if (filtered)
      return (
        <EmptyState
          title={t('noMatch')}
          description={t('noMatchHint')}
          action={
            <Link href="/mulakat-tuyolari" className={buttonClasses({ variant: 'secondary' })}>
              {t('clear')}
            </Link>
          }
        />
      );
    return (
      <EmptyState
        title={t('empty')}
        description={t('emptyHint')}
        action={
          <Link href="/deneyim/yeni" className={buttonClasses()}>
            {t('share')}
          </Link>
        }
      />
    );
  }
  return (
    <div className="grid gap-7">
      {groups.map((group) => (
        <section key={group.companyId}>
          <h2 className="text-xl font-semibold">
            <Link
              href={`/sirketler/${group.companySlug}`}
              className="press-control inline-flex min-h-11 items-center text-primary"
            >
              {group.companyName}
            </Link>
          </h2>
          <ul className="mt-2 grid gap-3">
            {group.questions.map((question, index) => (
              <li
                key={index}
                className="rounded-card border border-border bg-surface p-5 shadow-card"
              >
                <div className="flex flex-wrap gap-2">
                  <Badge tone="category">
                    {t(question.category === 'QUESTION' ? 'question' : 'process')}
                  </Badge>
                </div>
                <p className="mt-3 break-words text-base">{question.text}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
export function CompanyQuestionCards({ companyId }: { companyId: string }) {
  const t = useTranslations('ui.button');
  const [result, setResult] = useState<ActionResult<InterviewQuestionBank> | null>(null);
  const [attempt, setAttempt] = useState(0);
  function retry() {
    const trigger = captureFocus();
    const panel = trigger?.closest<HTMLElement>('[role="tabpanel"]');
    setResult(null);
    setAttempt((previous) => previous + 1);
    rescueFocus(trigger, {
      target: () => (panel?.isConnected && !panel.hidden ? panel : null),
    });
  }

  useEffect(() => {
    // Şirketin yazarlı deneyimlerinden bağımsız olarak yalnız anonim tüyo izdüşümünü getir.
    let active = true;
    void safeClientAction(() => getInterviewQuestions({ companyId })).then((response) => {
      if (active) setResult(response);
    });
    return () => {
      active = false;
    };
  }, [companyId, attempt]);

  if (!result)
    return (
      <div aria-busy="true" role="status">
        <span className="sr-only">{t('loading')}</span>
        <SkeletonText />
      </div>
    );
  if (!result.ok)
    return (
      <ErrorState
        errorCode={result.errorCode}
        onRetry={isExpectedState(result.errorCode) ? undefined : retry}
      />
    );
  return <QuestionCards groups={result.data.groups} />;
}

export function QuestionBank({
  data,
  filters,
}: {
  data: InterviewQuestionBank;
  filters: InterviewFilters;
}) {
  const t = useTranslations('interviewBank');
  const pageCount = Math.max(1, Math.ceil(data.total / data.pageSize));
  const pageLink = (page: number) => {
    const params = new URLSearchParams();
    if (filters.companyId) params.set('companyId', filters.companyId);
    if (filters.sectorId) params.set('sectorId', filters.sectorId);
    if (filters.q) params.set('q', filters.q);
    params.set('page', String(page));
    return `/mulakat-tuyolari?${params.toString()}`;
  };
  return (
    <div className="w-full min-w-0">
      <PageHeader title={t('title')} description={t('description')} />
      <form
        action="/mulakat-tuyolari"
        className="mt-7 grid gap-4 rounded-card border border-border bg-surface p-4 shadow-card sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.2fr_auto] lg:items-end"
      >
        <Field label={t('company')}>
          {(props) => (
            <Select {...props} name="companyId" defaultValue={filters.companyId}>
              <option value="">{t('allCompanies')}</option>
              {data.companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t('sector')}>
          {(props) => (
            <Select {...props} name="sectorId" defaultValue={filters.sectorId}>
              <option value="">{t('allSectors')}</option>
              {data.sectors.map((sector) => (
                <option key={sector.id} value={sector.id}>
                  {sector.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t('search')}>
          {(props) => <Input {...props} name="q" defaultValue={filters.q} maxLength={100} />}
        </Field>
        <div className="flex items-end sm:col-span-2 lg:col-span-1">
          <Button type="submit" fullWidth>
            {t('apply')}
          </Button>
        </div>
      </form>
      <div className="mt-8">
        {data.total > 0 && (
          <p className="mb-4 text-fg-muted">{t('totalCompanies', { count: data.total })}</p>
        )}
        <QuestionCards
          groups={data.groups}
          total={data.total}
          filtered={Boolean(filters.companyId || filters.sectorId || filters.q)}
          firstPageHref={pageLink(1)}
        />
        {pageCount > 1 && (
          <nav aria-label={t('pagination')} className="mt-6 flex flex-wrap items-center gap-3">
            {data.page > 1 && (
              <Link
                className={buttonClasses({ variant: 'secondary' })}
                href={pageLink(data.page - 1)}
              >
                {t('previous')}
              </Link>
            )}
            <span>{t('page', { page: data.page, total: pageCount })}</span>
            {data.page < pageCount && (
              <Link
                className={buttonClasses({ variant: 'secondary' })}
                href={pageLink(data.page + 1)}
              >
                {t('next')}
              </Link>
            )}
          </nav>
        )}
      </div>
    </div>
  );
}
