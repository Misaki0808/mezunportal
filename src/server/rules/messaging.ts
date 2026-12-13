import { MESSAGE_REQUEST_COOLDOWN_DAYS } from '@/contracts/messaging';

/**
 * Mesajlaşma kuralları (kart 582; saf, veritabanı ve ağ yok).
 *
 * Servis olguları toplar, karar burada verilir: tablo-güdümlü test her durumu sınar.
 */

/** Aynı iki kişi için tek, sıralı anahtar: `küçük:büyük` kimlik. */
export function pairKeyOf(a: string, b: string): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

const DAY_MS = 86_400_000;

/** Reddedilen isteğin sahibi bu andan önce aynı kişiye yeniden istek atamaz. */
export function requestCooldownEndsAt(decidedAt: Date): Date {
  return new Date(decidedAt.getTime() + MESSAGE_REQUEST_COOLDOWN_DAYS * DAY_MS);
}

export type ConversationFacts = {
  status: 'REQUESTED' | 'ACCEPTED' | 'DECLINED';
  /** Konuşmayı başlatan ben miyim. */
  initiatedByMe: boolean;
  decidedAt: Date | null;
};

export type StartFacts = {
  existing: ConversationFacts | null;
  /** Aralarında onaylanmış ya da gerçekleşmiş randevu var. */
  appointment: boolean;
  /** Alıcı "mesaj isteği al"ı açık tuttu mu. */
  recipientAcceptsRequests: boolean;
  now: Date;
};

/**
 * İlk mesaj ya da "Mesaj gönder" kararı (engel ve erişilemezlik servisçe önce elenir).
 *
 *  - `CREATE_DIRECT`: randevulu ikili, istek gerekmeden sohbet.
 *  - `CREATE_REQUEST`: yeni mesaj isteği (alıcı istek kabul ediyorsa).
 *  - `APPEND`: açık sohbete mesaj.
 *  - `ACCEPT_AND_APPEND`: karşı tarafın bekleyen isteği var; yazmak kabul sayılır.
 *  - `PROMOTE_AND_APPEND`: bekleyen/reddedilmiş istek var ama randevulu ikili: sohbet açılır.
 *  - `REOPEN_REQUEST`: reddedilmiş konuşmada yeni istek (bekleme süresi dolmuş ya da karşı taraf reddetmişti).
 *  - `PENDING`: yanıt bekleyen (ya da bekleme süresi dolmamış, gönderene aynı görünen) istek var.
 *  - `UNAVAILABLE`: alıcı istek almıyor.
 */
export type StartDecision =
  | 'CREATE_DIRECT'
  | 'CREATE_REQUEST'
  | 'APPEND'
  | 'ACCEPT_AND_APPEND'
  | 'PROMOTE_AND_APPEND'
  | 'REOPEN_REQUEST'
  | 'PENDING'
  | 'UNAVAILABLE';

export function decideStart(facts: StartFacts): StartDecision {
  const { existing, appointment, recipientAcceptsRequests, now } = facts;
  if (!existing) {
    if (appointment) return 'CREATE_DIRECT';
    return recipientAcceptsRequests ? 'CREATE_REQUEST' : 'UNAVAILABLE';
  }
  if (existing.status === 'ACCEPTED') return 'APPEND';
  if (appointment) return 'PROMOTE_AND_APPEND';
  if (existing.status === 'REQUESTED')
    return existing.initiatedByMe ? 'PENDING' : 'ACCEPT_AND_APPEND';
  // DECLINED
  if (existing.initiatedByMe) {
    if (!existing.decidedAt || requestCooldownEndsAt(existing.decidedAt) > now)
      return 'UNAVAILABLE';
  }
  return recipientAcceptsRequests ? 'REOPEN_REQUEST' : 'UNAVAILABLE';
}

/** Sohbet açıkken var olan konuşmaya yazma kararı (`sendMessage`). */
export type SendDecision =
  'APPEND' | 'ACCEPT_AND_APPEND' | 'PROMOTE_AND_APPEND' | 'PENDING' | 'NOT_FOUND' | 'UNAVAILABLE';

export function decideSend(input: {
  status: ConversationFacts['status'];
  initiatedByMe: boolean;
  appointment: boolean;
}): SendDecision {
  if (input.status === 'ACCEPTED') return 'APPEND';
  if (input.appointment) return 'PROMOTE_AND_APPEND';
  if (input.status === 'REQUESTED') return input.initiatedByMe ? 'PENDING' : 'ACCEPT_AND_APPEND';
  // DECLINED: reddeden için sohbet görünmez, gönderen için "beklemede"dir.
  return input.initiatedByMe ? 'UNAVAILABLE' : 'NOT_FOUND';
}

/** Konuşmanın bu kişiye görünümü; reddeden alıcı için `null` (sohbet ondan gizlenir). */
export function viewOf(
  conversation: Pick<ConversationFacts, 'status' | 'initiatedByMe'>,
): 'INCOMING_REQUEST' | 'OUTGOING_PENDING' | 'ACTIVE' | null {
  if (conversation.status === 'ACCEPTED') return 'ACTIVE';
  if (conversation.initiatedByMe) return 'OUTGOING_PENDING';
  return conversation.status === 'REQUESTED' ? 'INCOMING_REQUEST' : null;
}

/** Okunmamış mesaj hatırlatması (e-posta): mesaj en az bu kadar beklemiş olmalı. */
export const MESSAGE_REMINDER_AFTER_MS = 60 * 60_000;
/** Aynı kişiye iki hatırlatma arasındaki en kısa süre. */
export const MESSAGE_REMINDER_INTERVAL_MS = DAY_MS;

/** Kişinin sayılan son hatırlatmasından (kuyruğa alınma ya da gönderilme anı) bu yana süre doldu mu. */
export function messageReminderDue(last: Date | null, now: Date): boolean {
  return !last || now.getTime() - last.getTime() >= MESSAGE_REMINDER_INTERVAL_MS;
}
