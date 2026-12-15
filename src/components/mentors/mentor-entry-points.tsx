'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import type { ReactNode } from 'react';

import type { MentorEntryPoints as EntryPoints } from '@/contracts/mentor-directory';
import { shortDayLabel, timeLabel } from '@/components/appointments/time';
import { buttonClasses } from '@/components/ui';
import { bookingHref } from '@/lib/booking-link';
import { withReturnPath } from '@/lib/return-path';
import { ReviewRequestEntry } from '@/components/cv-review/request-entry';
import type { CvReviewAvailability } from '@/contracts/cv-review-request';

/**
 * Profildeki giriş noktaları. Yalnız uygunluk bayrağından çizilir: kapalı olan giriş sebebiyle açıklanır; randevu ve
 * CV incelemesi eylemi kendi kartında (P1-15) gelene kadar açık bayrak için düğme çizilmez (“yakında” yazısı
 * yok); iletişim talebi ve randevu al (P1-10) bağlıdır.
 */
export function MentorEntryPoints({
  userId,
  entry,
  cvAvailability = null,
  messageFirst = false,
  messageAction,
}: {
  userId: string;
  entry: EntryPoints;
  cvAvailability?: CvReviewAvailability | null;
  /** Açık saat yokken sayfadaki "Mesaj gönder" birincildir; iletişim isteği ikincile iner. */
  messageFirst?: boolean;
  messageAction?: ReactNode;
}) {
  const t = useTranslations('mentors.entry');
  const card = useTranslations('mentors.card');
  // Mentor değilse bölüm hiç çizilmez (varlık/rol ayrımı sızmaz).
  if (entry.contact.reason === 'NOT_MENTOR' || entry.contact.reason === 'SELF')
    return messageAction ?? null;
  const contactLink = entry.contact.available && (
    <Link
      className={buttonClasses({
        variant:
          entry.openRequestId || entry.appointment.available || messageFirst
            ? 'secondary'
            : 'primary',
        fullWidth: !messageAction,
      })}
      href={withReturnPath(`/iletisim-iste/${userId}`, `/uye/${userId}`)}
    >
      {t('contact')}
    </Link>
  );
  const blocked = [
    entry.appointment.available ? null : ['appointment', entry.appointment.reason],
    cvAvailability || entry.cvReview.available ? null : ['cv', entry.cvReview.reason],
  ].filter(
    (item): item is [string, NonNullable<typeof entry.appointment.reason>] =>
      item !== null && item[1] !== null,
  );
  return (
    <section
      aria-labelledby="entry-title"
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4"
    >
      <h2 id="entry-title" className="text-lg font-semibold text-fg">
        {t('title')}
      </h2>
      {messageAction && (
        <>
          <div className="flex flex-wrap gap-2">
            {messageAction}
            {contactLink}
          </div>
          {contactLink && <p className="text-sm text-fg-muted">{t('contactPurpose')}</p>}
        </>
      )}
      {/* Tek birincil eylem: bekleyen talep, yoksa "Randevu iste", o da yoksa (açık olan) iletişim isteği. */}
      {entry.appointment.available && entry.nextSlotAt && (
        <p className="text-sm text-fg">
          {card('nextSlot', {
            day: shortDayLabel(entry.nextSlotAt),
            time: timeLabel(entry.nextSlotAt),
          })}
        </p>
      )}
      {entry.openRequestId ? (
        <Link
          className={buttonClasses({ fullWidth: true })}
          href={`/randevular/${entry.openRequestId}`}
        >
          {card('pending')}
        </Link>
      ) : (
        entry.appointment.available && (
          <Link
            className={buttonClasses({ fullWidth: true })}
            href={bookingHref(userId, entry.nextSlotAt)}
          >
            {t('appointment')}
          </Link>
        )
      )}
      {entry.contact.available ? (
        !messageAction && contactLink
      ) : (
        <p className="text-base text-fg-muted">
          {entry.contact.reason ? t(`reasons.${entry.contact.reason}`) : t('contactBlocked')}
        </p>
      )}
      {cvAvailability && <ReviewRequestEntry mentorId={userId} availability={cvAvailability} />}
      {blocked.length > 0 && (
        <ul className="flex flex-col gap-1 text-base text-fg-muted">
          {blocked.map(([kind, reason]) => (
            <li key={kind}>{t(`reasons.${reason}`)}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
