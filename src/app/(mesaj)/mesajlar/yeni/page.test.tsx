import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  target: vi.fn(),
  redirect: vi.fn(() => {
    throw new Error('redirect');
  }),
}));
vi.mock('next/navigation', () => ({ redirect: mocks.redirect, unstable_rethrow: vi.fn() }));
vi.mock('next-intl/server', () => ({ getTranslations: async () => (key: string) => key }));
vi.mock('@/server/actions/messaging', () => ({
  getMessageTarget: mocks.target,
  startConversation: vi.fn(),
}));

import NewMessagePage from './page';

describe('Var olan sohbete geçiş', () => {
  it('profil veya randevudan açılan yazma adresi ara form çizmeden sohbeti açar', async () => {
    mocks.target.mockResolvedValue({
      ok: true,
      data: {
        mode: 'EXISTING',
        conversationId: 'sohbet-1',
        target: { userId: 'uye', name: 'Kişi' },
      },
    });
    await expect(
      NewMessagePage({ searchParams: Promise.resolve({ kime: 'uye' }) }),
    ).rejects.toThrow('redirect');
    expect(mocks.target).toHaveBeenCalledWith({ targetUserId: 'uye' });
    expect(mocks.redirect).toHaveBeenCalledWith('/mesajlar/sohbet-1');
  });
});
