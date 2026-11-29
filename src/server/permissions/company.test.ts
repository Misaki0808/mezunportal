import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isCodedError } from '@/lib/errors';

const state = vi.hoisted(() => ({
  actor: {
    userId: 'company-user',
    facts: {
      accountStatus: 'ACTIVE' as 'ACTIVE' | 'SUSPENDED' | 'DELETED',
      memberships: [] as { endedAt: Date | null }[],
    },
  },
  user: { email: 'yetkili@ornek-sirket.com', emailVerified: true },
  account: {
    id: 'company-account',
    status: 'VERIFIED',
    companyId: 'company',
    departmentId: 'department',
  },
  lockedStatus: 'ACTIVE' as 'ACTIVE' | 'SUSPENDED',
  lock: vi.fn(async () => []),
}));
vi.mock('../db', () => {
  const tx = {
    user: { findUnique: async () => state.user },
    companyAccount: { findUnique: async () => state.account },
    $queryRaw: state.lock,
  };
  return {
    getDb: () => ({
      ...tx,
      $transaction: async (run: (value: typeof tx) => Promise<unknown>) => run(tx),
    }),
  };
});
vi.mock('./actor', () => ({
  loadActor: async () => ({
    ...state.actor,
    facts: { ...state.actor.facts, accountStatus: state.lockedStatus },
  }),
}));
vi.mock('../services/privacy', () => ({ requireConsent: vi.fn(async () => undefined) }));
vi.mock('./index', () => ({ requireUserWithoutConsent: async () => state.actor }));
import { COMPANY_CAPABILITIES, requireVerifiedCompany, withLockedCompany } from './company';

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
    state.actor.facts.accountStatus = 'ACTIVE';
    state.lockedStatus = 'ACTIVE';
    state.lock.mockClear();
  });
  it.each(COMPANY_CAPABILITIES)('onaylı firma %s yetkisini kullanabilir', async (capability) => {
    await expect(requireVerifiedCompany(capability)).resolves.toMatchObject({
      userId: 'company-user',
    });
  });
  it.each(
    COMPANY_CAPABILITIES.flatMap((capability) =>
      ['PENDING', 'REJECTED'].map((status) => ({ capability, status })),
    ),
  )('$status durumunda $capability kapalıdır', async ({ capability, status }) => {
    state.account.status = status;
    expect(await code(requireVerifiedCompany(capability))).toBe('AUTH_FORBIDDEN');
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
  it.each(COMPANY_CAPABILITIES)('askıdaki firma %s yetkisini kullanamaz', async (capability) => {
    state.actor.facts.accountStatus = 'SUSPENDED';
    expect(await code(requireVerifiedCompany(capability))).toBe('AUTH_FORBIDDEN');
  });
  it('işlemde güncel askı yeniden denetlenir ve veri sorgusu çağrılmaz', async () => {
    const read = vi.fn(async () => 'data');
    await expect(withLockedCompany('MENTORS', read)).resolves.toBe('data');
    expect(state.lock).toHaveBeenCalled();
    read.mockClear();
    state.lockedStatus = 'SUSPENDED';
    expect(await code(withLockedCompany('MENTORS', read))).toBe('AUTH_FORBIDDEN');
    expect(read).not.toHaveBeenCalled();
  });
});
