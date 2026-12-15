import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireVerifiedMember: vi.fn(),
  searchMessageRecipients: vi.fn(),
  db: vi.fn(() => ({ synthetic: 'db' })),
}));
vi.mock('@/server/permissions', () => ({ requireVerifiedMember: mocks.requireVerifiedMember }));
vi.mock('@/server/services/message-recipients', () => ({
  searchMessageRecipients: mocks.searchMessageRecipients,
}));
vi.mock('@/server/db', () => ({ getDb: mocks.db }));
vi.mock('next/navigation', () => ({ unstable_rethrow: vi.fn() }));

import { codedRateLimited } from '@/lib/errors';
import { POST } from './route';

const actor = { userId: 'self' };
const request = (body: string) =>
  new Request('http://localhost/api/mesajlar/kisiler', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireVerifiedMember.mockResolvedValue(actor);
  mocks.searchMessageRecipients.mockResolvedValue([]);
});
afterEach(() => vi.restoreAllMocks());

it('adı gövdeden okur ve oturumdaki üyeyi arama servisine verir', async () => {
  const response = await POST(request(JSON.stringify({ query: '  Işıl  ' })));
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('private, no-store');
  expect(mocks.searchMessageRecipients).toHaveBeenCalledWith({ synthetic: 'db' }, actor, 'Işıl');
});

it('bozuk JSON doğrulama hatasıdır; beklenmeyen gövde hatası güvenli kayda girer', async () => {
  const log = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  const malformed = await POST(request('{'));
  expect(malformed.status).toBe(422);
  expect(await malformed.json()).toEqual({ errorCode: 'VALIDATION_INVALID' });
  expect(log).not.toHaveBeenCalled();
  const unavailable = request('{}');
  vi.spyOn(unavailable, 'json').mockRejectedValue(new Error('özel arama metni'));
  expect((await POST(unavailable)).status).toBe(500);
  expect(log).toHaveBeenCalledWith(expect.stringContaining('"source":"mesajlarKisiler"'));
  expect(log.mock.calls[0]?.[0]).not.toContain('özel arama metni');
  expect(mocks.searchMessageRecipients).not.toHaveBeenCalled();
});

it('arama sınırı genel 429 koduyla döner', async () => {
  mocks.searchMessageRecipients.mockRejectedValue(codedRateLimited('RATE_LIMITED'));
  const response = await POST(request(JSON.stringify({ query: 'Işıl' })));
  expect(response.status).toBe(429);
  expect(await response.json()).toEqual({ errorCode: 'RATE_LIMITED' });
});
