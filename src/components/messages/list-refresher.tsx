'use client';

import { useCallback, useRef, useState } from 'react';

import {
  conversationListSchema,
  type ConversationList as ConversationListData,
} from '@/contracts/messaging';

import { ConversationList, type ConversationListActions } from './conversation-list';
import { useVisiblePolling } from './use-visible-polling';

export function RefreshingConversationList({
  initial,
  actions,
  activeId,
  desktopOnly = false,
}: {
  initial: ConversationListData;
  actions: ConversationListActions;
  activeId?: string;
  desktopOnly?: boolean;
}) {
  const [snapshot, setSnapshot] = useState<{
    initial: ConversationListData;
    list: ConversationListData;
  }>();
  const cache = useRef<{ initial: ConversationListData; etag: string | null }>(null);
  const polling = useRef(false);
  const refresh = useCallback(async () => {
    if (polling.current) return;
    polling.current = true;
    try {
      const etag = cache.current?.initial === initial ? cache.current.etag : null;
      const response = await fetch('/api/mesajlar', {
        cache: 'no-store',
        headers: etag ? { 'If-None-Match': etag } : undefined,
      });
      if (response.ok) {
        const list = conversationListSchema.parse(await response.json());
        cache.current = { initial, etag: response.headers.get('etag') };
        setSnapshot({ initial, list });
      }
    } catch {
      // Keep the current inbox if the network is temporarily unavailable.
    } finally {
      polling.current = false;
    }
  }, [initial]);
  useVisiblePolling(refresh, { desktopOnly });

  return (
    <ConversationList
      list={snapshot?.initial === initial ? snapshot.list : initial}
      activeId={activeId}
      actions={actions}
    />
  );
}
