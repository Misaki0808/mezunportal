import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireVerifiedMember: vi.fn(),
  getConversation: vi.fn(),
  db: vi.fn(() => ({ synthetic: 'db' })),
}));
vi.mock('@/server/permissions', () => ({ requireVerifiedMember: mocks.requireVerifiedMember }));
vi.mock('@/server/services/messaging', () => ({ getConversation: mocks.getConversation }));
vi.mock('@/server/db', () => ({ getDb: mocks.db }));
vi.mock('next/navigation', () => ({ unstable_rethrow: vi.fn() }));

import { codedNotFound } from '@/lib/errors';

import { GET } from './route';

const silent = () => vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
const chatRequest = (query = '') =>
  GET(new Request(`http://127.0.0.1/api/mesajlar/c1${query}`), {
    params: Promise.resolve({ id: 'c1' }),
  });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.db.mockReturnValue({ synthetic: 'db' });
  mocks.requireVerifiedMember.mockResolvedValue({ userId: 'u-me' });
});

describe('sohbet yenileme uç noktası', () => {
  it('bağımsız silme imlecini oturumdaki üyeyle servise taşır', async () => {
    mocks.getConversation.mockResolvedValue({ messages: [] });
    const at = '2030-06-20T09:00:00.000Z';
    expect(
      (await chatRequest(`?after=12&deletedAt=${encodeURIComponent(at)}&deletedPosition=3`)).status,
    ).toBe(200);
    expect(mocks.getConversation).toHaveBeenCalledWith({ synthetic: 'db' }, 'u-me', {
      conversationId: 'c1',
      after: 12,
      deletedAfter: { at, position: 3 },
    });
  });
  it('kimliği ve after değerini servise iletir; kullanıcı kimliği oturumdan gelir', async () => {
    mocks.getConversation.mockResolvedValue({ messages: [], lastPosition: 4 });
    const response = await chatRequest('?after=3');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(mocks.getConversation).toHaveBeenCalledWith({ synthetic: 'db' }, 'u-me', {
      conversationId: 'c1',
      after: 3,
      deletedAfter: undefined,
    });
    await chatRequest();
    expect(mocks.getConversation).toHaveBeenLastCalledWith({ synthetic: 'db' }, 'u-me', {
      conversationId: 'c1',
      after: undefined,
      deletedAfter: undefined,
    });
  });

  it('üye olmayan kişi 404 alır; yanıtta içerik yoktur', async () => {
    mocks.getConversation.mockRejectedValue(codedNotFound('RESOURCE_NOT_FOUND'));
    const response = await chatRequest('?after=0');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ errorCode: 'RESOURCE_NOT_FOUND' });
  });

  it('geçersiz sorgu (sayı olmayan after) 422 ile kararlı kod döndürür, günlüğe yazılmaz', async () => {
    const { ZodError } = await import('zod');
    mocks.getConversation.mockRejectedValue(new ZodError([]));
    const write = silent();
    try {
      const response = await chatRequest('?after=abc');
      expect(response.status).toBe(422);
      expect(await response.json()).toEqual({ errorCode: 'VALIDATION_INVALID' });
      expect(write).not.toHaveBeenCalled();
    } finally {
      write.mockRestore();
    }
  });
});

it('boş delta değişmediyse gövdesiz 304 döner, engel ve durum değişikliğinde tekrar denetler', async () => {
  mocks.getConversation.mockResolvedValue({
    messages: [],
    lastPosition: 3,
    view: 'OUTGOING_PENDING',
  });
  const first = await chatRequest('?after=3');
  const etag = first.headers.get('etag')!;
  expect(etag).toBeTruthy();
  const same = () =>
    GET(
      new Request('http://127.0.0.1/api/mesajlar/c1?after=3', {
        headers: { 'If-None-Match': etag },
      }),
      { params: Promise.resolve({ id: 'c1' }) },
    );
  const unchanged = await same();
  expect(unchanged.status).toBe(304);
  expect(await unchanged.text()).toBe('');
  mocks.getConversation.mockResolvedValue({ messages: [], lastPosition: 3, view: 'ACTIVE' });
  expect((await same()).status).toBe(200);
  mocks.getConversation.mockRejectedValue(codedNotFound('RESOURCE_NOT_FOUND'));
  expect((await same()).status).toBe(404);
});

it('aynı sohbet görünümü farklı oturum için aynı ETag ile 304 olmaz', async () => {
  mocks.getConversation.mockResolvedValue({ messages: [], lastPosition: 0, view: 'ACTIVE' });
  const first = await chatRequest();
  mocks.requireVerifiedMember.mockResolvedValue({ userId: 'u-other' });
  const next = await GET(
    new Request('http://127.0.0.1/api/mesajlar/c1', {
      headers: { 'If-None-Match': first.headers.get('etag')! },
    }),
    { params: Promise.resolve({ id: 'c1' }) },
  );
  expect(next.status).toBe(200);
  expect(next.headers.get('etag')).not.toBe(first.headers.get('etag'));
  expect(await next.json()).toEqual(await first.json());
});
