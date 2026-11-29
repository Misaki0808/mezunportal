import { beforeEach, expect, it, vi } from 'vitest';
import { codedForbidden } from '@/lib/errors';
import { testMessage } from '@/test/messaging';

const mocks = vi.hoisted(() => ({
  actor: vi.fn(),
  admin: vi.fn(),
  service: {
    startConversation: vi.fn(),
    sendMessage: vi.fn(),
    respondMessageRequest: vi.fn(),
    deleteMessage: vi.fn(),
    markConversationRead: vi.fn(),
    listConversations: vi.fn(),
    getConversation: vi.fn(),
    getMessageTarget: vi.fn(),
    blockUser: vi.fn(),
    unblockUser: vi.fn(),
    getMessageSettings: vi.fn(),
    setMessageRequestsOpen: vi.fn(),
    reportMessage: vi.fn(),
  },
  moderation: { listMessageReports: vi.fn(), resolveMessageReport: vi.fn() },
}));
vi.mock('../permissions', () => ({
  requireVerifiedMember: mocks.actor,
  requireAnyAdmin: mocks.admin,
}));
vi.mock('../db', () => ({ getDb: () => 'db' }));
vi.mock('../services/messaging', () => mocks.service);
vi.mock('../services/message-moderation', () => mocks.moderation);
vi.mock('./deps', () => ({ adminUserDeps: () => ({ db: 'db' }) }));
vi.mock('next/navigation', () => ({ unstable_rethrow: () => {}, redirect: vi.fn() }));
vi.mock('next/headers', () => ({
  headers: vi.fn().mockRejectedValue(new Error('istek kapsamı yok')),
}));
import * as actions from './messaging';

beforeEach(() => {
  vi.resetAllMocks();
  mocks.actor.mockResolvedValue({ userId: 'session-user' });
  mocks.admin.mockResolvedValue({ userId: 'admin-user' });
});
const memberCalls = [
  () => actions.startConversation({ targetUserId: 'peer', body: 'Merhaba' }),
  () => actions.sendMessage({ conversationId: 'c', body: 'Merhaba' }),
  () => actions.respondMessageRequest({ conversationId: 'c', decision: 'ACCEPT' }),
  () => actions.deleteMessage({ messageId: 'm' }),
  () => actions.markConversationRead({ conversationId: 'c', upTo: 1 }),
  () => actions.listConversations(),
  () => actions.getConversation({ conversationId: 'c', after: 1 }),
  () => actions.getMessageTarget({ targetUserId: 'peer' }),
  () => actions.blockUser({ userId: 'peer' }),
  () => actions.unblockUser({ userId: 'peer' }),
  () => actions.getMessageSettings(),
  () => actions.setMessageRequestsOpen({ open: false }),
  () => actions.reportMessage({ messageId: 'm', reason: 'İnceleme talebi' }),
];
it.each([
  'AUTH_NOT_VERIFIED',
  'AUTH_ACCOUNT_SUSPENDED',
  'AUTH_UNAUTHENTICATED',
  'CONSENT_REQUIRED',
] as const)('%s bütün üye eylemlerini servis öncesi reddeder', async (code) => {
  mocks.actor.mockRejectedValue(codedForbidden(code));
  for (const call of memberCalls)
    expect(await call()).toMatchObject({ ok: false, errorCode: code });
  for (const service of Object.values(mocks.service)) expect(service).not.toHaveBeenCalled();
});
it('yönetici olmayan kişi liste ve karar yoluna giremez', async () => {
  mocks.admin.mockRejectedValue(codedForbidden('AUTH_FORBIDDEN'));
  expect(await actions.listMessageReports({})).toMatchObject({
    ok: false,
    errorCode: 'AUTH_FORBIDDEN',
  });
  expect(
    await actions.resolveMessageReport({ reportId: 'r', decision: 'REMOVE', reason: 'İncelendi' }),
  ).toMatchObject({ ok: false, errorCode: 'AUTH_FORBIDDEN' });
  expect(mocks.moderation.listMessageReports).not.toHaveBeenCalled();
  expect(mocks.moderation.resolveMessageReport).not.toHaveBeenCalled();
});
it('kimlik oturumdan; fazladan istemci kimliği reddedilir, geçerli metin NFC ile servise gider', async () => {
  const forged = { targetUserId: 'peer', body: 'Merhaba', userId: 'other' };
  expect(await actions.startConversation(forged)).toMatchObject({
    ok: false,
    errorCode: 'VALIDATION_INVALID',
  });
  expect(mocks.service.startConversation).not.toHaveBeenCalled();
  mocks.service.sendMessage.mockResolvedValue({ message: testMessage({ mine: true }) });
  expect(await actions.sendMessage({ conversationId: 'c', body: ' e\u0301 ' })).toMatchObject({
    ok: true,
  });
  expect(mocks.service.sendMessage).toHaveBeenCalledWith('db', 'session-user', {
    conversationId: 'c',
    body: 'é',
  });
});
