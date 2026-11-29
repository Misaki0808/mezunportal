// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { renderWithToasts } from '@/test/render';
import { testConversation } from '@/test/messaging';
import { ConversationList, type ConversationListActions } from './conversation-list';
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
beforeEach(() => vi.clearAllMocks());
it('boş durum, gelen istek ve gönderilmiş isteğin nötr görünümü; aktif sohbet erişilebilir', async () => {
  const respond = vi.fn<ConversationListActions['respond']>().mockResolvedValue({
    ok: true,
    data: { conversationId: 'conversation-1', status: 'ACCEPTED' },
  });
  const { rerender } = renderWithToasts(
    <ConversationList
      list={{ requests: [], chats: [], unreadTotal: 0, requestsOpen: true }}
      actions={{ respond }}
    />,
  );
  expect(screen.queryByRole('button', { name: 'Kabul et' })).toBeNull();
  rerender(
    <ConversationList
      activeId="active"
      list={{
        requests: [testConversation({ view: 'INCOMING_REQUEST' })],
        chats: [testConversation({ id: 'active', view: 'OUTGOING_PENDING' })],
        unreadTotal: 2,
        requestsOpen: true,
      }}
      actions={{ respond }}
    />,
  );
  const active = screen.getByRole('link', { current: 'page' });
  expect(active).toHaveAttribute('href', '/mesajlar/active');
  expect(active).toHaveTextContent('Mesaj isteğin gönderildi');
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Kabul et' })));
  expect(respond).toHaveBeenCalledWith({ conversationId: 'conversation-1', decision: 'ACCEPT' });
  expect(router.push).toHaveBeenCalledWith('/mesajlar/conversation-1');
});
it('ret başarısızsa genel hata gösterir ve listeyi değiştirmez', async () => {
  const respond = vi
    .fn<ConversationListActions['respond']>()
    .mockResolvedValue({ ok: false, errorCode: 'MESSAGE_RECIPIENT_UNAVAILABLE' });
  renderWithToasts(
    <ConversationList
      list={{
        requests: [testConversation({ view: 'INCOMING_REQUEST' })],
        chats: [],
        unreadTotal: 1,
        requestsOpen: true,
      }}
      actions={{ respond }}
    />,
  );
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Reddet' })));
  expect(await screen.findByText(/Kişi.*mesaj|kişiye.*mesaj|Mesaj gönderilemiyor/i)).toBeVisible();
  expect(router.refresh).not.toHaveBeenCalled();
});
