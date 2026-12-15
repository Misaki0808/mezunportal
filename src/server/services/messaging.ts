import 'server-only';

import { createHash } from 'node:crypto';

import {
  MESSAGE_PAGE_SIZE,
  MESSAGE_UNREAD_CAP,
  messageRequestBodySchema,
  blockUserSchema,
  conversationListSchema,
  conversationQuerySchema,
  conversationThreadSchema,
  deleteMessageSchema,
  markConversationReadSchema,
  messageSettingsSchema,
  messageTargetSchema,
  messageTargetViewSchema,
  messageUnreadSchema,
  reportMessageSchema,
  respondMessageRequestOutputSchema,
  respondMessageRequestSchema,
  sendMessageOutputSchema,
  sendMessageSchema,
  setMessageRequestsOpenSchema,
  startConversationOutputSchema,
  startConversationSchema,
  type BlockUserInput,
  type ConversationList,
  type ConversationQuery,
  type ConversationSummary,
  type ConversationThread,
  type DeleteMessageInput,
  type MarkConversationReadInput,
  type MessageCounterpart,
  type MessageItem,
  type MessageSettings,
  type MessageTargetInput,
  type MessageTargetView,
  type MessageUnread,
  type ReportMessageInput,
  type RespondMessageRequestInput,
  type RespondMessageRequestOutput,
  type SendMessageInput,
  type SendMessageOutput,
  type SetMessageRequestsOpenInput,
  type StartConversationInput,
  type StartConversationOutput,
} from '@/contracts/messaging';
import { Prisma, type PrismaClient } from '@/generated/prisma/client';
import {
  codedConflict,
  codedForbidden,
  codedNotFound,
  codedRateLimited,
  codedValidation,
  isCodedError,
  type ErrorCode,
} from '@/lib/errors';
import { messagePreview } from '@/lib/message-text';

import { accountStatusOf } from '../rules/authorization';
import { createPermissions } from '../permissions/guards';
import { requireConsent } from './privacy';
import {
  decideSend,
  decideStart,
  pairKeyOf,
  viewOf,
  type ConversationFacts,
} from '../rules/messaging';
import { stageInboxNotification } from './notification-intent';
import { photoSources } from './photo-presentation';
import { markMessagesDeleted } from './message-deletion';
import { RATE_LIMITS, consumeRateLimit, type RateLimitRule } from './rateLimit';

/**
 * Uygulama içi mesajlaşma servisi (kart 582; docs/architecture.md "Mesajlaşma"). Yetki eylem katmanında: yazmak doğrulanmış üyelik
 * ister, kimlik oturumdan gelir. Başkasının sohbetine/mesajına dokunma girişimi `RESOURCE_NOT_FOUND` olur (varlığı sızmaz).
 *
 * Eşzamanlılık: gönderen `User` satırı kilitlenir (hesap silme aynı satırı kilitler; silinen hesap yeni mesaj yazamaz), ardından aynı iki
 * kişinin işlemleri ikili için tavsiye kilidiyle sıralanır. Mesaj sırası (`position`) kilit altında artırıldığı için boşluksuzdur.
 * Mesaj içeriği hiçbir yerde loglanmaz.
 */

const TX = { timeout: 20_000, maxWait: 10_000 } as const;
type Tx = Prisma.TransactionClient;
type Db = PrismaClient;

const unavailable = () => codedForbidden('MESSAGE_RECIPIENT_UNAVAILABLE');

/** Sınır aşımını genel `RATE_LIMITED` yerine mesajlaşmaya özel kararlı koda çevirir. */
async function consumeLimit(
  tx: Tx,
  rule: RateLimitRule,
  userId: string,
  now: Date,
  code: ErrorCode,
): Promise<void> {
  try {
    await consumeRateLimit(tx, rule, userId, now);
  } catch (error) {
    if (isCodedError(error) && error.code === 'RATE_LIMITED') throw codedRateLimited(code);
    throw error;
  }
}

async function lockUser(tx: Tx, userId: string) {
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
}
async function lockPair(tx: Tx, key: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`conversation:${key}`}, 0))::text`;
}

/** Gönderen kilitlenir ve hesabın hâlâ etkin olduğu kilit altında doğrulanır. */
async function lockSender(tx: Tx, userId: string, now: Date) {
  await lockUser(tx, userId);
  await ensureMember(tx, userId, now);
}
async function ensureMember(tx: Tx, userId: string, now: Date) {
  const me = await tx.user.findUnique({
    where: { id: userId },
    select: { banned: true, banExpires: true, deletedAt: true },
  });
  if (!me || accountStatusOf(me, now) !== 'ACTIVE') throw codedForbidden('AUTH_ACCOUNT_SUSPENDED');
  await createPermissions({
    db: () => tx,
    getSessionUserId: async () => userId,
    now: () => now,
  }).requireVerifiedMember();
  await requireConsent(tx, userId);
}

export const REACHABLE_SELECT = {
  id: true,
  name: true,
  banned: true,
  banExpires: true,
  deletedAt: true,
  messageRequestsOpen: true,
  memberships: {
    where: { endedAt: null, verificationStatus: 'VERIFIED' },
    select: { id: true },
    take: 1,
  },
} satisfies Prisma.UserSelect;

/** Etkin hesap ve doğrulanmış etkin üyelik: yazılabilir alıcı. Aksi halde `null` (neden ayrımı yapılmaz). */
async function loadReachable(tx: Tx, userId: string, now: Date) {
  const user = await tx.user.findUnique({ where: { id: userId }, select: REACHABLE_SELECT });
  return user && isReachable(user, now) ? user : null;
}

type ReachableRow = Prisma.UserGetPayload<{ select: typeof REACHABLE_SELECT }>;
const isReachable = (user: ReachableRow, now: Date) =>
  accountStatusOf(user, now) === 'ACTIVE' && user.memberships.length > 0;

/** İstek gerektirmeyen randevu bağı. */
const TIED_STATUSES = ['CONFIRMED', 'COMPLETED'] as const;

async function blockedEitherWay(tx: Tx, a: string, b: string): Promise<boolean> {
  const row = await tx.messageBlock.findFirst({
    where: {
      OR: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    },
    select: { blockerId: true },
  });
  return row !== null;
}

/** Aralarında onaylanmış ya da gerçekleşmiş randevu var mı (öğrenci–mentor, iki yönde). */
async function hasAppointment(tx: Tx, a: string, b: string): Promise<boolean> {
  const row = await tx.appointment.findFirst({
    where: {
      status: { in: [...TIED_STATUSES] },
      OR: [
        { mentorId: a, menteeId: b },
        { mentorId: b, menteeId: a },
      ],
    },
    select: { id: true },
  });
  return row !== null;
}

const MESSAGE_SELECT = {
  id: true,
  position: true,
  senderId: true,
  body: true,
  deletedAt: true,
  createdAt: true,
  sender: { select: { deletedAt: true } },
} satisfies Prisma.MessageSelect;
type MessageRow = Prisma.MessageGetPayload<{ select: typeof MESSAGE_SELECT }>;

function toItem(row: MessageRow, viewerId: string): MessageItem {
  const deleted = row.deletedAt !== null;
  return {
    id: row.id,
    position: row.position,
    mine: row.senderId === viewerId,
    body: deleted ? null : row.body,
    deleted,
    senderRemoved: row.sender.deletedAt !== null,
    createdAt: row.createdAt.toISOString(),
  };
}

type ConversationState = {
  id: string;
  status: ConversationFacts['status'];
  initiatorId: string;
  decidedAt: Date | null;
  messageCount: number;
};

/** Yeni mesajı ekler; sıra, sayaç ve gönderenin okundu işareti aynı işlemde (konuşma kilitliyken) ilerler. */
async function appendMessage(
  tx: Tx,
  conversation: Pick<ConversationState, 'id' | 'messageCount'>,
  senderId: string,
  body: string,
  now: Date,
  messageId?: string,
): Promise<MessageItem> {
  await consumeLimit(tx, RATE_LIMITS.messageSend, senderId, now, 'MESSAGE_DAILY_LIMIT');
  const position = conversation.messageCount + 1;
  const row = await tx.message.create({
    data: {
      id: messageId,
      conversationId: conversation.id,
      senderId,
      position,
      body,
      createdAt: now,
    },
    select: MESSAGE_SELECT,
  });
  await tx.conversation.update({
    where: { id: conversation.id },
    data: { messageCount: position, lastMessageAt: now },
  });
  await tx.conversationMember.update({
    where: { conversationId_userId: { conversationId: conversation.id, userId: senderId } },
    data: { lastReadPosition: position },
  });
  return toItem(row, senderId);
}

/** Yeni mesaj isteğinde alıcıya uygulama içi bildirim: aynı konuşmada yeniden istek yeniden bildirir. */
async function notifyRequest(tx: Tx, recipientId: string, conversationId: string) {
  const preference = await tx.notificationPreference.findUnique({
    where: { userId_type: { userId: recipientId, type: 'MESSAGE_REQUEST' } },
    select: { enabled: true },
  });
  if (preference?.enabled === false) return;
  await tx.inAppNotification.deleteMany({
    where: { key: `messageRequest:${conversationId}:${recipientId}` },
  });
  await stageInboxNotification(tx, recipientId, { kind: 'messageRequest', refId: conversationId });
}

async function markRequestNotificationRead(
  tx: Tx,
  recipientId: string,
  conversationId: string,
  now: Date,
) {
  await tx.inAppNotification.updateMany({
    where: {
      userId: recipientId,
      kind: 'messageRequest',
      refId: conversationId,
      readAt: null,
    },
    data: { readAt: now },
  });
}

function requestBody(body: string): string {
  const parsed = messageRequestBodySchema.safeParse(body);
  if (!parsed.success) throw codedValidation('VALIDATION_INVALID');
  return parsed.data;
}

// ---------------------------------------------------------------------------------------------
// Başlatma, gönderme, karar, silme
// ---------------------------------------------------------------------------------------------

/**
 * İlk mesaj ya da "Mesaj gönder": randevulu ikili için doğrudan sohbet, diğerleri için mesaj isteği (alıcı kabul edene kadar tek mesaj).
 * Engellenen, istek kapatmış ve erişilemeyen alıcı aynı genel kodla reddedilir. Karşı tarafın bekleyen isteği varken yazmak kabul sayılır.
 */
export async function startConversation(
  db: Db,
  userId: string,
  input: StartConversationInput,
  now: Date = new Date(),
): Promise<StartConversationOutput> {
  const parsed = startConversationSchema.parse(input);
  if (parsed.targetUserId === userId) throw codedValidation('MESSAGE_SELF');
  const result = await db.$transaction(async (tx) => {
    await lockSender(tx, userId, now);
    const target = await loadReachable(tx, parsed.targetUserId, now);
    if (!target) throw unavailable();
    const key = pairKeyOf(userId, target.id);
    await lockPair(tx, key);
    if (await blockedEitherWay(tx, userId, target.id)) throw unavailable();
    const existing = await tx.conversation.findUnique({
      where: { pairKey: key },
      select: { id: true, status: true, initiatorId: true, decidedAt: true, messageCount: true },
    });
    const decision = decideStart({
      existing: existing
        ? {
            status: existing.status,
            initiatedByMe: existing.initiatorId === userId,
            decidedAt: existing.decidedAt,
          }
        : null,
      appointment: await hasAppointment(tx, userId, target.id),
      recipientAcceptsRequests: target.messageRequestsOpen,
      now,
    });
    switch (decision) {
      case 'UNAVAILABLE':
        throw unavailable();
      case 'PENDING':
        throw codedConflict('MESSAGE_REQUEST_PENDING');
      case 'CREATE_DIRECT':
      case 'CREATE_REQUEST': {
        const direct = decision === 'CREATE_DIRECT';
        const body = direct ? parsed.body : requestBody(parsed.body);
        if (!direct)
          await consumeLimit(tx, RATE_LIMITS.messageRequest, userId, now, 'MESSAGE_REQUEST_LIMIT');
        const created = await tx.conversation.create({
          data: {
            pairKey: key,
            initiatorId: userId,
            status: direct ? 'ACCEPTED' : 'REQUESTED',
            decidedAt: direct ? now : null,
            // Rapor ilk açılışta verilen kararı sonradan kabul edilen istekten ayırır.
            ...(direct ? { createdAt: now } : {}),
            members: { create: [{ userId }, { userId: target.id }] },
          },
          select: { id: true, messageCount: true },
        });
        await appendMessage(tx, created, userId, body, now);
        if (!direct) await notifyRequest(tx, target.id, created.id);
        return { conversationId: created.id, mode: direct ? 'DIRECT' : 'REQUEST' } as const;
      }
      case 'REOPEN_REQUEST': {
        const body = requestBody(parsed.body);
        await consumeLimit(tx, RATE_LIMITS.messageRequest, userId, now, 'MESSAGE_REQUEST_LIMIT');
        await tx.conversation.update({
          where: { id: existing!.id },
          data: { status: 'REQUESTED', decidedAt: null, initiatorId: userId },
        });
        await appendMessage(tx, existing!, userId, body, now);
        await notifyRequest(tx, target.id, existing!.id);
        return { conversationId: existing!.id, mode: 'REQUEST' } as const;
      }
      case 'ACCEPT_AND_APPEND':
      case 'PROMOTE_AND_APPEND':
        await tx.conversation.update({
          where: { id: existing!.id },
          data: { status: 'ACCEPTED', decidedAt: now },
        });
        if (existing!.status === 'REQUESTED') {
          const recipientId = existing!.initiatorId === userId ? target.id : userId;
          await markRequestNotificationRead(tx, recipientId, existing!.id, now);
        }
        await appendMessage(tx, existing!, userId, parsed.body, now);
        return { conversationId: existing!.id, mode: 'EXISTING' } as const;
      case 'APPEND':
        await appendMessage(tx, existing!, userId, parsed.body, now);
        return { conversationId: existing!.id, mode: 'EXISTING' } as const;
    }
  }, TX);
  return startConversationOutputSchema.parse(result);
}

/** Açık (ya da randevu nedeniyle açılabilen) sohbete mesaj yazar. */
export async function sendMessage(
  db: Db,
  userId: string,
  input: SendMessageInput,
  now: Date = new Date(),
): Promise<SendMessageOutput> {
  const parsed = sendMessageSchema.parse(input);
  const message = await db.$transaction(async (tx) => {
    await lockSender(tx, userId, now);
    const member = await tx.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId: parsed.conversationId, userId } },
      select: {
        conversation: {
          select: { pairKey: true, members: { select: { userId: true } } },
        },
      },
    });
    if (!member) throw codedNotFound('RESOURCE_NOT_FOUND');
    const otherId = member.conversation.members.find((row) => row.userId !== userId)?.userId;
    if (!otherId) throw codedNotFound('RESOURCE_NOT_FOUND');
    await lockPair(tx, member.conversation.pairKey);
    const conversation = await tx.conversation.findUniqueOrThrow({
      where: { id: parsed.conversationId },
      select: { id: true, status: true, initiatorId: true, decidedAt: true, messageCount: true },
    });
    const target = await loadReachable(tx, otherId, now);
    if (!target || (await blockedEitherWay(tx, userId, otherId))) throw unavailable();
    const decision = decideSend({
      status: conversation.status,
      initiatedByMe: conversation.initiatorId === userId,
      appointment:
        conversation.status === 'ACCEPTED' ? false : await hasAppointment(tx, userId, otherId),
    });
    if (decision === 'NOT_FOUND') throw codedNotFound('RESOURCE_NOT_FOUND');
    if (decision === 'UNAVAILABLE') throw unavailable();
    if (decision === 'PENDING') throw codedConflict('MESSAGE_REQUEST_PENDING');

    // The retry key belongs to this sender and conversation. Reuse still runs all send guards.
    const messageId = parsed.clientMessageId
      ? `${createHash('sha256')
          .update(JSON.stringify([userId, conversation.id]))
          .digest('base64url')
          .slice(0, 22)}.${parsed.clientMessageId}`
      : undefined;
    if (messageId) {
      const previous = await tx.message.findUnique({
        where: { id: messageId, conversationId: conversation.id, senderId: userId },
        select: MESSAGE_SELECT,
      });
      if (previous) {
        if (!previous.deletedAt && previous.body !== parsed.body)
          throw codedValidation('VALIDATION_INVALID');
        return toItem(previous, userId);
      }
    }
    if (decision !== 'APPEND') {
      await tx.conversation.update({
        where: { id: conversation.id },
        data: { status: 'ACCEPTED', decidedAt: now },
      });
      if (conversation.status === 'REQUESTED') {
        const recipientId = conversation.initiatorId === userId ? otherId : userId;
        await markRequestNotificationRead(tx, recipientId, conversation.id, now);
      }
    }
    return appendMessage(tx, conversation, userId, parsed.body, now, messageId);
  }, TX);
  return sendMessageOutputSchema.parse({ message });
}

/** Alıcı isteği kabul eder ya da reddeder. Reddedilen istek gönderene bildirilmez. */
export async function respondMessageRequest(
  db: Db,
  userId: string,
  input: RespondMessageRequestInput,
  now: Date = new Date(),
): Promise<RespondMessageRequestOutput> {
  const parsed = respondMessageRequestSchema.parse(input);
  const status = await db.$transaction(async (tx) => {
    await lockSender(tx, userId, now);
    const member = await tx.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId: parsed.conversationId, userId } },
      select: {
        conversation: {
          select: {
            pairKey: true,
            initiatorId: true,
            members: { select: { userId: true } },
          },
        },
      },
    });
    // Başlatan kendi isteğine karar veremez: o da var olmayan istek gibi görünür.
    if (!member || member.conversation.initiatorId === userId)
      throw codedNotFound('RESOURCE_NOT_FOUND');
    await lockPair(tx, member.conversation.pairKey);
    const current = await tx.conversation.findUniqueOrThrow({
      where: { id: parsed.conversationId },
      select: { status: true },
    });
    if (current.status !== 'REQUESTED') throw codedConflict('MESSAGE_REQUEST_NOT_PENDING');
    if (parsed.decision === 'ACCEPT') {
      const senderId = member.conversation.initiatorId;
      const sender = await loadReachable(tx, senderId, now);
      if (!sender || (await blockedEitherWay(tx, userId, senderId))) throw unavailable();
    }
    const next = parsed.decision === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED';
    await tx.conversation.update({
      where: { id: parsed.conversationId },
      data: { status: next, decidedAt: now },
    });
    await markRequestNotificationRead(tx, userId, parsed.conversationId, now);
    return next;
  }, TX);
  return respondMessageRequestOutputSchema.parse({
    conversationId: parsed.conversationId,
    status,
  });
}

/** Gönderen kendi mesajını siler: içerik veritabanından kalkar, satır "Bu mesaj silindi" olarak kalır. Tekrar silmek zararsızdır. */
export async function deleteMessage(
  db: Db,
  userId: string,
  input: DeleteMessageInput,
  now: Date = new Date(),
): Promise<{ messageId: string }> {
  const parsed = deleteMessageSchema.parse(input);
  const row = await db.message.findFirst({
    where: { id: parsed.messageId, senderId: userId },
    select: { id: true },
  });
  if (!row) throw codedNotFound('RESOURCE_NOT_FOUND');
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Message" WHERE "id" = ${row.id} FOR UPDATE`;
    await markMessagesDeleted(tx, { id: row.id, senderId: userId }, now);
  }, TX);
  return { messageId: row.id };
}

// ---------------------------------------------------------------------------------------------
// Okuma
// ---------------------------------------------------------------------------------------------

type CounterpartRow = { id: string; name: string; deletedAt: Date | null };

function toCounterpart(row: CounterpartRow, photos: Map<string, string>): MessageCounterpart {
  return {
    userId: row.id,
    name: row.name,
    removed: row.deletedAt !== null,
    ...(photos.has(row.id) ? { photoSrc: photos.get(row.id)! } : {}),
  };
}

/** Sohbet listesi: karar bekleyen gelen istekler ve açık sohbetler (+ benim bekleyen isteklerim). Engellediğim kişinin sohbeti gizlidir. */
export async function listConversations(
  db: Db,
  userId: string,
  now: Date = new Date(),
): Promise<ConversationList> {
  const [rows, blocks, me] = await Promise.all([
    db.conversationMember.findMany({
      where: {
        userId,
        // Reddettiğim istek benden gizlenir; reddedilen gönderen için "beklemede" görünür.
        conversation: { NOT: { status: 'DECLINED', initiatorId: { not: userId } } },
      },
      select: {
        lastReadPosition: true,
        conversation: {
          select: {
            id: true,
            status: true,
            initiatorId: true,
            messageCount: true,
            lastMessageAt: true,
            members: {
              where: { userId: { not: userId } },
              select: { user: { select: { id: true, name: true, deletedAt: true } } },
            },
            messages: {
              orderBy: { position: 'desc' },
              take: 1,
              select: { body: true, deletedAt: true, senderId: true, createdAt: true },
            },
          },
        },
      },
      orderBy: { conversation: { lastMessageAt: { sort: 'desc', nulls: 'last' } } },
      take: 200,
    }),
    db.messageBlock.findMany({ where: { blockerId: userId }, select: { blockedId: true } }),
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { messageRequestsOpen: true } }),
  ]);
  const blocked = new Set(blocks.map((row) => row.blockedId));
  const visible = rows.flatMap((row) => {
    const other = row.conversation.members[0]?.user;
    const view = viewOf({
      status: row.conversation.status,
      initiatedByMe: row.conversation.initiatorId === userId,
    });
    if (!other || !view || blocked.has(other.id)) return [];
    return [{ row, other, view }];
  });
  const photos = await photoSources(
    db,
    visible.map((item) => item.other.id),
    { viewerId: userId },
    now,
  );
  const summaries: ConversationSummary[] = visible.map(({ row, other, view }) => {
    const last = row.conversation.messages[0];
    return {
      id: row.conversation.id,
      view,
      counterpart: toCounterpart(other, photos),
      lastPreview: last && !last.deletedAt && last.body ? messagePreview(last.body) : null,
      lastDeleted: last ? last.deletedAt !== null : false,
      lastMine: last ? last.senderId === userId : false,
      lastAt: last ? last.createdAt.toISOString() : null,
      unread: Math.max(0, row.conversation.messageCount - row.lastReadPosition),
    };
  });
  return conversationListSchema.parse({
    requests: summaries.filter((item) => item.view === 'INCOMING_REQUEST'),
    chats: summaries.filter((item) => item.view !== 'INCOMING_REQUEST'),
    unreadTotal: summaries.reduce((sum, item) => sum + item.unread, 0),
    requestsOpen: me.messageRequestsOpen,
  });
}

/**
 * Gezinme rozeti: okunmamış mesaj sayısı (görünür sohbetlerde; üst sınırlı). Tek dizinli sorgu, her sayfada ve 60 sn'de bir çalışır.
 * Engellediğim kişinin ve reddettiğim isteğin mesajları sayılmaz.
 */
export async function countUnread(
  db: Pick<Db, '$queryRaw'>,
  userId: string,
): Promise<MessageUnread> {
  const rows = await db.$queryRaw<{ unread: number }[]>`
    SELECT COALESCE(SUM(c."messageCount" - m."lastReadPosition"), 0)::int AS "unread"
    FROM "ConversationMember" m
    JOIN "Conversation" c ON c."id" = m."conversationId"
    JOIN "ConversationMember" o ON o."conversationId" = c."id" AND o."userId" <> m."userId"
    WHERE m."userId" = ${userId}
      AND NOT (c."status" = 'DECLINED' AND c."initiatorId" <> m."userId")
      AND NOT EXISTS (
        SELECT 1 FROM "MessageBlock" b WHERE b."blockerId" = m."userId" AND b."blockedId" = o."userId"
      )`;
  return messageUnreadSchema.parse({
    unread: Math.min(MESSAGE_UNREAD_CAP, Math.max(0, Number(rows[0]?.unread ?? 0))),
  });
}

/**
 * Tek sohbet: `after` yoksa son `MESSAGE_PAGE_SIZE` mesaj, varsa o sıradan sonrakiler (yenileme). Üye olmayan, reddeden alıcı ve
 * engelleyen aynı `RESOURCE_NOT_FOUND`'u alır (IDOR). Karşı taraf engellediyse bile `canSend` doğru kalır; gönderim genel kodla reddedilir.
 */
export async function getConversation(
  db: Db,
  userId: string,
  input: ConversationQuery,
  now: Date = new Date(),
): Promise<ConversationThread> {
  const parsed = conversationQuerySchema.parse(input);
  const member = await db.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId: parsed.conversationId, userId } },
    select: {
      conversation: {
        select: {
          id: true,
          status: true,
          initiatorId: true,
          messageCount: true,
          members: {
            where: { userId: { not: userId } },
            select: {
              user: {
                select: { id: true, name: true, deletedAt: true, banned: true, banExpires: true },
              },
            },
          },
        },
      },
    },
  });
  const conversation = member?.conversation;
  const other = conversation?.members[0]?.user;
  const view = conversation
    ? viewOf({ status: conversation.status, initiatedByMe: conversation.initiatorId === userId })
    : null;
  if (!conversation || !other || !view) throw codedNotFound('RESOURCE_NOT_FOUND');
  const blockedByMe = await db.messageBlock.findUnique({
    where: { blockerId_blockedId: { blockerId: userId, blockedId: other.id } },
    select: { blockerId: true },
  });
  if (blockedByMe) throw codedNotFound('RESOURCE_NOT_FOUND');

  // İlk açılışta imleci mesajlardan ÖNCE al: aradaki silme ya satırda görünür ya sonraki deltada gelir.
  const initialDeletion =
    parsed.after === undefined && !parsed.deletedAfter
      ? await db.message.findFirst({
          where: { conversationId: conversation.id, deletedAt: { not: null } },
          orderBy: [{ deletedAt: 'desc' }, { position: 'desc' }],
          select: { deletedAt: true, position: true },
        })
      : null;
  const rows =
    parsed.after === undefined
      ? (
          await db.message.findMany({
            where: { conversationId: conversation.id },
            orderBy: { position: 'desc' },
            take: MESSAGE_PAGE_SIZE,
            select: MESSAGE_SELECT,
          })
        ).reverse()
      : await db.message.findMany({
          where: { conversationId: conversation.id, position: { gt: parsed.after } },
          orderBy: { position: 'asc' },
          take: MESSAGE_PAGE_SIZE,
          select: MESSAGE_SELECT,
        });
  const deleted =
    parsed.after === undefined && !parsed.deletedAfter
      ? []
      : await db.message.findMany({
          where: {
            conversationId: conversation.id,
            deletedAt: { not: null },
            ...(parsed.deletedAfter
              ? {
                  OR: [
                    { deletedAt: { gt: new Date(parsed.deletedAfter.at) } },
                    {
                      deletedAt: new Date(parsed.deletedAfter.at),
                      position: { gt: parsed.deletedAfter.position },
                    },
                  ],
                }
              : {}),
          },
          select: { position: true, deletedAt: true },
          orderBy: [{ deletedAt: 'asc' }, { position: 'asc' }],
          take: MESSAGE_PAGE_SIZE,
        });
  const photos = await photoSources(db, [other.id], { viewerId: userId }, now);
  const reachable = accountStatusOf(other, now) === 'ACTIVE';
  let canSend = view === 'ACTIVE' && reachable;
  let sendBlockedReason: 'WAITING_ACCEPT' | 'UNAVAILABLE' | null = null;
  if (!reachable) {
    canSend = false;
    sendBlockedReason = 'UNAVAILABLE';
  } else if (view !== 'ACTIVE') {
    // Bekleyen istekte randevulu ikili yine de yazabilir (gönderim sohbeti açar).
    const appointment = await hasAppointment(db, userId, other.id);
    canSend = appointment;
    sendBlockedReason = !appointment && view === 'OUTGOING_PENDING' ? 'WAITING_ACCEPT' : null;
  }
  return conversationThreadSchema.parse({
    id: conversation.id,
    view,
    counterpart: toCounterpart(other, photos),
    messages: rows.map((row) => toItem(row, userId)),
    lastPosition: rows.length ? rows[rows.length - 1]!.position : (parsed.after ?? 0),
    deletedPositions: deleted.map((row) => row.position),
    deletionCursor: deleted.length
      ? { at: deleted.at(-1)!.deletedAt!.toISOString(), position: deleted.at(-1)!.position }
      : initialDeletion
        ? { at: initialDeletion.deletedAt!.toISOString(), position: initialDeletion.position }
        : (parsed.deletedAfter ?? null),
    canSend,
    sendBlockedReason,
  });
}

/** Okundu işareti: yalnız ilerler ve son mesajı aşmaz. */
export async function markConversationRead(
  db: Db,
  userId: string,
  input: MarkConversationReadInput,
): Promise<{ lastReadPosition: number }> {
  const parsed = markConversationReadSchema.parse(input);
  const rows = await db.$queryRaw<{ lastReadPosition: number }[]>`
    UPDATE "ConversationMember" m
    SET "lastReadPosition" = LEAST(GREATEST(m."lastReadPosition", ${parsed.upTo}::int), c."messageCount")
    FROM "Conversation" c
    WHERE m."conversationId" = ${parsed.conversationId}
      AND m."userId" = ${userId}
      AND c."id" = m."conversationId"
    RETURNING m."lastReadPosition"`;
  if (!rows[0]) throw codedNotFound('RESOURCE_NOT_FOUND');
  return { lastReadPosition: rows[0].lastReadPosition };
}

const startFactsOf = (
  userId: string,
  existing: { status: ConversationFacts['status']; initiatorId: string; decidedAt: Date | null },
): ConversationFacts => ({
  status: existing.status,
  initiatedByMe: existing.initiatorId === userId,
  decidedAt: existing.decidedAt,
});

/**
 * `getMessageTarget` kararının toplu hali (dizin kartları): izleyicinin bu kişilerden şu an yazabildikleri. Sorgu sayısı
 * kişi sayısıyla büyümez.
 */
export async function messageableAmong(
  db: Db | Tx,
  userId: string,
  targetIds: readonly string[],
  now: Date,
): Promise<Set<string>> {
  const ids = targetIds.filter((id) => id !== userId);
  if (ids.length === 0) return new Set();
  const targets = await db.user.findMany({ where: { id: { in: ids } }, select: REACHABLE_SELECT });
  return new Set((await availableMessageTargets(db, userId, targets, now)).keys());
}

export async function availableMessageTargets(
  db: Db | Tx,
  userId: string,
  targets: ReachableRow[],
  now: Date,
) {
  const ids = targets.map((target) => target.id);
  if (ids.length === 0) return new Map<string, string | null>();
  const blocks = await db.messageBlock.findMany({
    where: {
      OR: [
        { blockerId: userId, blockedId: { in: ids } },
        { blockerId: { in: ids }, blockedId: userId },
      ],
    },
    select: { blockerId: true, blockedId: true },
  });
  const blocked = new Set(blocks.flatMap((row) => [row.blockerId, row.blockedId]));
  const conversations = await db.conversation.findMany({
    where: { pairKey: { in: ids.map((id) => pairKeyOf(userId, id)) } },
    select: { id: true, pairKey: true, status: true, initiatorId: true, decidedAt: true },
  });
  const conversationOf = new Map(conversations.map((row) => [row.pairKey, row]));
  const appointments = await db.appointment.findMany({
    where: {
      status: { in: [...TIED_STATUSES] },
      OR: [
        { menteeId: userId, mentorId: { in: ids } },
        { mentorId: userId, menteeId: { in: ids } },
      ],
    },
    select: { mentorId: true, menteeId: true },
  });
  const tied = new Set(appointments.flatMap((row) => [row.mentorId, row.menteeId]));
  const available = new Map<string, string | null>();
  for (const target of targets) {
    if (!isReachable(target, now) || blocked.has(target.id)) continue;
    const existing = conversationOf.get(pairKeyOf(userId, target.id));
    const decision = decideStart({
      existing: existing ? startFactsOf(userId, existing) : null,
      appointment: tied.has(target.id),
      recipientAcceptsRequests: target.messageRequestsOpen,
      now,
    });
    if (decision === 'UNAVAILABLE') continue;
    // A declined request can lead back to the compose form when its retry window opens.
    const canOpen =
      existing && decision !== 'REOPEN_REQUEST' && viewOf(startFactsOf(userId, existing));
    available.set(target.id, canOpen ? existing.id : null);
  }
  return available;
}

/**
 * "Mesaj gönder" düğmesinin ön bilgisi. Erişilemeyen, engelli ya da istek almayan kişi aynı `UNAVAILABLE` yanıtını verir (ad dönmez).
 * Görünür bir sohbet varsa o sohbete yönlendirilir; reddedilmiş istekte bekleme süresi dolduysa yeniden istek mümkündür.
 */
export async function getMessageTarget(
  db: Db | Tx,
  userId: string,
  input: MessageTargetInput,
  now: Date = new Date(),
): Promise<MessageTargetView> {
  const parsed = messageTargetSchema.parse(input);
  const none = { mode: 'UNAVAILABLE', target: null, conversationId: null } as const;
  if (parsed.targetUserId === userId) return messageTargetViewSchema.parse(none);
  const target = await loadReachable(db, parsed.targetUserId, now);
  if (!target || (await blockedEitherWay(db, userId, target.id)))
    return messageTargetViewSchema.parse(none);
  const existing = await db.conversation.findUnique({
    where: { pairKey: pairKeyOf(userId, target.id) },
    select: { id: true, status: true, initiatorId: true, decidedAt: true },
  });
  const decision = decideStart({
    existing: existing ? startFactsOf(userId, existing) : null,
    appointment: await hasAppointment(db, userId, target.id),
    recipientAcceptsRequests: target.messageRequestsOpen,
    now,
  });
  const info = { userId: target.id, name: target.name };
  if (decision === 'UNAVAILABLE') return messageTargetViewSchema.parse(none);
  if (
    decision === 'CREATE_DIRECT' ||
    (decision === 'PROMOTE_AND_APPEND' && existing && !viewOf(startFactsOf(userId, existing)))
  )
    return messageTargetViewSchema.parse({ mode: 'DIRECT', target: info, conversationId: null });
  if (decision === 'CREATE_REQUEST' || decision === 'REOPEN_REQUEST')
    return messageTargetViewSchema.parse({
      mode: 'REQUEST',
      target: info,
      conversationId: decision === 'REOPEN_REQUEST' ? (existing?.id ?? null) : null,
    });
  return messageTargetViewSchema.parse({
    mode: 'EXISTING',
    target: info,
    conversationId: existing?.id ?? null,
  });
}

// ---------------------------------------------------------------------------------------------
// Engel, ayar, şikâyet
// ---------------------------------------------------------------------------------------------

/** Engelle: engellenen mesaj ve istek gönderemez, sohbet engelleyende gizlenir; engellenene haber verilmez. Tekrar engellemek zararsızdır. */
export async function blockUser(
  db: Db,
  userId: string,
  input: BlockUserInput,
): Promise<{ userId: string }> {
  const parsed = blockUserSchema.parse(input);
  if (parsed.userId === userId) throw codedValidation('MESSAGE_SELF');
  return db.$transaction(async (tx) => {
    const now = new Date();
    await lockSender(tx, userId, now);
    const key = pairKeyOf(userId, parsed.userId);
    await lockPair(tx, key);
    const known = await tx.conversation.findUnique({
      where: { pairKey: key },
      select: { id: true },
    });
    // Yalnız ulaşılabilir doğrulanmış kişi ya da zaten yazışılan eski kişi; ayarlardan gizli hesap adı çözülmesin.
    if (!known && !(await loadReachable(tx, parsed.userId, now)))
      throw codedNotFound('RESOURCE_NOT_FOUND');
    await tx.messageBlock.createMany({
      data: [{ blockerId: userId, blockedId: parsed.userId }],
      skipDuplicates: true,
    });
    return { userId: parsed.userId };
  }, TX);
}

export async function unblockUser(
  db: Db,
  userId: string,
  input: BlockUserInput,
): Promise<{ userId: string }> {
  const parsed = blockUserSchema.parse(input);
  await db.messageBlock.deleteMany({ where: { blockerId: userId, blockedId: parsed.userId } });
  return { userId: parsed.userId };
}

export async function getMessageSettings(db: Db, userId: string): Promise<MessageSettings> {
  const [me, blocks] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { messageRequestsOpen: true } }),
    db.messageBlock.findMany({
      where: { blockerId: userId },
      orderBy: { createdAt: 'desc' },
      select: { blocked: { select: { id: true, name: true } } },
    }),
  ]);
  return messageSettingsSchema.parse({
    requestsOpen: me.messageRequestsOpen,
    blocks: blocks.map((row) => ({ userId: row.blocked.id, name: row.blocked.name })),
  });
}

export async function setMessageRequestsOpen(
  db: Db,
  userId: string,
  input: SetMessageRequestsOpenInput,
): Promise<MessageSettings> {
  const parsed = setMessageRequestsOpenSchema.parse(input);
  await db.user.update({ where: { id: userId }, data: { messageRequestsOpen: parsed.open } });
  return getMessageSettings(db, userId);
}

/**
 * Mesaj şikâyeti: yalnız sohbetin üyesi, karşı tarafın silinmemiş mesajını şikâyet eder. Mesajın o anki içeriği şikâyete kopyalanır
 * (yönetici başka hiçbir mesajı görmez; gönderen sonradan silse de kanıt kalır). Aynı kişi aynı mesajı bir kez (açıkken) şikâyet eder.
 */
export async function reportMessage(
  db: Db,
  userId: string,
  input: ReportMessageInput,
  now: Date = new Date(),
): Promise<{ reported: true }> {
  const parsed = reportMessageSchema.parse(input);
  try {
    await db.$transaction(async (tx) => {
      const candidate = await tx.message.findFirst({
        where: {
          id: parsed.messageId,
          deletedAt: null,
          senderId: { not: userId },
          conversation: { members: { some: { userId } } },
        },
        select: { senderId: true },
      });
      if (!candidate) throw codedNotFound('RESOURCE_NOT_FOUND');
      // Hesap silme kullanıcıyı önce kilitler. İki kişinin paylaşım kilitleri hem
      // karşılıklı şikâyete izin verir hem de silmeden sonra eski kopya eklenmesini önler.
      const users = [...new Set([userId, candidate.senderId])].sort();
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" IN (${Prisma.join(users)}) ORDER BY "id" FOR SHARE`;
      await ensureMember(tx, userId, now);
      const message = await tx.message.findFirst({
        where: {
          id: parsed.messageId,
          deletedAt: null,
          senderId: { not: userId },
          conversation: { members: { some: { userId } } },
        },
        select: { id: true, body: true, senderId: true },
      });
      if (!message?.body) throw codedNotFound('RESOURCE_NOT_FOUND');
      // Aynı raportörün yazımları Message kilidinden önce sıralanır. Açık şikâyeti
      // erken reddet: kararın Message → MessageReport kilitlerini beklemesi gerekmez.
      await consumeRateLimit(tx, RATE_LIMITS.messageReport, userId, now);
      const existing = await tx.messageReport.findFirst({
        where: { messageId: message.id, reporterId: userId, status: 'OPEN' },
        select: { id: true },
      });
      if (existing) throw codedConflict('REPORT_ALREADY_OPEN');
      // Kullanıcı kilitleri hesap silmeyi sıralar; tek mesaj silme ise Message satırını
      // günceller. Son içeriği SHARE altında tekrar oku ve kopya yazılana kadar koru.
      const [current] = await tx.$queryRaw<{ id: string; body: string | null; senderId: string }[]>`
        SELECT "id", "body", "senderId" FROM "Message"
        WHERE "id" = ${message.id} AND "deletedAt" IS NULL AND "body" IS NOT NULL
        FOR SHARE`;
      if (!current?.body) throw codedNotFound('RESOURCE_NOT_FOUND');
      await tx.messageReport.create({
        data: {
          messageId: current.id,
          reporterId: userId,
          senderId: current.senderId,
          snapshot: current.body,
          reason: parsed.reason,
        },
      });
    }, TX);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
      throw codedConflict('REPORT_ALREADY_OPEN');
    throw error;
  }
  return { reported: true };
}
