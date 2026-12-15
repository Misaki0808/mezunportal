import { describe, expect, it } from 'vitest';

import { ConversationStatus } from '@/generated/prisma/enums';
import { ERROR_CODES } from '@/lib/errors';

import {
  CONVERSATION_VIEWS,
  MESSAGE_DAILY_LIMIT,
  MESSAGE_MAX_LENGTH,
  MESSAGE_POLL_INTERVAL_MS,
  MESSAGE_REQUEST_COOLDOWN_DAYS,
  MESSAGE_REQUEST_DAILY_LIMIT,
  MESSAGE_REQUEST_MAX_LENGTH,
  MESSAGING_ACTION_ERRORS,
  blockUserSchema,
  conversationQuerySchema,
  deleteMessageSchema,
  markConversationReadSchema,
  messageItemSchema,
  messageRecipientQuerySchema,
  reportMessageSchema,
  resolveMessageReportSchema,
  respondMessageRequestSchema,
  sendMessageSchema,
  setMessageRequestsOpenSchema,
  startConversationSchema,
} from './messaging';

it('silme imleci tam tarih ve pozitif sıra ister; mesaj imlecinden bağımsızdır', () => {
  const base = { conversationId: 'c', after: 200 };
  expect(
    conversationQuerySchema.safeParse({
      ...base,
      deletedAfter: { at: '2030-06-20T09:00:00.000Z', position: 1 },
    }).success,
  ).toBe(true);
  for (const deletedAfter of [
    { at: 'yanlış', position: 1 },
    { at: '2030-06-20T09:00:00.000Z', position: 0 },
    { position: 1 },
  ])
    expect(conversationQuerySchema.safeParse({ ...base, deletedAfter }).success).toBe(false);
});

describe('mesajlaşma sabitleri (kart 582 kararları)', () => {
  it('sınırlar karttaki değerlerdir', () => {
    expect(MESSAGE_REQUEST_MAX_LENGTH).toBe(500);
    expect(MESSAGE_MAX_LENGTH).toBe(2000);
    expect(MESSAGE_REQUEST_COOLDOWN_DAYS).toBe(30);
    expect(MESSAGE_REQUEST_DAILY_LIMIT).toBe(10);
    expect(MESSAGE_DAILY_LIMIT).toBe(300);
  });

  it('yenileme aralığı 10–15 saniye arasındadır', () => {
    expect(MESSAGE_POLL_INTERVAL_MS).toBe(3_000);
  });

  it('konuşma durumları şemadakiyle aynıdır; görünümler üç tanedir', () => {
    expect(Object.values(ConversationStatus).sort()).toEqual(['ACCEPTED', 'DECLINED', 'REQUESTED']);
    expect([...CONVERSATION_VIEWS]).toEqual(['INCOMING_REQUEST', 'OUTGOING_PENDING', 'ACTIVE']);
    // "Reddedildi" görünümü yoktur: gönderen reddi öğrenmez.
    expect(CONVERSATION_VIEWS.join(' ')).not.toMatch(/DECLINED/);
  });
});

describe('girdiler', () => {
  it('ilk mesaj ve mesaj: boş ve 2000 karakteri aşan reddedilir, fazladan alan reddedilir', () => {
    expect(startConversationSchema.safeParse({ targetUserId: 'u1', body: 'Merhaba' }).success).toBe(
      true,
    );
    expect(startConversationSchema.safeParse({ targetUserId: 'u1', body: '   ' }).success).toBe(
      false,
    );
    expect(
      sendMessageSchema.safeParse({ conversationId: 'c1', body: 'x'.repeat(MESSAGE_MAX_LENGTH) })
        .success,
    ).toBe(true);
    expect(
      sendMessageSchema.safeParse({
        conversationId: 'c1',
        body: 'x'.repeat(MESSAGE_MAX_LENGTH + 1),
      }).success,
    ).toBe(false);
    // İstemci gönderici kimliği ya da durum veremez.
    expect(
      sendMessageSchema.safeParse({ conversationId: 'c1', body: 'a', senderId: 'u9' }).success,
    ).toBe(false);
    expect(
      startConversationSchema.safeParse({ targetUserId: 'u1', body: 'a', status: 'ACCEPTED' })
        .success,
    ).toBe(false);
  });

  it('karar yalnız ACCEPT ya da DECLINE olur', () => {
    for (const decision of ['ACCEPT', 'DECLINE'])
      expect(
        respondMessageRequestSchema.safeParse({ conversationId: 'c1', decision }).success,
      ).toBe(true);
    expect(
      respondMessageRequestSchema.safeParse({ conversationId: 'c1', decision: 'BLOCK' }).success,
    ).toBe(false);
  });

  it('okundu sırası tam sayı ve ≥ 0; after isteğe bağlı, tam sayı ve ≥ 0', () => {
    for (const upTo of [-1, 1.5, '3'])
      expect(markConversationReadSchema.safeParse({ conversationId: 'c1', upTo }).success).toBe(
        false,
      );
    expect(markConversationReadSchema.safeParse({ conversationId: 'c1', upTo: 0 }).success).toBe(
      true,
    );
    expect(conversationQuerySchema.safeParse({ conversationId: 'c1' }).success).toBe(true);
    expect(conversationQuerySchema.safeParse({ conversationId: 'c1', after: 4 }).success).toBe(
      true,
    );
    for (const after of [-1, 0.5, Number.NaN, '4'])
      expect(conversationQuerySchema.safeParse({ conversationId: 'c1', after }).success).toBe(
        false,
      );
  });

  it('şikâyet gerekçesi 3–1000 karakter; yönetici kararı REMOVE ya da DISMISS ve gerekçelidir', () => {
    expect(reportMessageSchema.safeParse({ messageId: 'm1', reason: 'xx' }).success).toBe(false);
    expect(reportMessageSchema.safeParse({ messageId: 'm1', reason: 'Taciz' }).success).toBe(true);
    expect(
      reportMessageSchema.safeParse({ messageId: 'm1', reason: 'x'.repeat(1001) }).success,
    ).toBe(false);
    expect(
      resolveMessageReportSchema.safeParse({ reportId: 'r1', decision: 'REMOVE', reason: 'İhlal' })
        .success,
    ).toBe(true);
    expect(
      resolveMessageReportSchema.safeParse({ reportId: 'r1', decision: 'BAN', reason: 'İhlal' })
        .success,
    ).toBe(false);
    expect(
      resolveMessageReportSchema.safeParse({ reportId: 'r1', decision: 'DISMISS', reason: 'a' })
        .success,
    ).toBe(false);
  });

  it('diğer girdiler kimlik/bayrak şeklini zorlar', () => {
    expect(deleteMessageSchema.safeParse({ messageId: 'm1' }).success).toBe(true);
    expect(deleteMessageSchema.safeParse({}).success).toBe(false);
    expect(blockUserSchema.safeParse({ userId: 'u1' }).success).toBe(true);
    expect(blockUserSchema.safeParse({ userId: 'u1', extra: 1 }).success).toBe(false);
    expect(setMessageRequestsOpenSchema.safeParse({ open: false }).success).toBe(true);
    expect(setMessageRequestsOpenSchema.safeParse({ open: 'false' }).success).toBe(false);
  });
});

describe('çıktılar', () => {
  it('mesaj öğesi gönderici kimliği taşımaz', () => {
    const parsed = messageItemSchema.parse({
      id: 'm1',
      position: 1,
      mine: false,
      body: 'Merhaba',
      deleted: false,
      senderRemoved: false,
      createdAt: '2030-06-17T06:00:00.000Z',
      senderId: 'u-gizli',
    });
    expect(Object.keys(parsed)).not.toContain('senderId');
  });
});

describe('eylem hata kodları', () => {
  it('listelenen her kod kayıtlıdır; gönderim eylemleri genel erişilemez kodunu ve günlük sınırı bildirir', () => {
    const known = new Set<string>(ERROR_CODES);
    for (const code of Object.values(MESSAGING_ACTION_ERRORS).flat())
      expect(known.has(code)).toBe(true);
    for (const action of ['startConversation', 'sendMessage'] as const)
      expect(MESSAGING_ACTION_ERRORS[action]).toContain('MESSAGE_RECIPIENT_UNAVAILABLE');
    expect(MESSAGING_ACTION_ERRORS.startConversation).toContain('MESSAGE_REQUEST_LIMIT');
    expect(MESSAGING_ACTION_ERRORS.sendMessage).toContain('MESSAGE_DAILY_LIMIT');
  });
});

it('mesaj sınırı NFC ve Unicode kod noktasıyla tutarlı, emoji iki karakter sayılmaz', () => {
  expect(
    sendMessageSchema.safeParse({ conversationId: 'c', body: '🙂'.repeat(2000) }).success,
  ).toBe(true);
  expect(
    sendMessageSchema.safeParse({ conversationId: 'c', body: '🙂'.repeat(2001) }).success,
  ).toBe(false);
});

it('kişi araması bir karakterlik ve tek karaktere kırpılan girişleri reddeder', () => {
  expect(messageRecipientQuerySchema.safeParse('A').success).toBe(false);
  expect(messageRecipientQuerySchema.safeParse(' İ ').success).toBe(false);
  expect(messageRecipientQuerySchema.safeParse('İl').success).toBe(true);
});
