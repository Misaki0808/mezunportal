import { describe, expect, it } from 'vitest';

import {
  MESSAGE_REMINDER_INTERVAL_MS,
  messageReminderDue,
  decideSend,
  decideStart,
  pairKeyOf,
  requestCooldownEndsAt,
  viewOf,
  type ConversationFacts,
  type StartDecision,
} from './messaging';

const NOW = new Date('2026-11-28T10:00:00Z');
const DAY = 86_400_000;

describe('pairKeyOf', () => {
  it('sıradan bağımsız, aynı ikili için tek anahtar', () => {
    expect(pairKeyOf('b', 'a')).toBe('a:b');
    expect(pairKeyOf('a', 'b')).toBe('a:b');
  });
});

describe('requestCooldownEndsAt', () => {
  it('karar anından 30 gün sonradır', () => {
    expect(requestCooldownEndsAt(NOW).getTime() - NOW.getTime()).toBe(30 * DAY);
  });
});

const conv = (
  status: ConversationFacts['status'],
  initiatedByMe: boolean,
  decidedAgoDays: number | null = null,
): ConversationFacts => ({
  status,
  initiatedByMe,
  decidedAt: decidedAgoDays === null ? null : new Date(NOW.getTime() - decidedAgoDays * DAY),
});

describe('decideStart', () => {
  const cases: [string, Parameters<typeof decideStart>[0], StartDecision][] = [
    [
      'sohbet yok, istek açık: istek',
      { existing: null, appointment: false, recipientAcceptsRequests: true, now: NOW },
      'CREATE_REQUEST',
    ],
    [
      'sohbet yok, istek kapalı: erişilemez',
      { existing: null, appointment: false, recipientAcceptsRequests: false, now: NOW },
      'UNAVAILABLE',
    ],
    [
      'randevulu ikili: istek kapalı olsa da doğrudan sohbet',
      { existing: null, appointment: true, recipientAcceptsRequests: false, now: NOW },
      'CREATE_DIRECT',
    ],
    [
      'açık sohbet: mesaj eklenir',
      {
        existing: conv('ACCEPTED', true),
        appointment: false,
        recipientAcceptsRequests: false,
        now: NOW,
      },
      'APPEND',
    ],
    [
      'kendi bekleyen isteğim: ikinci mesaj yok',
      {
        existing: conv('REQUESTED', true),
        appointment: false,
        recipientAcceptsRequests: true,
        now: NOW,
      },
      'PENDING',
    ],
    [
      'karşı tarafın bekleyen isteği: yazmak kabul sayılır',
      {
        existing: conv('REQUESTED', false),
        appointment: false,
        recipientAcceptsRequests: false,
        now: NOW,
      },
      'ACCEPT_AND_APPEND',
    ],
    [
      'bekleyen istek ama randevulu ikili: sohbet açılır',
      {
        existing: conv('REQUESTED', true),
        appointment: true,
        recipientAcceptsRequests: true,
        now: NOW,
      },
      'PROMOTE_AND_APPEND',
    ],
    [
      'reddedilen istek 29 gün önce: genel erişilemezlik',
      {
        existing: conv('DECLINED', true, 29),
        appointment: false,
        recipientAcceptsRequests: true,
        now: NOW,
      },
      'UNAVAILABLE',
    ],
    [
      'reddedilen istek tam 30 gün önce: yeniden istek',
      {
        existing: conv('DECLINED', true, 30),
        appointment: false,
        recipientAcceptsRequests: true,
        now: NOW,
      },
      'REOPEN_REQUEST',
    ],
    [
      'reddedilen istek 31 gün önce ama alıcı artık istek almıyor',
      {
        existing: conv('DECLINED', true, 31),
        appointment: false,
        recipientAcceptsRequests: false,
        now: NOW,
      },
      'UNAVAILABLE',
    ],
    [
      'reddedilmiş ama randevulu ikili: sohbet açılır',
      {
        existing: conv('DECLINED', true, 1),
        appointment: true,
        recipientAcceptsRequests: false,
        now: NOW,
      },
      'PROMOTE_AND_APPEND',
    ],
    [
      'ben reddetmiştim, şimdi ben yazıyorum: benim yeni isteğim',
      {
        existing: conv('DECLINED', false, 2),
        appointment: false,
        recipientAcceptsRequests: true,
        now: NOW,
      },
      'REOPEN_REQUEST',
    ],
  ];
  it.each(cases)('%s', (_name, facts, expected) => {
    expect(decideStart(facts)).toBe(expected);
  });
});

describe('decideSend', () => {
  it.each([
    ['ACCEPTED', true, false, 'APPEND'],
    ['ACCEPTED', false, true, 'APPEND'],
    ['REQUESTED', true, false, 'PENDING'],
    ['REQUESTED', false, false, 'ACCEPT_AND_APPEND'],
    ['REQUESTED', true, true, 'PROMOTE_AND_APPEND'],
    ['DECLINED', true, false, 'UNAVAILABLE'],
    ['DECLINED', false, false, 'NOT_FOUND'],
    ['DECLINED', false, true, 'PROMOTE_AND_APPEND'],
  ] as const)(
    '%s, benim isteğim=%s, randevu=%s → %s',
    (status, initiatedByMe, appointment, expected) => {
      expect(decideSend({ status, initiatedByMe, appointment })).toBe(expected);
    },
  );
});

describe('viewOf', () => {
  it('açık sohbet, gelen istek, giden bekleyen ve gizli durumlar', () => {
    expect(viewOf({ status: 'ACCEPTED', initiatedByMe: false })).toBe('ACTIVE');
    expect(viewOf({ status: 'REQUESTED', initiatedByMe: false })).toBe('INCOMING_REQUEST');
    expect(viewOf({ status: 'REQUESTED', initiatedByMe: true })).toBe('OUTGOING_PENDING');
    // Reddedilen istek gönderene "beklemede" görünür; reddeden alıcıdan gizlenir.
    expect(viewOf({ status: 'DECLINED', initiatedByMe: true })).toBe('OUTGOING_PENDING');
    expect(viewOf({ status: 'DECLINED', initiatedByMe: false })).toBeNull();
  });
});

describe('messageReminderDue', () => {
  const now = new Date('2030-01-02T00:00:00Z');
  const before = (ms: number) => new Date(now.getTime() - ms);
  it('hiç gönderilmemişse ya da tam 24 saat dolmuşsa gönderilir', () => {
    expect(MESSAGE_REMINDER_INTERVAL_MS).toBe(86_400_000);
    expect(messageReminderDue(null, now)).toBe(true);
    expect(messageReminderDue(before(86_400_000 - 1), now)).toBe(false);
    expect(messageReminderDue(before(86_400_000), now)).toBe(true);
  });
});
