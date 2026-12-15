import { z } from 'zod';

import type { ErrorCode } from '@/lib/errors';
import { hasControlCharacter, idTextSchema } from '@/lib/id-text';
import { normalizeUserText, userTextLength, userTextSchema } from '@/lib/user-text';

/**
 * Uygulama içi mesajlaşma sözleşmesi (kart 582; docs/architecture.md "Mesajlaşma").
 *
 * Kurallar (sunucuda zorlanır, ekran yalnız ipucu olarak kullanır):
 *  - Doğrulanmış, askıda olmayan herkes başka bir doğrulanmış kullanıcıya "mesaj isteği" gönderir (tek ilk mesaj, ≤ 500 karakter).
 *    Alıcı kabul ederse sohbet açılır; reddederse gönderene bildirilmez (gönderen için "beklemede" kalır, 30 gün yeni istek atamaz).
 *  - Aralarında onaylanmış ya da gerçekleşmiş randevu olan öğrenci–mentor istek gerekmeden yazışır.
 *  - Engellenen, "mesaj isteği al"ı kapatmış ya da erişilemeyen alıcı TEK genel kodla (`MESSAGE_RECIPIENT_UNAVAILABLE`) reddedilir:
 *    gönderen nedenini öğrenmez (engellenene haber verilmez).
 *  - Yalnız metin (≤ 2000 karakter); gönderen kendi mesajını siler ("Bu mesaj silindi"), düzenleme yok.
 *  - Yenileme canlı bağlantı değil periyodik GET'tir: `after` konuşma içi mesaj sırasıdır (`Message.position`).
 *  - Yönetici sohbetleri okuyamaz; yalnız şikâyet edilen mesajın şikâyet anındaki kopyasını ve gönderenini görür.
 *  - Kimlik oturumdan gelir; istemci kimlikleri yalnız hedefi gösterir ve yetki vermez.
 */

const INVALID = 'VALIDATION_INVALID' satisfies ErrorCode;

export const MESSAGE_MAX_LENGTH = 2000;
export const MESSAGE_REQUEST_MAX_LENGTH = 500;
export const MESSAGE_REPORT_REASON_MAX_LENGTH = 1000;
/** Reddedilen istekten sonra aynı kişiye yeniden istek atabilmek için beklenen gün. */
export const MESSAGE_REQUEST_COOLDOWN_DAYS = 30;
/** Kişi başı İstanbul takvim gününde en çok yeni istek ve mesaj (`RateLimit`). */
export const MESSAGE_REQUEST_DAILY_LIMIT = 10;
export const MESSAGE_DAILY_LIMIT = 300;
/** Açık sohbet ve gelen kutusu yalnız görünür sekmede yenilenir. */
export const MESSAGE_POLL_INTERVAL_MS = 3_000;
/** Gezinmedeki okunmamış sayısının yenileme aralığı (ms). */
export const MESSAGE_UNREAD_POLL_INTERVAL_MS = 60_000;
/** Okunmamış rozeti üst sınırı; fazlası "99+" olarak gösterilir. */
export const MESSAGE_UNREAD_CAP = 99;
/** Tek yenileme ya da ilk açılışta dönen en çok mesaj. */
export const MESSAGE_PAGE_SIZE = 100;

const messageTextSchema = (max: number) =>
  z
    .string({ error: INVALID })
    .transform(normalizeUserText)
    .refine((value) => userTextLength(value) >= 1 && userTextLength(value) <= max, {
      error: INVALID,
    });
export const messageBodySchema = messageTextSchema(MESSAGE_MAX_LENGTH);
export const messageRequestBodySchema = messageTextSchema(MESSAGE_REQUEST_MAX_LENGTH);
const bodySchema = messageBodySchema;
const idSchema = idTextSchema(INVALID);

// ---------------------------------------------------------------------------------------------
// Girdiler
// ---------------------------------------------------------------------------------------------

/** İlk mesaj: randevulu ikili için doğrudan sohbet, diğerleri için istek. İstek sınırı (500) serviste ayrıca denetlenir. */
export const startConversationSchema = z
  .object({ targetUserId: idSchema, body: bodySchema })
  .strict();
export type StartConversationInput = z.infer<typeof startConversationSchema>;

export const sendMessageSchema = z
  .object({
    conversationId: idSchema,
    body: bodySchema,
    clientMessageId: z
      .string()
      .regex(/^[a-f0-9]{32}$/, { error: INVALID })
      .optional(),
  })
  .strict();
export type SendMessageInput = z.infer<typeof sendMessageSchema>;

export const respondMessageRequestSchema = z
  .object({ conversationId: idSchema, decision: z.enum(['ACCEPT', 'DECLINE'], { error: INVALID }) })
  .strict();
export type RespondMessageRequestInput = z.infer<typeof respondMessageRequestSchema>;

export const deleteMessageSchema = z.object({ messageId: idSchema }).strict();
export type DeleteMessageInput = z.infer<typeof deleteMessageSchema>;

export const markConversationReadSchema = z
  .object({
    conversationId: idSchema,
    upTo: z.number({ error: INVALID }).int({ error: INVALID }).min(0, { error: INVALID }),
  })
  .strict();
export type MarkConversationReadInput = z.infer<typeof markConversationReadSchema>;

export const messageTargetSchema = z.object({ targetUserId: idSchema }).strict();
export type MessageTargetInput = z.infer<typeof messageTargetSchema>;

export const blockUserSchema = z.object({ userId: idSchema }).strict();
export type BlockUserInput = z.infer<typeof blockUserSchema>;

export const reportMessageSchema = z
  .object({
    messageId: idSchema,
    reason: userTextSchema(3, MESSAGE_REPORT_REASON_MAX_LENGTH, INVALID),
  })
  .strict();
export type ReportMessageInput = z.infer<typeof reportMessageSchema>;

export const setMessageRequestsOpenSchema = z
  .object({ open: z.boolean({ error: INVALID }) })
  .strict();
export type SetMessageRequestsOpenInput = z.infer<typeof setMessageRequestsOpenSchema>;

/** Sohbet okuma/yenileme: `after` verilmezse son `MESSAGE_PAGE_SIZE` mesaj, verilirse o sıradan sonrakiler. */
export const messageDeletionCursorSchema = z
  .object({
    at: z.string({ error: INVALID }).datetime({ error: INVALID }),
    position: z.number({ error: INVALID }).int({ error: INVALID }).min(1, { error: INVALID }),
  })
  .strict();
export type MessageDeletionCursor = z.infer<typeof messageDeletionCursorSchema>;

export const conversationQuerySchema = z
  .object({
    conversationId: idSchema,
    after: z
      .number({ error: INVALID })
      .int({ error: INVALID })
      .min(0, { error: INVALID })
      .optional(),
    deletedAfter: messageDeletionCursorSchema.optional(),
  })
  .strict();
export type ConversationQuery = z.infer<typeof conversationQuerySchema>;

// ---------------------------------------------------------------------------------------------
// Çıktılar
// ---------------------------------------------------------------------------------------------

/** Karşı taraf: kimliği silinmişse `removed` ve ad "Silinmiş kullanıcı"dır. */
export const messageCounterpartSchema = z.object({
  userId: z.string(),
  name: z.string(),
  removed: z.boolean(),
  /** Yalnız görülebilir fotoğraf adresi (fotoğraf rızası ve üniversite kuralı `photoSources`'ta). */
  photoSrc: z.string().optional(),
});
export type MessageCounterpart = z.infer<typeof messageCounterpartSchema>;

/**
 * Tek mesaj. Silinmiş mesajda `body` yoktur (`deleted`); gönderen hesabını sildiyse `senderRemoved`. Karşı tarafın `senderId`'si
 * çıktıya girmez: `mine` yeterlidir.
 */
export const messageItemSchema = z.object({
  id: z.string(),
  position: z.number().int().min(1),
  mine: z.boolean(),
  body: z.string().nullable(),
  deleted: z.boolean(),
  senderRemoved: z.boolean(),
  createdAt: z.string(),
});
export type MessageItem = z.infer<typeof messageItemSchema>;

/**
 * Sohbetin bu kişiye görünümü: `INCOMING_REQUEST` (alıcı, karar bekliyor), `OUTGOING_PENDING` (gönderen; istek bekliyor ya da
 * reddedildi, ikisi ayırt edilmez), `ACTIVE` (sohbet açık).
 */
export const CONVERSATION_VIEWS = ['INCOMING_REQUEST', 'OUTGOING_PENDING', 'ACTIVE'] as const;
export type ConversationView = (typeof CONVERSATION_VIEWS)[number];

export const conversationSummarySchema = z.object({
  id: z.string(),
  view: z.enum(CONVERSATION_VIEWS),
  counterpart: messageCounterpartSchema,
  /** Son mesajın kısa özeti; silinmişse `null` ve `lastDeleted` doğrudur. */
  lastPreview: z.string().nullable(),
  lastDeleted: z.boolean(),
  lastMine: z.boolean(),
  lastAt: z.string().nullable(),
  unread: z.number().int().min(0),
});
export type ConversationSummary = z.infer<typeof conversationSummarySchema>;

export const conversationListSchema = z.object({
  /** Karar bekleyen gelen istekler (en yeni üstte). */
  requests: z.array(conversationSummarySchema),
  /** Açık sohbetler ile benim gönderdiğim bekleyen istekler (son mesaja göre). */
  chats: z.array(conversationSummarySchema),
  unreadTotal: z.number().int().min(0),
  requestsOpen: z.boolean(),
});
export type ConversationList = z.infer<typeof conversationListSchema>;

export const SEND_BLOCKED_REASONS = ['WAITING_ACCEPT', 'UNAVAILABLE'] as const;
export type SendBlockedReason = (typeof SEND_BLOCKED_REASONS)[number];

export const conversationThreadSchema = z.object({
  id: z.string(),
  view: z.enum(CONVERSATION_VIEWS),
  counterpart: messageCounterpartSchema,
  messages: z.array(messageItemSchema),
  /** Bu çağrıdan sonraki yenilemede `after` olarak gönderilecek en büyük mesaj sırası. */
  lastPosition: z.number().int().min(0),
  /** Silinen mesajların sırası; daha önce çekilmiş eski satırlar da yenilemede temizlenir. */
  deletedPositions: z.array(z.number().int().min(1)),
  /** Silme bildirimleri kendi sınırlı sayfasını izler; mesaj sırası ilerlemiş olsa da eski silmeler kaybolmaz. */
  deletionCursor: messageDeletionCursorSchema.nullable().default(null),
  /** Engellenen kişi engellendiğini öğrenmez: engelleyen tarafta `canSend` doğru kalır, gönderim genel kodla reddedilir. */
  canSend: z.boolean(),
  sendBlockedReason: z.enum(SEND_BLOCKED_REASONS).nullable(),
});
export type ConversationThread = z.infer<typeof conversationThreadSchema>;

export const MESSAGE_TARGET_MODES = ['REQUEST', 'DIRECT', 'EXISTING', 'UNAVAILABLE'] as const;
export type MessageTargetMode = (typeof MESSAGE_TARGET_MODES)[number];

/** Yazma formunun ön bilgisi: neye çevrileceği ve (varsa) var olan sohbet. Erişilemeyen hedefte ad dönmez. */
export const messageTargetViewSchema = z.object({
  mode: z.enum(MESSAGE_TARGET_MODES),
  target: z.object({ userId: z.string(), name: z.string() }).nullable(),
  conversationId: z.string().nullable(),
});
export type MessageTargetView = z.infer<typeof messageTargetViewSchema>;

export const MESSAGE_RECIPIENT_QUERY_MAX = 80;
export const messageRecipientQuerySchema = userTextSchema(
  2,
  MESSAGE_RECIPIENT_QUERY_MAX,
  INVALID,
).refine((value) => !hasControlCharacter(value), { error: INVALID });
export const messageRecipientSearchSchema = z
  .object({ query: messageRecipientQuerySchema })
  .strict();
export const messageRecipientSchema = z.object({
  userId: z.string(),
  name: z.string(),
  photoSrc: z.string().optional(),
  conversationId: z.string().nullable(),
});
export const messageRecipientsSchema = z.array(messageRecipientSchema);
export type MessageRecipient = z.infer<typeof messageRecipientSchema>;

export const startConversationOutputSchema = z.object({
  conversationId: z.string(),
  /** `REQUEST`: istek gitti, `DIRECT`: sohbet açıldı (randevulu ikili), `EXISTING`: var olan sohbete yazıldı. */
  mode: z.enum(['REQUEST', 'DIRECT', 'EXISTING']),
});
export type StartConversationOutput = z.infer<typeof startConversationOutputSchema>;

export const sendMessageOutputSchema = z.object({ message: messageItemSchema });
export type SendMessageOutput = z.infer<typeof sendMessageOutputSchema>;

export const respondMessageRequestOutputSchema = z.object({
  conversationId: z.string(),
  status: z.enum(['ACCEPTED', 'DECLINED']),
});
export type RespondMessageRequestOutput = z.infer<typeof respondMessageRequestOutputSchema>;

export const messageUnreadSchema = z.object({
  /** Okunmamış mesajlar + karar bekleyen gelen istekler (üst sınırlı). */
  unread: z.number().int().min(0),
});
export type MessageUnread = z.infer<typeof messageUnreadSchema>;

export const blockedUsersSchema = z.object({
  blocks: z.array(z.object({ userId: z.string(), name: z.string() })),
});
export type BlockedUsers = z.infer<typeof blockedUsersSchema>;

export const messageSettingsSchema = z.object({
  requestsOpen: z.boolean(),
  blocks: blockedUsersSchema.shape.blocks,
});
export type MessageSettings = z.infer<typeof messageSettingsSchema>;

// ---------------------------------------------------------------------------------------------
// Yönetim: şikâyet edilen mesaj kuyruğu
// ---------------------------------------------------------------------------------------------

export const listMessageReportsSchema = z
  .object({ cursor: idTextSchema(INVALID).optional() })
  .strict();
export type ListMessageReportsInput = z.infer<typeof listMessageReportsSchema>;

export const resolveMessageReportSchema = z
  .object({
    reportId: idSchema,
    /** `REMOVE`: mesaj kaldırılır (içerik silinir) ve şikâyet RESOLVED olur; `DISMISS`: mesaj yerinde kalır. */
    decision: z.enum(['REMOVE', 'DISMISS'], { error: INVALID }),
    reason: userTextSchema(3, 1000, INVALID),
  })
  .strict();
export type ResolveMessageReportInput = z.infer<typeof resolveMessageReportSchema>;

/** Yönetici yalnız şikâyet edilen mesajı (şikâyet anındaki kopya), gönderenin adını ve şikâyet gerekçesini görür. */
export const messageReportItemSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  reason: z.string(),
  snapshot: z.string(),
  senderId: z.string(),
  senderName: z.string(),
  /** Mesaj sonradan silindi mi (kopya yine de gösterilir). */
  messageDeleted: z.boolean(),
  /** Aynı gönderenin bu kapsamdaki açık şikâyet sayısı. */
  openAboutSender: z.number().int().min(1),
});
export type MessageReportItem = z.infer<typeof messageReportItemSchema>;

export const messageReportPageSchema = z.object({
  items: z.array(messageReportItemSchema),
  nextCursor: z.string().nullable(),
});
export type MessageReportPage = z.infer<typeof messageReportPageSchema>;

export const resolveMessageReportOutputSchema = z.object({
  reportId: z.string(),
  status: z.enum(['RESOLVED', 'DISMISSED']),
});
export type ResolveMessageReportOutput = z.infer<typeof resolveMessageReportOutputSchema>;

// ---------------------------------------------------------------------------------------------
// Eylem → olası hata kodları
// ---------------------------------------------------------------------------------------------

const authErrors = [
  'AUTH_UNAUTHENTICATED',
  'AUTH_ACCOUNT_SUSPENDED',
  'AUTH_NOT_VERIFIED',
  'AUTH_FORBIDDEN',
] as const;

export const MESSAGING_ACTION_ERRORS = {
  startConversation: [
    ...authErrors,
    'VALIDATION_INVALID',
    'MESSAGE_SELF',
    'MESSAGE_RECIPIENT_UNAVAILABLE',
    'MESSAGE_REQUEST_PENDING',
    'MESSAGE_REQUEST_LIMIT',
    'MESSAGE_DAILY_LIMIT',
    'RATE_LIMITED',
  ],
  sendMessage: [
    ...authErrors,
    'VALIDATION_INVALID',
    'RESOURCE_NOT_FOUND',
    'MESSAGE_RECIPIENT_UNAVAILABLE',
    'MESSAGE_REQUEST_PENDING',
    'MESSAGE_DAILY_LIMIT',
    'RATE_LIMITED',
  ],
  respondMessageRequest: [
    ...authErrors,
    'VALIDATION_INVALID',
    'RESOURCE_NOT_FOUND',
    'MESSAGE_REQUEST_NOT_PENDING',
    'MESSAGE_RECIPIENT_UNAVAILABLE',
  ],
  deleteMessage: [...authErrors, 'VALIDATION_INVALID', 'RESOURCE_NOT_FOUND'],
  markConversationRead: [...authErrors, 'VALIDATION_INVALID', 'RESOURCE_NOT_FOUND'],
  listConversations: [...authErrors],
  getConversation: [...authErrors, 'VALIDATION_INVALID', 'RESOURCE_NOT_FOUND'],
  getMessageTarget: [...authErrors, 'VALIDATION_INVALID'],
  blockUser: [...authErrors, 'VALIDATION_INVALID', 'MESSAGE_SELF', 'RESOURCE_NOT_FOUND'],
  unblockUser: [...authErrors, 'VALIDATION_INVALID'],
  getMessageSettings: [...authErrors],
  setMessageRequestsOpen: [...authErrors, 'VALIDATION_INVALID'],
  reportMessage: [
    ...authErrors,
    'VALIDATION_INVALID',
    'RESOURCE_NOT_FOUND',
    'REPORT_ALREADY_OPEN',
    'RATE_LIMITED',
  ],
} as const satisfies Record<string, readonly ErrorCode[]>;
