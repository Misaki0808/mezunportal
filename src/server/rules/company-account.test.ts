import { describe, expect, it } from 'vitest';
import { COMPANY_BLOCKED_EMAIL_DOMAINS, isCorporateEmail } from './company-account';

describe('firma kurumsal e-posta kapısı', () => {
  it.each(COMPANY_BLOCKED_EMAIL_DOMAINS)('%s ve alt alan adını reddeder', (domain) => {
    expect(isCorporateEmail(`isim@${domain}`)).toBe(false);
    expect(isCorporateEmail(`isim@sub.${domain.toUpperCase()}`)).toBe(false);
  });
  it('geçerli kurumsal alan adını kabul eder, benzer alan adını yanlışlıkla engellemez', () => {
    expect(isCorporateEmail('  kisi@ornek-firma.com  ')).toBe(true);
    expect(isCorporateEmail('isim@gmail.com.example')).toBe(true);
    expect(isCorporateEmail('bozuk')).toBe(false);
    expect(isCorporateEmail('isim@örnek.com')).toBe(false);
  });
});
