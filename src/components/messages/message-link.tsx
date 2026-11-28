import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { buttonClasses } from '@/components/ui';

/**
 * "Mesaj gönder" girişi (kart 582): profil ve randevu sayfalarında. Görünürlüğü çağıran sunucu verir (`getMessageTarget`):
 * kapalı ya da erişilemeyen kişide çizilmez. Bağlantı hedefi yalnız kimliktir; yazma ekranı yetkiyi ve modu yeniden hesaplar.
 */
export function MessageLink({
  userId,
  name,
  variant = 'secondary',
}: {
  userId: string;
  name: string;
  variant?: 'primary' | 'secondary';
}) {
  const t = useTranslations('messaging.entry');
  return (
    <Link
      href={`/mesajlar/yeni?kime=${encodeURIComponent(userId)}`}
      className={buttonClasses({ variant })}
      aria-label={t('sendTo', { name })}
    >
      {t('send')}
    </Link>
  );
}
