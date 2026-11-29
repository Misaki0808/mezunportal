import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isCodedError } from '@/lib/errors';

const state = vi.hoisted(() => ({
  actor: { userId: 'company-user', facts: { memberships: [] as { endedAt: Date | null }[] } },
  user: { email: 'yetkili@ornek-sirket.com', emailVerified: true },
  account: {
    id: 'company-account',
    status: 'VERIFIED',
    companyId: 'company',
    departmentId: 'department',
  },
}));
vi.mock('../db', () => ({
  getDb: () => ({
    user: { findUnique: async () => state.user },
    companyAccount: { findUnique: async () => state.account },
  }),
}));
vi.mock('../services/privacy', () => ({ requireConsent: vi.fn(async () => undefined) }));
vi.mock('./index', () => ({ requireUserWithoutConsent: async () => state.actor }));
import { COMPANY_CAPABILITIES, requireVerifiedCompany } from './company';

const code = async (p: Promise<unknown>) => {
  const result = await p.catch((error: unknown) => error);
  return isCodedError(result) ? result.code : null;
};

describe('firma izin listesi', () => {
  beforeEach(() => {
    state.user = { email: 'yetkili@ornek-sirket.com', emailVerified: true };
    state.account = {
      id: 'company-account',
      status: 'VERIFIED',
      companyId: 'company',
      departmentId: 'department',
    };
    state.actor.facts.memberships = [];
  });
  it.each(COMPANY_CAPABILITIES)('onaylı firma %s yetkisini kullanabilir', async (capability) => {
    await expect(requireVerifiedCompany(capability)).resolves.toMatchObject({
      userId: 'company-user',
    });
  });
  it.each(['PENDING', 'REJECTED'])('%s durumunda veri kapalıdır', async (status) => {
    state.account.status = status;
    expect(await code(requireVerifiedCompany('HOME'))).toBe('AUTH_FORBIDDEN');
  });
  it('doğrulanmamış, kişisel adresli veya aynı anda üye olan hesap reddedilir', async () => {
    state.user.emailVerified = false;
    expect(await code(requireVerifiedCompany('HOME'))).toBe('AUTH_FORBIDDEN');
    state.user = { email: 'test@gmail.com', emailVerified: true };
    expect(await code(requireVerifiedCompany('HOME'))).toBe('AUTH_FORBIDDEN');
    state.user.email = 'test@sirket.example';
    state.actor.facts.memberships = [{ endedAt: null }];
    expect(await code(requireVerifiedCompany('HOME'))).toBe('AUTH_FORBIDDEN');
  });
  it('listede bulunmayan yetenek sunucuda reddedilir', async () => {
    expect(await code(requireVerifiedCompany('MENTOR_WRITE' as never))).toBe('AUTH_FORBIDDEN');
  });
});
