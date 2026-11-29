'use client';
import { useTranslations } from 'next-intl';
import { jobPostingSectionOf, type JobPostingCard } from '@/contracts/job-postings';

/**
 * Bölümün kimliği ve kaynağı (kart 580):
 *  - KİŞİSEL ilan ("Kişisel ilan · Mezun"): ilan kişiye aittir, başvuru iletişim talebiyle gider. Yalnız rol yazılır; kişinin adı yoktur
 *    (okuyucu çıktısında yazar adı bulunmaz, D7: ad ancak talep onaylanınca açılır).
 *  - DIŞARIDAN ilan: kaynak alan adı ("Kaynak: alan adı"); paylaşan öğrenciyse önünde "Bir öğrenci paylaştı" (#269).
 */
export function SharedBy({
  posting,
  className,
  stacked = false,
}: {
  posting: Pick<JobPostingCard, 'authorKind' | 'sourceHost' | 'applyMethod'>;
  className?: string;
  /** Ayrıntıda iki satır: alan adı satır sonunda ortadan bölünmesin. Kartta tek satır. */
  stacked?: boolean;
}) {
  const t = useTranslations('jobs');
  if (jobPostingSectionOf(posting.applyMethod) === 'PERSONAL')
    return (
      <p className={className} data-shared-by="personal">
        {t('personalCard', { role: t(`authorKinds.${posting.authorKind}`) })}
      </p>
    );
  const source = posting.sourceHost ? t('sharedSource', { host: posting.sourceHost }) : null;
  const student = posting.authorKind === 'STUDENT';
  if (!student && !source) return null;
  return (
    <p className={className} data-shared-by={student ? 'student' : 'external'}>
      {student && <span className={stacked ? 'block' : undefined}>{t('sharedByStudent')}</span>}
      {source &&
        (stacked ? (
          <span className="block break-words">{source}</span>
        ) : (
          <>
            {student && ' · '}
            <span className="break-words">{source}</span>
          </>
        ))}
    </p>
  );
}
