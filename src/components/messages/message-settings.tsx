'use client';

import { useHydrated } from '@/hooks/use-hydrated';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button, Card, Switch, useAction } from '@/components/ui';
import type {
  BlockUserInput,
  MessageSettings as Settings,
  SetMessageRequestsOpenInput,
} from '@/contracts/messaging';
import type { ActionResult } from '@/contracts/result';

export type MessageSettingsActions = {
  setOpen: (input: SetMessageRequestsOpenInput) => Promise<ActionResult<Settings>>;
  unblock: (input: BlockUserInput) => Promise<ActionResult<{ userId: string }>>;
};

/** Mesaj ayarları: "Mesaj isteği al" anahtarı ve engellenenler listesi (engel buradan kaldırılır). */
export function MessageSettings({
  initial,
  actions,
}: {
  initial: Settings;
  actions: MessageSettingsActions;
}) {
  const hydrated = useHydrated();
  const t = useTranslations('messaging.settings');
  const [settings, setSettings] = useState(initial);
  const toggle = useAction();
  const unblock = useAction();
  return (
    <div data-hydrated={hydrated ? 'true' : undefined} className="flex flex-col gap-4">
      <Card>
        <Switch
          label={t('requestsLabel')}
          description={t('requestsHint')}
          checked={settings.requestsOpen}
          disabled={toggle.busy}
          onChange={(event) => {
            const open = event.target.checked;
            void toggle.run(() => actions.setOpen({ open }), {
              success: t('requestsSaved'),
              onOk: (next) => setSettings(next),
            });
          }}
        />
        {toggle.error && (
          <p role="alert" className="mt-2 text-danger">
            {toggle.error}
          </p>
        )}
      </Card>
      <Card>
        <h2 className="text-lg font-semibold text-fg">{t('blockedTitle')}</h2>
        {settings.blocks.length === 0 ? (
          <p className="mt-2 text-fg-muted">{t('blockedEmpty')}</p>
        ) : (
          <ul className="mt-2 flex flex-col divide-y divide-border">
            {settings.blocks.map((block) => (
              <li key={block.userId} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate text-fg">{block.name}</span>
                <Button
                  variant="secondary"
                  aria-label={t('unblockOne', { name: block.name })}
                  loading={unblock.busy}
                  onClick={() =>
                    void unblock.run(() => actions.unblock({ userId: block.userId }), {
                      success: t('unblockedToast'),
                      onOk: () =>
                        setSettings((state) => ({
                          ...state,
                          blocks: state.blocks.filter((row) => row.userId !== block.userId),
                        })),
                    })
                  }
                >
                  {t('unblock')}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {unblock.error && (
          <p role="alert" className="mt-2 text-danger">
            {unblock.error}
          </p>
        )}
      </Card>
    </div>
  );
}
