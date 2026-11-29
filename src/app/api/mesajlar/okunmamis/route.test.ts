import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireVerifiedMember: vi.fn(),
  countUnread: vi.fn(),
  db: vi.fn(() => ({ synthetic: 'db' })),
}));
vi.mock('@/server/permissions', () => ({ requireVerifiedMember: mocks.requireVerifiedMember }));
vi.mock('@/server/services/messaging', () => ({
  countUnread: mocks.countUnread,
}));
vi.mock('@/server/db', () => ({ getDb: mocks.db }));
vi.mock('next/navigation', () => ({ unstable_rethrow: vi.fn() }));

import { codedForbidden, codedUnauthenticated } from '@/lib/errors';

import { GET } from './route';

const silent = () => vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.db.mockReturnValue({ synthetic: 'db' });
  mocks.requireVerifiedMember.mockResolvedValue({ userId: 'u-me' });
});

describe('okunmamış mesaj sayısı uç noktası', () => {
  it('yalnız oturumdaki kullanıcının sayısını önbelleksiz döndürür', async () => {
    mocks.countUnread.mockResolvedValue({ unread: 3 });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ unread: 3 });
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(mocks.countUnread).toHaveBeenCalledWith({ synthetic: 'db' }, 'u-me');
  });

  it('oturum yoksa 401, doğrulanmamış üyede 403; sayaç hiç çağrılmaz', async () => {
    mocks.requireVerifiedMember.mockRejectedValueOnce(codedUnauthenticated('AUTH_UNAUTHENTICATED'));
    expect((await GET()).status).toBe(401);
    mocks.requireVerifiedMember.mockRejectedValueOnce(codedForbidden('AUTH_FORBIDDEN'));
    const forbidden = await GET();
    expect(forbidden.status).toBe(403);
    expect(await forbidden.json()).toEqual({ errorCode: 'AUTH_FORBIDDEN' });
    expect(mocks.countUnread).not.toHaveBeenCalled();
  });

  it('beklenmedik hata 500 döner; günlükte tek satır vardır ve ileti sızmaz', async () => {
    mocks.countUnread.mockRejectedValue(new Error('ayse@example.test gizli mesaj'));
    const write = silent();
    try {
      const response = await GET();
      expect(response.status).toBe(500);
      expect(await response.text()).toBe('');
      expect(write).toHaveBeenCalledTimes(1);
      expect(String(write.mock.calls[0]![0])).not.toContain('ayse');
    } finally {
      write.mockRestore();
    }
  });
});
