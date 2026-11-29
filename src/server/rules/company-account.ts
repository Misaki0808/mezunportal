import { emailSchema } from '@/contracts/auth';

/** Genel posta sağlayıcıları ve üniversitenin kendi giriş alan adları firma başvurusunda kullanılmaz. */
export const COMPANY_BLOCKED_EMAIL_DOMAINS = [
  'gmail.com',
  'googlemail.com',
  'hotmail.com',
  'hotmail.com.tr',
  'outlook.com',
  'outlook.com.tr',
  'live.com',
  'live.com.tr',
  'yahoo.com',
  'yahoo.com.tr',
  'icloud.com',
  'me.com',
  'mac.com',
  'yandex.com',
  'yandex.com.tr',
  'yandex.ru',
  'mail.ru',
  'proton.me',
  'protonmail.com',
  'istanbul.edu.tr',
  'ogr.iu.edu.tr',
] as const;

export function isCorporateEmail(email: string): boolean {
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return false;
  const domain = parsed.data.slice(parsed.data.lastIndexOf('@') + 1);
  return !COMPANY_BLOCKED_EMAIL_DOMAINS.some(
    (blocked) => domain === blocked || domain.endsWith(`.${blocked}`),
  );
}
