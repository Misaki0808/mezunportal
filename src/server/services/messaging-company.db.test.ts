import type { ReactElement } from 'react';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import { ErrorState } from '@/components/ui';
import { AppShell } from '@/components/layout/app-shell';
import MessagesPage from '@/app/(mesaj)/mesajlar/page';
import { GET as unread } from '@/app/api/mesajlar/okunmamis/route';
import * as actions from '@/server/actions/messaging';
import { createTestPrisma } from '@/test/db';
import {
  addGrant,
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
} from '@/test/fixtures';

const session = vi.hoisted(() => ({ userId: '' }));
vi.mock('../db', () => ({ getDb: () => db }));
vi.mock('../permissions/session', () => ({ getSessionUserId: async () => session.userId }));

import { applyForCompany, decideCompanyApplication } from './company-account';

const db = createTestPrisma();
const statuses = ['PENDING', 'VERIFIED'] as const;
const companies = new Map<(typeof statuses)[number], string>();
let member = '';
let peer = '';
afterAll(() => db.$disconnect());

beforeAll(async () => {
  const institution = await createInstitution(db);
  member = await createUser(db);
  peer = await createUser(db);
  for (const userId of [member, peer]) {
    await addMembership(db, { userId, departmentId: institution.deptA1, role: 'ACADEMIC' });
    await grantRequiredConsents(db, userId);
  }
  await addGrant(db, { userId: member, scope: 'DEPARTMENT', departmentId: institution.deptA1 });
  for (const status of statuses) {
    const userId = await createUser(db, { email: `${crypto.randomUUID()}@firma.example` });
    await grantRequiredConsents(db, userId);
    const application = await applyForCompany(db, userId, {
      departmentId: institution.deptA1,
      companyName: `Örnek Mesaj Sınırı ${crypto.randomUUID()}`,
      contactTitle: 'İnsan kaynakları',
    });
    if (status === 'VERIFIED')
      await decideCompanyApplication(db, member, {
        id: application.id,
        decision: 'APPROVE',
        reason: 'Kurumsal başvuru doğrulandı',
      });
    companies.set(status, userId);
  }
});

const memberActions = [
  ['startConversation', () => actions.startConversation({ targetUserId: peer, body: 'Merhaba' })],
  ['sendMessage', () => actions.sendMessage({ conversationId: 'c', body: 'Merhaba' })],
  [
    'respondMessageRequest',
    () => actions.respondMessageRequest({ conversationId: 'c', decision: 'ACCEPT' }),
  ],
  ['deleteMessage', () => actions.deleteMessage({ messageId: 'm' })],
  ['markConversationRead', () => actions.markConversationRead({ conversationId: 'c', upTo: 1 })],
  ['listConversations', () => actions.listConversations()],
  ['getConversation', () => actions.getConversation({ conversationId: 'c', after: 1 })],
  ['getMessageTarget', () => actions.getMessageTarget({ targetUserId: peer })],
  ['blockUser', () => actions.blockUser({ userId: peer })],
  ['unblockUser', () => actions.unblockUser({ userId: peer })],
  ['getMessageSettings', () => actions.getMessageSettings()],
  ['setMessageRequestsOpen', () => actions.setMessageRequestsOpen({ open: false })],
  ['reportMessage', () => actions.reportMessage({ messageId: 'm', reason: 'İnceleme talebi' })],
] as const;

const adminActions = [
  ['listMessageReports', () => actions.listMessageReports({})],
  [
    'resolveMessageReport',
    () => actions.resolveMessageReport({ reportId: 'r', decision: 'REMOVE', reason: 'İncelendi' }),
  ],
] as const;

it.each(statuses.flatMap((status) => adminActions.map(([name, call]) => ({ status, name, call }))))(
  '$status firma $name yönetici eylemini kullanamaz',
  async ({ status, call }) => {
    session.userId = companies.get(status)!;
    expect(await call()).toMatchObject({ ok: false, errorCode: 'AUTH_FORBIDDEN' });
  },
);

it.each(
  statuses.flatMap((status) => memberActions.map(([name, call]) => ({ status, name, call }))),
)('$status firma $name eylemini kullanamaz (gerçek üye koruması)', async ({ status, call }) => {
  session.userId = companies.get(status)!;
  expect(await call()).toMatchObject({ ok: false, errorCode: 'AUTH_NOT_VERIFIED' });
});

it.each(statuses)(
  '%s firma mesaj sayfasını, üye kabuğunu ve okunmamış sayacını alamaz',
  async (status) => {
    session.userId = companies.get(status)!;
    const page = (await MessagesPage()) as ReactElement<{ errorCode: string }>;
    expect(page.type).toBe(ErrorState);
    expect(page.props.errorCode).toBe('AUTH_NOT_VERIFIED');
    expect(await AppShell({ children: 'yalnız firma içeriği' })).toBe('yalnız firma içeriği');
    const response = await unread();
    expect(response.status).toBe(403);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(await response.json()).toEqual({ errorCode: 'AUTH_NOT_VERIFIED' });
  },
);

it.each(statuses)(
  'üye %s firmayı mesaj hedefi yapamaz; firma kimliği döndürülmez ve istek oluşmaz',
  async (status) => {
    session.userId = member;
    const targetUserId = companies.get(status)!;
    expect(await actions.getMessageTarget({ targetUserId })).toEqual({
      ok: true,
      data: { mode: 'UNAVAILABLE', target: null, conversationId: null },
    });
    expect(await actions.startConversation({ targetUserId, body: 'Merhaba' })).toMatchObject({
      ok: false,
      errorCode: 'MESSAGE_RECIPIENT_UNAVAILABLE',
    });
    expect(await db.conversationMember.count({ where: { userId: targetUserId } })).toBe(0);
  },
);

it('aynı gerçek kapılar doğrulanmış üyeye liste, sayaç ve üye hedefini açar', async () => {
  session.userId = member;
  expect(await actions.listConversations()).toEqual({
    ok: true,
    data: { requests: [], chats: [], unreadTotal: 0, requestsOpen: true },
  });
  const response = await unread();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ unread: 0 });
  expect(await actions.getMessageTarget({ targetUserId: peer })).toMatchObject({
    ok: true,
    data: { mode: 'REQUEST', target: { userId: peer } },
  });
});
