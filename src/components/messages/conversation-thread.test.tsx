// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithToasts } from '@/test/render';
import { testMessage, testThread } from '@/test/messaging';
import {
  ConversationThread,
  fetchThreadOverHttp,
  mergeThread,
  type FetchThread,
  type ThreadActions,
} from './conversation-thread';

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
const actions = (): ThreadActions => ({
  send: vi.fn(),
  respond: vi.fn(),
  remove: vi.fn(),
  report: vi.fn(),
  block: vi.fn(),
  markRead: vi.fn().mockResolvedValue({ ok: true, data: { lastReadPosition: 1 } }),
});
beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('silme imleci HTTP sorgusuna gider ve gecikmiş yanıtla gerilemez', async () => {
  const before = { at: '2030-06-20T09:00:00.000Z', position: 1 };
  const after = { ...before, position: 2 };
  const fetch = vi
    .fn()
    .mockResolvedValue({ ok: true, status: 200, json: async () => testThread() });
  vi.stubGlobal('fetch', fetch);
  await fetchThreadOverHttp('conversation-1', 9, after);
  const url = new URL(fetch.mock.calls[0]![0], 'http://127.0.0.1');
  expect(url.searchParams.get('after')).toBe('9');
  expect(url.searchParams.get('deletedAt')).toBe(after.at);
  expect(url.searchParams.get('deletedPosition')).toBe('2');
  const current = testThread({ deletionCursor: after });
  expect(mergeThread(current, testThread({ deletionCursor: before })).deletionCursor).toEqual(
    after,
  );
  expect(mergeThread(current, testThread()).deletionCursor).toEqual(after);
});

it('sonraki yenilemede ilerleyen silme imlecini kullanır ve eski gövdeyi kaldırır', async () => {
  vi.useFakeTimers();
  const first = { at: '2030-06-20T09:00:00.000Z', position: 1 };
  const second = { at: '2030-06-20T09:00:01.000Z', position: 1 };
  const fetchThread = vi.fn<FetchThread>().mockResolvedValue(
    testThread({
      messages: [],
      deletedPositions: [1],
      deletionCursor: second,
    }),
  );
  const { unmount } = renderWithToasts(
    <ConversationThread
      initial={testThread({ deletionCursor: first })}
      actions={actions()}
      fetchThread={fetchThread}
    />,
  );
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(fetchThread).toHaveBeenLastCalledWith('conversation-1', 1, first, expect.any(Object));
  expect(screen.queryByText('Merhaba')).not.toBeInTheDocument();
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(fetchThread).toHaveBeenLastCalledWith('conversation-1', 1, second, expect.any(Object));
  unmount();
});

describe('mesaj birleştirme', () => {
  it('yineleneni eklemez, silinen eski içeriği temizler ve gecikmiş yanıtla geri getirmez', () => {
    const initial = testThread();
    const next = testThread({
      messages: [testMessage(), testMessage({ id: 'm2', position: 2 })],
      lastPosition: 2,
      deletedPositions: [1],
    });
    const merged = mergeThread(initial, next);
    expect(merged.messages).toHaveLength(2);
    expect(merged.messages[0]).toMatchObject({ body: null, deleted: true });
    const stale = mergeThread(merged, initial);
    expect(stale.lastPosition).toBe(2);
    expect(stale.messages[0]?.body).toBeNull();
  });
  it('silinen hesap eski mesajlarda da kaldırıldı etiketi ve NULL içerik üretir', () => {
    const initial = testThread({
      messages: [
        testMessage(),
        testMessage({ id: 'mine', position: 2, mine: true, body: 'Benim metnim' }),
      ],
      lastPosition: 2,
    });
    const merged = mergeThread(
      initial,
      testThread({
        counterpart: { userId: 'peer', name: 'Silinmiş kullanıcı', removed: true },
        messages: [],
        lastPosition: 2,
      }),
    );
    expect(merged.messages[0]).toMatchObject({ body: null, deleted: true, senderRemoved: true });
    expect(merged.messages[1]?.body).toBe('Benim metnim');
  });
});

it('görünürken 3 saniye; gizlide durur, görünür olunca yeniler ve istekleri üst üste bindirmez', async () => {
  vi.useFakeTimers();
  const gate = Promise.withResolvers<ReturnType<typeof testThread>>();
  const fetchThread = vi
    .fn<FetchThread>()
    .mockReturnValueOnce(gate.promise)
    .mockResolvedValue(testThread({ messages: [] }));
  const a = actions();
  const { unmount } = renderWithToasts(
    <ConversationThread initial={testThread()} actions={a} fetchThread={fetchThread} />,
  );
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(fetchThread).toHaveBeenCalledWith('conversation-1', 1, null, expect.any(Object));
  await act(async () => vi.advanceTimersByTimeAsync(6000));
  expect(fetchThread).toHaveBeenCalledTimes(1);
  await act(async () =>
    gate.resolve(
      testThread({
        messages: [testMessage({ id: 'new', position: 2, body: 'Yeni mesaj' })],
        lastPosition: 2,
      }),
    ),
  );
  expect(screen.getByText('Yeni mesaj')).toBeVisible();
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  act(() => document.dispatchEvent(new Event('visibilitychange')));
  await act(async () => vi.advanceTimersByTimeAsync(6000));
  expect(fetchThread).toHaveBeenCalledTimes(1);
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  await act(async () => document.dispatchEvent(new Event('visibilitychange')));
  expect(fetchThread).toHaveBeenLastCalledWith('conversation-1', 2, null, expect.any(Object));
  unmount();
  await act(async () => vi.advanceTimersByTimeAsync(6000));
  expect(fetchThread).toHaveBeenCalledTimes(2);
});
it('mesajı hemen gösterir, çift gönderimi önler ve hata sonrası aynı anahtarla tekrar dener', async () => {
  const a = actions();
  const gate = Promise.withResolvers<never>();
  vi.mocked(a.send)
    .mockReturnValueOnce(gate.promise)
    .mockResolvedValueOnce({
      ok: true,
      data: { message: testMessage({ id: 'sent', position: 2, mine: true, body: 'Yeni mesaj' }) },
    });
  renderWithToasts(<ConversationThread initial={testThread()} actions={a} />);
  const input = screen.getByRole('textbox', { name: 'Mesajın' });
  const form = screen.getByRole('button', { name: 'Gönder' }).closest('form')!;
  fireEvent.submit(form);
  expect(a.send).not.toHaveBeenCalled();
  expect(input).toBeInvalid();
  fireEvent.change(input, { target: { value: '  Yeni mesaj  ' } });
  act(() => {
    fireEvent.submit(form);
    fireEvent.submit(form);
  });
  const optimistic = screen.getByText('Yeni mesaj', { exact: true });
  expect(optimistic).toBeVisible();
  expect(optimistic.closest('[aria-hidden="true"]')).not.toBeNull();
  expect(screen.getByText('Gönderiliyor…', { exact: true })).toBeVisible();
  expect(input).toHaveValue('');
  expect(a.send).toHaveBeenCalledTimes(1);
  expect(a.send).toHaveBeenCalledWith({
    conversationId: 'conversation-1',
    body: 'Yeni mesaj',
    clientMessageId: expect.stringMatching(/^[a-f0-9]{32}$/),
  });
  await act(async () => gate.reject(new Error('ağ')));
  expect(await screen.findByText('Bağlantı kurulamadı, tekrar dene.')).toBeVisible();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Tekrar dene' })));
  expect(vi.mocked(a.send).mock.calls[1]).toEqual(vi.mocked(a.send).mock.calls[0]);
  expect(screen.getAllByText('Yeni mesaj', { exact: true })).toHaveLength(1);
  expect(screen.queryByRole('button', { name: 'Tekrar dene' })).not.toBeInTheDocument();
});

it('gönderim yanıtı arada ulaşan karşı taraf mesajını imlecin gerisinde bırakmaz', async () => {
  vi.useFakeTimers();
  const a = actions();
  vi.mocked(a.send).mockResolvedValue({
    ok: true,
    data: { message: testMessage({ id: 'mine', position: 3, mine: true, body: 'Benim yanıtım' }) },
  });
  const fetchThread = vi.fn<FetchThread>().mockResolvedValue(
    testThread({
      lastPosition: 3,
      messages: [testMessage({ id: 'peer', position: 2, body: 'Araya gelen' })],
    }),
  );
  renderWithToasts(
    <ConversationThread initial={testThread()} actions={a} fetchThread={fetchThread} />,
  );
  fireEvent.change(screen.getByRole('textbox', { name: 'Mesajın' }), {
    target: { value: 'Benim yanıtım' },
  });
  await act(async () =>
    fireEvent.submit(screen.getByRole('button', { name: 'Gönder' }).closest('form')!),
  );
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(fetchThread).toHaveBeenCalledWith('conversation-1', 1, null, expect.any(Object));
  expect(screen.getByRole('log')).toHaveTextContent(/Araya gelen.*Benim yanıtım/);
  expect(screen.getAllByText('Benim yanıtım', { exact: true })).toHaveLength(1);
});

it('gelen isteği kabul edince anında sohbet durumunu çeker, bekleyene yazma alanı açmaz', async () => {
  const a = actions();
  vi.mocked(a.respond).mockResolvedValue({
    ok: true,
    data: { conversationId: 'conversation-1', status: 'ACCEPTED' },
  });
  const fetchThread = vi.fn<FetchThread>().mockResolvedValue(testThread());
  renderWithToasts(
    <ConversationThread
      initial={testThread({ view: 'INCOMING_REQUEST', canSend: false })}
      actions={a}
      fetchThread={fetchThread}
    />,
  );
  expect(screen.queryByRole('textbox', { name: 'Mesajın' })).toBeNull();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Kabul et' })));
  expect(a.respond).toHaveBeenCalledWith({ conversationId: 'conversation-1', decision: 'ACCEPT' });
  expect(fetchThread).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('textbox', { name: 'Mesajın' })).toBeVisible();
});
it('şikâyette boş neden alan altında reddedilir; karşı taraf mesajına doğru kimlik gider', async () => {
  const a = actions();
  vi.mocked(a.report).mockResolvedValue({ ok: true, data: { reported: true } });
  renderWithToasts(<ConversationThread initial={testThread()} actions={a} />);
  fireEvent.click(screen.getByRole('button', { name: 'Şikâyet et' }));
  const send = screen.getByRole('button', { name: 'Şikâyeti gönder' });
  fireEvent.click(send);
  expect(a.report).not.toHaveBeenCalled();
  const reason = screen.getByRole('textbox', { name: /Neden şikâyet/ });
  expect(reason).toBeInvalid();
  expect(reason).toHaveFocus();
  fireEvent.change(reason, { target: { value: 'Uygunsuz bir mesaj' } });
  await act(async () => fireEvent.click(send));
  expect(a.report).toHaveBeenCalledWith({ messageId: 'message-1', reason: 'Uygunsuz bir mesaj' });
});

it.each([
  ['tekerlek', () => fireEvent.wheel(window, { deltaY: -400 })],
  ['dokunma', () => fireEvent.touchMove(window)],
])(
  'yazma alanı klavye açılmadan önceki %s kaydırmasına saygı gösterir ve kapanışta sıfırlanır',
  async (_, scroll) => {
    vi.useFakeTimers();
    const root = document.documentElement;
    const scrollIntoView = vi.fn();
    renderWithToasts(<ConversationThread initial={testThread()} actions={actions()} />);
    const composer = screen.getByRole('textbox', { name: 'Mesajın' });
    Object.defineProperty(composer, 'scrollIntoView', { value: scrollIntoView });
    const keyboard = (open: boolean) =>
      act(async () => {
        if (open) root.dataset.keyboard = 'open';
        else delete root.dataset.keyboard;
        await vi.advanceTimersByTimeAsync(32);
      });

    try {
      composer.focus();
      scroll();
      await keyboard(true);
      expect(scrollIntoView).not.toHaveBeenCalled();

      await keyboard(false);
      await keyboard(true);
      expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'nearest' });

      await keyboard(true);
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
    } finally {
      delete root.dataset.keyboard;
    }
  },
);

it('gönderim yanıtı kaybolsa da yenilemede teslim görüldüğünde geçici balon kalkar', async () => {
  vi.useFakeTimers();
  const a = actions();
  vi.mocked(a.send).mockRejectedValueOnce(new Error('ağ'));
  const fetchThread = vi.fn<FetchThread>().mockImplementation(async () => {
    const id = vi.mocked(a.send).mock.calls[0]![0].clientMessageId;
    return testThread({
      lastPosition: 2,
      messages: [testMessage({ id: `sent.${id}`, position: 2, body: 'Teslim edilen', mine: true })],
    });
  });
  renderWithToasts(
    <ConversationThread initial={testThread()} actions={a} fetchThread={fetchThread} />,
  );
  fireEvent.change(screen.getByRole('textbox', { name: 'Mesajın' }), {
    target: { value: 'Teslim edilen' },
  });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Gönder' })));
  expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeVisible();
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(screen.queryByRole('button', { name: 'Tekrar dene' })).not.toBeInTheDocument();
  expect(screen.getAllByText('Teslim edilen')).toHaveLength(1);
  expect(screen.getByText('Teslim edilen').closest('[aria-hidden="true"]')).toBeNull();
});
