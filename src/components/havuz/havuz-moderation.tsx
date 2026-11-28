'use client';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button, EmptyState } from '@/components/ui';
import { useAction } from '@/components/ui/use-action';
import { useHydrated } from '@/hooks/use-hydrated';
import { moderateHavuz } from '@/server/actions/havuz';
import type { listHavuzModeration } from '@/server/services/havuz-moderation';

type Queue = Awaited<ReturnType<typeof listHavuzModeration>>;
export function HavuzModeration({ queue }: { queue: Queue }) {
  const hydrated = useHydrated();
  const t = useTranslations('havuz');
  const ui = useTranslations('ui');
  const action = useAction();
  const router = useRouter();
  const items = [
    ...queue.questions.map((row) => ({ ...row, target: 'QUESTION' as const })),
    ...queue.answers.map((row) => ({ ...row, target: 'ANSWER' as const })),
  ];
  return (
    <section data-hydrated={hydrated ? 'true' : undefined} className="flex min-w-0 flex-col gap-4">
      <h2 className="text-xl font-semibold">{t('reviewQueue')}</h2>
      {action.error && (
        <p role="alert" className="text-danger">
          {action.error}
        </p>
      )}
      {items.length === 0 ? (
        <EmptyState title={t('noModeration')} />
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li
              key={`${item.target}-${item.id}`}
              className="flex min-w-0 flex-col gap-3 rounded-card border border-border bg-surface p-4"
            >
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{item.text}</p>
              <p className="text-sm text-fg-muted">
                {item.department.name} · {item.status === 'REVIEW' ? t('review') : t('waiting')}
              </p>
              <div className="flex flex-wrap gap-2">
                {item.status === 'REVIEW' && (
                  <Button
                    variant="secondary"
                    aria-label={ui('namedAction', { action: t('publish'), target: item.text })}
                    loading={action.busy}
                    onClick={() =>
                      void action.run(
                        () =>
                          moderateHavuz({ id: item.id, target: item.target, decision: 'PUBLISH' }),
                        { success: t('reviewed'), onOk: () => router.refresh() },
                      )
                    }
                  >
                    {t('publish')}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  aria-label={ui('namedAction', { action: t('reject'), target: item.text })}
                  loading={action.busy}
                  onClick={() =>
                    void action.run(
                      () => moderateHavuz({ id: item.id, target: item.target, decision: 'REJECT' }),
                      { success: t('reviewed'), onOk: () => router.refresh() },
                    )
                  }
                >
                  {t('reject')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
