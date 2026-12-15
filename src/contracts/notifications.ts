import { idTextSchema } from '@/lib/id-text';
import { z } from 'zod';

/** P1-12: hesap/güvenlik bildirimleri kapatılamaz; geri kalan türler varsayılan açıktır. */
export const NOTIFICATION_TYPES = [
  'ACCOUNT_SECURITY',
  'GRADUATION_DECISION',
  'EXPERIENCE_MODERATION',
  'CONTACT_REQUEST',
  'CV_INVITATION',
  'CV_REVIEW',
  'PROFILE_FRESHNESS',
  'ALUMNI_STILL_THERE',
  'STUDENT_EMAIL_MIGRATION',
  'APPOINTMENT',
  'FAQ',
  'JOB_POSTING',
  'REFERRAL',
  'JOB_MATCH',
  'JOB_POSTING_INTEREST',
  'APPLICATION_WINDOW',
  'MONTHLY_DIGEST',
  'MESSAGE_REQUEST',
  'MESSAGE_REMINDER',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
/**
 * `defaultEnabled`: kişi hiç seçim yapmadıysa (kayıt yok) tür açık mı? Yalnız `JOB_MATCH` varsayılan KAPALIDIR (kart 664):
 * profil etiketine uyan her yeni ilan geniş kitleye gider; kişi açıkça isterse açar. Kayıtlı tercih her zaman önceliklidir.
 */
export const NOTIFICATION_CATALOG = {
  ACCOUNT_SECURITY: { mandatory: true, defaultEnabled: true },
  GRADUATION_DECISION: { mandatory: false, defaultEnabled: true },
  EXPERIENCE_MODERATION: { mandatory: false, defaultEnabled: true },
  CONTACT_REQUEST: { mandatory: false, defaultEnabled: true },
  CV_INVITATION: { mandatory: false, defaultEnabled: true },
  CV_REVIEW: { mandatory: false, defaultEnabled: true },
  PROFILE_FRESHNESS: { mandatory: false, defaultEnabled: true },
  ALUMNI_STILL_THERE: { mandatory: false, defaultEnabled: true },
  STUDENT_EMAIL_MIGRATION: { mandatory: false, defaultEnabled: true },
  APPOINTMENT: { mandatory: false, defaultEnabled: true },
  FAQ: { mandatory: false, defaultEnabled: true },
  JOB_POSTING: { mandatory: false, defaultEnabled: true },
  REFERRAL: { mandatory: false, defaultEnabled: true },
  JOB_MATCH: { mandatory: false, defaultEnabled: false },
  JOB_POSTING_INTEREST: { mandatory: false, defaultEnabled: true },
  APPLICATION_WINDOW: { mandatory: false, defaultEnabled: true },
  MONTHLY_DIGEST: { mandatory: false, defaultEnabled: true },
  MESSAGE_REQUEST: { mandatory: false, defaultEnabled: true },
  MESSAGE_REMINDER: { mandatory: false, defaultEnabled: true },
} as const satisfies Record<NotificationType, { mandatory: boolean; defaultEnabled: boolean }>;

/** Bir tür şu an açık mı: zorunlu tür hep açık, kayıtlı seçim varsa o, yoksa türün varsayılanı. */
export function notificationEnabled(type: NotificationType, stored?: boolean | null): boolean {
  const entry = NOTIFICATION_CATALOG[type];
  return entry.mandatory || (stored ?? entry.defaultEnabled);
}

/**
 * Tercih ekranındaki gruplar (kart 664): kişinin kendi anlayışıyla, ilgili türler bir arada. Her tür tam bir grupta yer alır
 * (`notifications.test.ts` bunu korur); grup başlıkları `notifications.groups.<id>` altındadır.
 */
export const NOTIFICATION_GROUPS = [
  { id: 'mentoring', types: ['APPOINTMENT', 'CV_REVIEW', 'FAQ', 'REFERRAL'] },
  { id: 'messages', types: ['MESSAGE_REQUEST', 'MESSAGE_REMINDER', 'CONTACT_REQUEST'] },
  {
    id: 'jobs',
    types: [
      'JOB_POSTING_INTEREST',
      'JOB_MATCH',
      'APPLICATION_WINDOW',
      'JOB_POSTING',
      'MONTHLY_DIGEST',
    ],
  },
  {
    id: 'profile',
    types: [
      'EXPERIENCE_MODERATION',
      'CV_INVITATION',
      'PROFILE_FRESHNESS',
      'ALUMNI_STILL_THERE',
      'STUDENT_EMAIL_MIGRATION',
      'GRADUATION_DECISION',
    ],
  },
  { id: 'security', types: ['ACCOUNT_SECURITY'] },
] as const satisfies readonly { id: string; types: readonly NotificationType[] }[];

export const notificationPreferenceSchema = z
  .object({
    type: z.enum(NOTIFICATION_TYPES),
    enabled: z.boolean(),
    mandatory: z.boolean(),
  })
  .strict();
export const notificationPreferencesSchema = z
  .object({ items: z.array(notificationPreferenceSchema) })
  .strict();
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;
export const setNotificationPreferencesSchema = z
  .object({
    items: z
      .array(z.object({ type: z.enum(NOTIFICATION_TYPES), enabled: z.boolean() }).strict())
      .min(1)
      .max(NOTIFICATION_TYPES.length),
  })
  .strict()
  .refine(({ items }) => new Set(items.map((item) => item.type)).size === items.length, {
    error: 'VALIDATION_INVALID',
  })
  .refine(
    ({ items }) =>
      items.every((item) => !NOTIFICATION_CATALOG[item.type].mandatory || item.enabled),
    { error: 'VALIDATION_INVALID' },
  );
export type SetNotificationPreferencesInput = z.input<typeof setNotificationPreferencesSchema>;

/**
 * Ekranda değişen anahtarlar (kart 676): kayıt yalnız bunlarla yazılır. Dokunulmayan tür sunucuda kayıtsız kalır ve
 * varsayılanıyla yürür; hepsini göndermek kaydı olmayan "Sana uyan yeni ilanlar"ı kapalı olarak yazıp aylık özetten
 * ilanları düşürürdü. Zorunlu tür değişmez, gönderilmez.
 */
export function changedNotificationPreferences(
  current: readonly { type: NotificationType; enabled: boolean; mandatory: boolean }[],
  saved: readonly { type: NotificationType; enabled: boolean }[],
): { type: NotificationType; enabled: boolean }[] {
  const before = new Map(saved.map((item) => [item.type, item.enabled]));
  return current
    .filter((item) => !item.mandatory && item.enabled !== before.get(item.type))
    .map(({ type, enabled }) => ({ type, enabled }));
}

/** Aynı gönderinin iki bağlantısı tek kayıtla yarışır; birinci sonuçtan sonra ikisi de kullanılamaz. */
export const STILL_THERE_CHOICES = ['YES', 'NO'] as const;
export type StillThereChoice = (typeof STILL_THERE_CHOICES)[number];
export const stillThereInputSchema = z
  .object({ token: idTextSchema('VALIDATION_INVALID', 512), choice: z.enum(STILL_THERE_CHOICES) })
  .strict();
export type StillThereInput = z.input<typeof stillThereInputSchema>;
export const stillThereOutputSchema = z.object({ choice: z.enum(STILL_THERE_CHOICES) }).strict();
export type StillThereOutput = z.infer<typeof stillThereOutputSchema>;
