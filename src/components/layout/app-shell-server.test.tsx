import { beforeEach, describe, expect, it, vi } from 'vitest';

import { codedForbidden } from '@/lib/errors';

const mocks = vi.hoisted(() => ({
  admin: vi.fn(),
  actor: vi.fn(),
  consented: vi.fn(),
  count: vi.fn(),
  messages: vi.fn(),
  shellUser: vi.fn(),
  company: vi.fn(),
  pending: vi.fn(),
}));
vi.mock('./admin-access', () => ({ hasAdminAccess: mocks.admin }));
vi.mock('@/server/permissions', () => ({
  requireUserWithoutConsent: mocks.actor,
  requireUser: mocks.consented,
}));
const db = { companyAccount: { findUnique: mocks.company } };
vi.mock('@/server/db', () => ({ getDb: () => db }));
vi.mock('@/server/services/home', () => ({ countPendingRequests: mocks.pending }));
vi.mock('@/server/services/inbox', () => ({ countMyUnread: mocks.count }));
vi.mock('@/server/services/messaging', () => ({ countUnread: mocks.messages }));
vi.mock('@/server/services/shell-user', () => ({ getShellUser: mocks.shellUser }));

import { AppShell } from './app-shell';
import { AppShellClient } from './app-shell-client';

type ShellElement = {
  type: unknown;
  props: { signedIn: boolean; unreadNotifications: number; shellUser: unknown };
};
async function render() {
  return (await AppShell({ children: 'x' })) as unknown as ShellElement;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.admin.mockResolvedValue(false);
  mocks.consented.mockResolvedValue({ userId: 'u1' });
  mocks.shellUser.mockResolvedValue(null);
  mocks.count.mockResolvedValue(0);
  mocks.messages.mockResolvedValue({ unread: 0 });
  mocks.company.mockResolvedValue(null);
  mocks.pending.mockResolvedValue(0);
});

describe('AppShell (sunucu): okunmamış bildirim sayısı', () => {
  it.each(['PENDING', 'VERIFIED'] as const)(
    '%s firma hesabına üye kabuğunu ve mesaj sayacını açmaz',
    async (status) => {
      mocks.actor.mockResolvedValue({ userId: 'u1', facts: { memberships: [] } });
      mocks.company.mockResolvedValue({ id: 'company-account', status });
      expect(await AppShell({ children: 'x' })).toBe('x');
      expect(mocks.count).not.toHaveBeenCalled();
      expect(mocks.consented).not.toHaveBeenCalled();
      expect(mocks.messages).not.toHaveBeenCalled();
    },
  );
  it('oturumdaki Next kontrol sinyalini yutmaz', async () => {
    const signal = Object.assign(new Error('dynamic'), { digest: 'DYNAMIC_SERVER_USAGE' });
    mocks.actor.mockRejectedValue(signal);
    await expect(render()).rejects.toBe(signal);
  });
  it('rıza sorgusundaki Next kontrol sinyalini yutmaz', async () => {
    const signal = Object.assign(new Error('dynamic'), { digest: 'DYNAMIC_SERVER_USAGE' });
    mocks.actor.mockResolvedValue({ userId: 'u1', facts: { memberships: [] } });
    mocks.consented.mockRejectedValue(signal);
    await expect(render()).rejects.toBe(signal);
  });

  it('giriş yapmış kullanıcının kendi sayısı istemci kabuğuna verilir; sayı oturumdaki kimlikle sorulur', async () => {
    mocks.actor.mockResolvedValue({ userId: 'u1', facts: { memberships: [] } });
    mocks.count.mockResolvedValue(4);
    const shell = await render();
    expect(shell.type).toBe(AppShellClient);
    expect(shell.props).toMatchObject({
      signedIn: true,
      consentPending: false,
      canRefreshNotifications: true,
      unreadNotifications: 4,
    });
    expect(mocks.count).toHaveBeenCalledWith({ db }, 'u1');
  });

  it('girişsizde sayım yapılmaz, sayı 0', async () => {
    mocks.actor.mockRejectedValue(new Error('oturum yok'));
    const shell = await render();
    expect(shell.props).toMatchObject({
      signedIn: false,
      consentPending: false,
      canRefreshNotifications: false,
      unreadNotifications: 0,
    });
    expect(mocks.count).not.toHaveBeenCalled();
  });

  it('sayım başarısız olursa sayfa yine açılır (rozet süs bilgidir), sayı 0', async () => {
    mocks.actor.mockResolvedValue({ userId: 'u1', facts: { memberships: [] } });
    mocks.count.mockRejectedValue(new Error('veritabanı'));
    const shell = await render();
    expect(shell.props).toMatchObject({
      signedIn: true,
      canRefreshNotifications: true,
      unreadNotifications: 0,
    });
  });
});

describe('AppShell (sunucu): yan menü alt kartı', () => {
  const user = {
    name: 'Deniz Aksoy',
    membership: { departmentCode: 'YBS', standing: 'GRADE', grade: 3 },
  };

  it('oturumdaki kullanıcının KENDİ kartı, oturumdaki kimlikle sorulup kabuğa verilir', async () => {
    mocks.actor.mockResolvedValue({ userId: 'u1', facts: { memberships: [] } });
    mocks.count.mockResolvedValue(0);
    mocks.shellUser.mockResolvedValue(user);
    const shell = await render();
    expect(shell.props.shellUser).toEqual(user);
    expect(mocks.shellUser).toHaveBeenCalledWith({ db }, 'u1');
  });

  it('kart süstür: okunamazsa sayfa yine açılır, kart yok', async () => {
    mocks.actor.mockResolvedValue({ userId: 'u1', facts: { memberships: [] } });
    mocks.count.mockResolvedValue(2);
    mocks.shellUser.mockRejectedValue(new Error('veritabanı'));
    const shell = await render();
    expect(shell.props).toMatchObject({ signedIn: true, unreadNotifications: 2, shellUser: null });
  });

  it('girişsizde ve rızası eksikte kart sorgusu yapılmaz', async () => {
    mocks.actor.mockRejectedValue(new Error('oturum yok'));
    expect((await render()).props.shellUser).toBeNull();
    mocks.actor.mockResolvedValue({ userId: 'u1', facts: { memberships: [] } });
    mocks.consented.mockRejectedValue(codedForbidden('CONSENT_REQUIRED'));
    expect((await render()).props.shellUser).toBeNull();
    expect(mocks.shellUser).not.toHaveBeenCalled();
  });
});

it('rızası eksik kullanıcı giriş yapmış görünür ama rozet iş verisi okunmaz', async () => {
  mocks.actor.mockResolvedValue({ userId: 'u1', facts: { memberships: [] } });
  mocks.consented.mockRejectedValue(codedForbidden('CONSENT_REQUIRED'));
  const shell = await render();
  expect(shell.props).toMatchObject({
    signedIn: true,
    // Oturum var, onay yok: gezinme kapalı (kart 316); girişsiz ziyaretçiye bu bayrak verilmez.
    consentPending: true,
    canRefreshNotifications: false,
    unreadNotifications: 0,
  });
  expect(mocks.count).not.toHaveBeenCalled();
});

it.each([
  ['veritabanı hatası', () => new Error('veritabanı')],
  ['başka bir yasak kodu', () => codedForbidden('AUTH_FORBIDDEN')],
])(
  'rıza dışındaki bir hata (%s) gezinmeyi gizlemez: yalnız CONSENT_REQUIRED gizler',
  async (_ad, makeError) => {
    mocks.actor.mockResolvedValue({ userId: 'u1', facts: { memberships: [] } });
    mocks.consented.mockRejectedValue(makeError());
    const shell = await render();
    expect(shell.props).toMatchObject({
      signedIn: true,
      consentPending: false,
      canRefreshNotifications: false,
      unreadNotifications: 0,
    });
    expect(mocks.count).not.toHaveBeenCalled();
  },
);

describe('AppShell (sunucu): "Ders rehberi" bayrağı (kart 457)', () => {
  const member = (role: string, extra: Record<string, unknown> = {}) => ({
    role,
    verificationStatus: 'VERIFIED',
    endedAt: null,
    ...extra,
  });
  const flagFor = async (memberships: unknown[] | null) => {
    mocks.actor.mockResolvedValue(memberships ? { userId: 'u1', facts: { memberships } } : null);
    mocks.count.mockResolvedValue(0);
    const shell = await render();
    return (shell.props as unknown as { showCourseGuide: boolean }).showCourseGuide;
  };

  it('yalnız doğrulanmış, süren öğrenci üyeliği bayrağı açar; diğer her durumda kapalıdır', async () => {
    expect(await flagFor([member('STUDENT')])).toBe(true);
    expect(await flagFor([member('ALUMNI')])).toBe(false);
    expect(await flagFor([member('ACADEMIC')])).toBe(false);
    expect(await flagFor([member('STUDENT', { verificationStatus: 'PENDING' })])).toBe(false);
    expect(await flagFor([member('STUDENT', { endedAt: new Date() })])).toBe(false);
    expect(await flagFor([])).toBe(false);
    expect(await flagFor(null)).toBe(false);
  });
});

describe('AppShell: mesaj rozeti', () => {
  it('yalnız oturumdaki kimliğin okunmamış mesaj sayısı istemciye gider', async () => {
    mocks.actor.mockResolvedValue({ userId: 'u1', facts: { memberships: [] } });
    mocks.messages.mockResolvedValue({ unread: 7 });
    expect((await render()).props).toMatchObject({ unreadMessages: 7 });
    expect(mocks.messages).toHaveBeenCalledWith(db, 'u1');
  });
  it('sayım çökünce0; oturumsuz ve rızasız sayım yok', async () => {
    mocks.actor.mockResolvedValue({ userId: 'u1', facts: { memberships: [] } });
    mocks.messages.mockRejectedValue(new Error('ağ'));
    expect((await render()).props).toMatchObject({ unreadMessages: 0 });
    mocks.messages.mockClear();
    mocks.consented.mockRejectedValue(codedForbidden('CONSENT_REQUIRED'));
    expect((await render()).props).toMatchObject({ unreadMessages: 0 });
    expect(mocks.messages).not.toHaveBeenCalled();
    mocks.actor.mockResolvedValue(null);
    await render();
    expect(mocks.messages).not.toHaveBeenCalled();
  });
});

describe('AppShell (sunucu): gezinme kitlesi ve bekleyen talep (kart 618)', () => {
  const member = (role: string, extra: Record<string, unknown> = {}) => ({
    role,
    verificationStatus: 'VERIFIED',
    endedAt: null,
    ...extra,
  });
  const propsFor = async (memberships: unknown[], admin = false) => {
    mocks.admin.mockResolvedValue(admin);
    mocks.actor.mockResolvedValue({ userId: 'u1', facts: { memberships } });
    return (await render()).props as unknown as { audience: string; pendingRequests: number };
  };

  it.each([
    ['öğrenci', [member('STUDENT')], false, 'student'],
    ['mezun', [member('ALUMNI')], false, 'mentor'],
    ['akademisyen', [member('ACADEMIC')], false, 'mentor'],
    ['mezun ve öğrenci', [member('ALUMNI'), member('STUDENT')], false, 'student'],
    [
      'onay bekleyen üyelik',
      [member('STUDENT', { verificationStatus: 'PENDING' })],
      false,
      'default',
    ],
    ['biten üyelik', [member('ALUMNI', { endedAt: new Date() })], false, 'default'],
    ['yönetici', [member('ACADEMIC')], true, 'default'],
  ] as const)('%s → %s', async (_ad, memberships, admin, audience) => {
    expect((await propsFor([...memberships], admin)).audience).toBe(audience);
  });

  it('bekleyen talep oturumdaki kimlikle sayılır; sayım çökerse sayfa açılır', async () => {
    mocks.pending.mockResolvedValue(3);
    expect((await propsFor([member('ALUMNI')])).pendingRequests).toBe(3);
    expect(mocks.pending).toHaveBeenCalledWith(db, 'u1');
    mocks.pending.mockRejectedValue(new Error('veritabanı'));
    expect((await propsFor([member('ALUMNI')])).pendingRequests).toBe(0);
  });
});
