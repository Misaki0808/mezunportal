'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useHydrated } from '@/hooks/use-hydrated';
import { Button, useAction } from '@/components/ui';
import { setSavedJobPosting } from '@/server/actions/job-postings';

export function SavePostingButton({
  postingId,
  title,
  initialSaved,
  removeOnly = false,
}: {
  postingId: string;
  title: string;
  initialSaved: boolean;
  removeOnly?: boolean;
}) {
  const t = useTranslations('jobs');
  const hydrated = useHydrated();
  const router = useRouter();
  const action = useAction();
  const errorId = useId();
  const [state, setState] = useState({ initial: initialSaved, saved: initialSaved });
  const saved = state.initial === initialSaved ? state.saved : initialSaved;

  return (
    <div
      data-hydrated={hydrated ? 'true' : undefined}
      className="flex shrink-0 flex-col items-start gap-1"
    >
      <Button
        className="min-h-11 px-2 sm:px-3"
        variant={saved || removeOnly ? 'secondary' : 'ghost'}
        aria-label={t(removeOnly ? 'removeSavedPosting' : 'savePosting', { title })}
        aria-pressed={removeOnly ? undefined : saved}
        aria-describedby={action.error ? errorId : undefined}
        loading={action.busy || (removeOnly && !saved)}
        onClick={() => {
          const next = !removeOnly && !saved;
          void action.run(
            () => {
              setState({ initial: initialSaved, saved: next });
              return setSavedJobPosting({ postingId, saved: next });
            },
            {
              onOk: (result) => {
                setState({ initial: initialSaved, saved: result.saved });
                router.refresh();
              },
              onFailure: () => setState({ initial: initialSaved, saved }),
            },
          );
        }}
      >
        {t(removeOnly ? 'removeSaved' : saved ? 'postingSaved' : 'save')}
      </Button>
      {action.error && (
        <p id={errorId} role="alert" className="max-w-28 break-words text-sm text-danger">
          {action.error}
        </p>
      )}
    </div>
  );
}
