import { afterAll, expect, it } from 'vitest';
import { createTestPrisma } from '@/test/db';
import {
  addGrant,
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
} from '@/test/fixtures';
import {
  startConversation,
  respondMessageRequest,
  sendMessage,
  reportMessage,
  deleteMessage,
} from './messaging';
import { getPostingMessageTarget } from './job-posting-messaging';
import { saveJobPostingDraft, submitJobPosting } from './job-postings';
import { reviewJobPosting } from './job-posting-moderation';
import { requestJobPostingContact } from './job-posting-contact';
import { respondToContactRequest, revokeContactRequest } from './contactRequest';
import { resolveMessageReport } from './message-moderation';
import { blockUser } from './messaging';
import { deleteAccount, ERASED_PERSONAL_TEXT } from './accountDeletion';

const db = createTestPrisma();
afterAll(() => db.$disconnect());

it('tamamlanmış engel ikili kilit altında okunur ve başlatmayı reddeder', async () => {
  const w = await world();
  await blockUser(db, w.b, { userId: w.a });
  let checked = false;
  const pair = [w.a, w.b].sort().join(':');
  const intercepted = db.$extends({
    query: {
      messageBlock: {
        async findFirst({ args, query }) {
          const [probe] = await db.$queryRaw<{ locked: boolean }[]>`
      SELECT pg_try_advisory_xact_lock(hashtextextended(${`conversation:${pair}`}, 0)) AS "locked"`;
          // İkinci gerçek bağlantı aynı kilidi alamamalı: karar yazımın ikili kilidi altında.
          expect(probe?.locked).toBe(false);
          checked = true;
          return query(args);
        },
      },
    },
  }) as unknown as typeof db;
  await expect(
    startConversation(intercepted, w.a, { targetUserId: w.b, body: 'Engelden sonra' }),
  ).rejects.toMatchObject({ code: 'MESSAGE_RECIPIENT_UNAVAILABLE' });
  expect(checked).toBe(true);
  expect(await db.conversation.count({ where: { members: { some: { userId: w.a } } } })).toBe(0);
});

it('kaldırma ile hesap silme aynı mesajda kilitlenmeden tamamlanır', async () => {
  const w = await world();
  await addGrant(db, { userId: w.admin, scope: 'SYSTEM' });
  const { conversationId } = await startConversation(db, w.a, {
    targetUserId: w.b,
    body: 'Silinecek içerik',
  });
  const message = await db.message.findFirstOrThrow({ where: { conversationId } });
  await reportMessage(db, w.b, { messageId: message.id, reason: 'İnceleme talebi' });
  const report = await db.messageReport.findFirstOrThrow({ where: { messageId: message.id } });
  const user = await db.user.findUniqueOrThrow({ where: { id: w.a } });
  const erased = Promise.withResolvers<void>(),
    release = Promise.withResolvers<void>(),
    read = Promise.withResolvers<void>();
  const deletingDb = db.$extends({
    query: {
      message: {
        async updateMany({ args, query }) {
          const result = await query(args);
          erased.resolve();
          await release.promise;
          return result;
        },
      },
    },
  }) as unknown as typeof db;
  const moderationDb = db.$extends({
    query: {
      messageReport: {
        async findUnique({ args, query }) {
          const result = await query(args);
          read.resolve();
          return result;
        },
      },
    },
  }) as unknown as typeof db;
  const deleting = deleteAccount(
    deletingDb,
    w.a,
    { publishedContent: 'DELETE', confirmEmail: user.email },
    { removeStoredFiles: null },
  );
  let resolving: Promise<unknown> | undefined;
  try {
    await erased.promise;
    resolving = resolveMessageReport({ db: moderationDb }, w.admin, {
      reportId: report.id,
      decision: 'REMOVE',
      reason: 'İçerik kaldırıldı',
    });
    await read.promise;
  } finally {
    release.resolve();
    const results = await Promise.allSettled([deleting, ...(resolving ? [resolving] : [])]);
    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'fulfilled']);
  }
  expect(await db.message.findUniqueOrThrow({ where: { id: message.id } })).toMatchObject({
    body: null,
  });
  expect(await db.messageReport.findUniqueOrThrow({ where: { id: report.id } })).toMatchObject({
    snapshot: ERASED_PERSONAL_TEXT,
    status: 'RESOLVED',
  });
});
async function world() {
  const inst = await createInstitution(db);
  const make = async (role: 'STUDENT' | 'ACADEMIC') => {
    const id = await createUser(db);
    await addMembership(db, {
      userId: id,
      departmentId: inst.deptA1,
      role,
      ...(role === 'STUDENT' ? { entryYear: 2024 } : {}),
    });
    await grantRequiredConsents(db, id);
    return id;
  };
  const a = await make('STUDENT'),
    b = await make('ACADEMIC'),
    admin = await make('ACADEMIC');
  await addGrant(db, { userId: admin, scope: 'DEPARTMENT', departmentId: inst.deptA1 });
  return { inst, a, b, admin };
}
it('D7 onayı kontrol sonrasında geri alınırsa kimlik dönmez', async () => {
  const w = await world();
  const now = new Date('2030-06-20T09:00:00Z');
  const deps = { db, now: () => now };
  const draft = await saveJobPostingDraft(deps, w.b, {
    departmentId: w.inst.deptA1,
    content: {
      kind: 'INTERNSHIP',
      title: 'Gizli staj ilanı',
      organizationName: 'Örnek Kurum',
      location: 'İstanbul',
      isRemote: false,
      description: 'Bu sentetik ilan doğrulama için yeterince uzundur.',
      applyMethod: 'CONTACT_REQUEST',
      applyUrl: null,
      deadlineOn: '2030-07-15',
      targetDepartmentIds: [w.inst.deptA1],
    },
  });
  await submitJobPosting(deps, w.b, { postingId: draft.id });
  await reviewJobPosting(deps, w.admin, { postingId: draft.id, decision: 'PUBLISH' });
  const { requestId } = await requestJobPostingContact(deps, w.a, {
    jobPostingId: draft.id,
    fields: ['EMAIL'],
  });
  await respondToContactRequest(db, w.b, { requestId, decision: 'APPROVE' });
  const intercepted = db.$extends({
    query: {
      contactRequest: {
        async findFirst({ args, query }) {
          const value = await query(args);
          if (value) await revokeContactRequest(db, w.b, { requestId });
          return value;
        },
      },
    },
  }) as unknown as typeof db;
  const result = await getPostingMessageTarget(intercepted, w.a, draft.id, now);
  expect((await db.contactRequest.findUniqueOrThrow({ where: { id: requestId } })).status).toBe(
    'REVOKED',
  );
  expect(result).toBeNull();
});
it('mesaj okunduktan sonra silinmişse şikâyette eski metin kopyalanmaz', async () => {
  const w = await world();
  const { conversationId } = await startConversation(db, w.a, {
    targetUserId: w.b,
    body: 'İlk ileti',
  });
  await respondMessageRequest(db, w.b, { conversationId, decision: 'ACCEPT' });
  const { message } = await sendMessage(db, w.a, {
    conversationId,
    body: 'SİLİNMİŞ-SENTETİK-METİN',
  });
  let reads = 0;
  const intercepted = db.$extends({
    query: {
      message: {
        async findFirst({ args, query }) {
          const value = await query(args);
          reads++;
          if (reads === 2) await deleteMessage(db, w.a, { messageId: message.id });
          return value;
        },
      },
    },
  }) as unknown as typeof db;
  await expect(
    reportMessage(intercepted, w.b, { messageId: message.id, reason: 'Uygunsuz içerik' }),
  ).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
  expect(
    await db.messageReport.count({
      where: { messageId: message.id, snapshot: 'SİLİNMİŞ-SENTETİK-METİN' },
    }),
  ).toBe(0);
});

it('yönetici kaldırırken aynı açık şikâyet yeniden yazılmaz ve kilit döngüsüne girmez', async () => {
  const w = await world();
  const { conversationId } = await startConversation(db, w.a, {
    targetUserId: w.b,
    body: 'İlk ileti',
  });
  await respondMessageRequest(db, w.b, { conversationId, decision: 'ACCEPT' });
  const { message } = await sendMessage(db, w.a, { conversationId, body: 'Sentetik şikâyet' });
  const input = { messageId: message.id, reason: 'Uygunsuz içerik' };
  await reportMessage(db, w.b, input);
  const report = await db.messageReport.findFirstOrThrow({
    where: { messageId: message.id, reporterId: w.b },
  });
  const release = Promise.withResolvers<void>();
  let removing = false;
  const intercepted = db.$extends({
    query: {
      message: {
        async updateMany({ args, query }) {
          removing = true;
          await release.promise;
          return query(args);
        },
      },
    },
  }) as unknown as typeof db;
  const resolving = resolveMessageReport({ db: intercepted }, w.admin, {
    reportId: report.id,
    decision: 'REMOVE',
    reason: 'Uygunsuz içerik kaldırıldı',
  }).then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
  let duplicate: Promise<unknown> | undefined;
  try {
    await expect.poll(() => removing).toBe(true);
    let finished = false;
    duplicate = reportMessage(db, w.b, input)
      .then(
        (value) => ({ value }),
        (error: unknown) => ({ error }),
      )
      .finally(() => {
        finished = true;
      });
    // Karar işlemi Message güncellemesinden önce beklerken tekrar talebi bitmeli.
    await expect.poll(() => finished, { timeout: 3_000 }).toBe(true);
    expect(await duplicate).toMatchObject({ error: { code: 'REPORT_ALREADY_OPEN' } });
  } finally {
    release.resolve();
    await Promise.allSettled([resolving, ...(duplicate ? [duplicate] : [])]);
  }
  expect(await resolving).toMatchObject({ value: { status: 'RESOLVED' } });
});
