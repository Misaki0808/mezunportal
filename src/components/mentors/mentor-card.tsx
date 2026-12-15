import { useTranslations } from 'next-intl';
import Link from 'next/link';

import type { MeetingModeName, MentorCard as MentorCardData } from '@/contracts/mentor-directory';
import { shortDayLabel, timeLabel } from '@/components/appointments/time';
import { Avatar, Badge, buttonClasses, cn } from '@/components/ui';
import { bookingHref } from '@/lib/booking-link';
import { withReturnPath } from '@/lib/return-path';
import { MentorAvailabilityBadge } from './mentor-availability-badge';

import type messages from '../../../messages/tr.json';

type TopicKey = keyof typeof messages.profileTags;

/** Mentor kartı: başlık, şirket/unvan, konular, müsaitlik rozeti (renk + metin), kapasite, en yakın saat. E-posta/telefon yoktur. */
export function MentorCard({
  mentor,
  compact = false,
  returnTo,
  mode,
}: {
  mentor: MentorCardData;
  compact?: boolean;
  /** Kartın bulunduğu sayfa (yol + sorgu): "İletişim iste" sayfasının geri bağlantısı buraya döner (`?donus=`). */
  returnTo?: string;
  /** Dizinde tek görüşme biçimi süzülüyorsa randevu formuna taşınır. */
  mode?: MeetingModeName;
}) {
  const t = useTranslations('mentors');
  const tags = useTranslations('profileTags');
  const ui = useTranslations('ui');
  const feedback = useTranslations('feedback');
  // Aynı adlı eylem bağlantıları kartın sahibiyle ayırt edilir: "Profili gör: Ad" (görünen metin değişmez).
  const named = (
    key:
      | 'card.profile'
      | 'card.appointment'
      | 'card.pending'
      | 'card.contact'
      | 'card.contactPending'
      | 'card.message',
  ) => ui('namedAction', { action: t(key), target: mentor.displayName });
  const { availability, capacity } = mentor;
  const topics = mentor.topics.filter((slug) => tags.has(slug as TopicKey));
  // Randevu düğmesi yalnız formda seçilebilecek bir saat varsa gösterilir; ara veren/dolu mentorda satır da yoktur.
  // Yanıt bekleyen talep varken ikinci talep reddedilir: düğmenin yerini talebe giden bağlantı alır.
  const pending = mentor.openRequestId;
  const canBook = !pending && availability.available && mentor.nextSlotAt !== null;
  // Saati olmayan mentorda "Müsait" rozeti "Şu an açık saati yok" ile çelişirdi.
  const noOpenSlot = availability.available && mentor.nextSlotAt === null;
  const slotLine = mentor.nextSlotAt
    ? t('card.nextSlot', {
        day: shortDayLabel(mentor.nextSlotAt),
        time: timeLabel(mentor.nextSlotAt),
      })
    : t('card.noSlot');

  return (
    <article className="flex h-full min-w-0 flex-col rounded-card border border-border bg-surface p-[18px] shadow-card [overflow-wrap:anywhere]">
      {/* Önce KİM: baş harf avatarı + ad + güncel konum; müsaitlik ve tür rozetleri hemen altında. */}
      <div className="flex items-start gap-3">
        <Avatar
          src={mentor.photoSrc}
          name={mentor.displayName}
          size="md"
          className={compact ? undefined : '!size-12'}
          decorative
        />
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-base font-bold text-fg">{mentor.displayName}</h3>
          {mentor.position && (
            <p className="mt-0.5 break-words text-sm text-fg">
              {mentor.position.title} · {mentor.position.company}
            </p>
          )}
          {mentor.headline && (
            <p className="mt-0.5 break-words text-sm text-fg-muted">{mentor.headline}</p>
          )}
          <p className="mt-0.5 text-sm text-fg-muted">{mentor.departmentName}</p>
          {mentor.sectorName && (
            <p className="text-sm text-fg-muted">{t('card.sector', { name: mentor.sectorName })}</p>
          )}
        </div>
      </div>
      {mentor.ratingSummary && (
        <p className="mt-2 text-sm font-medium text-fg">
          {feedback('ratingSummary', {
            average: new Intl.NumberFormat('tr-TR', {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            }).format(mentor.ratingSummary.average),
            count: mentor.ratingSummary.count,
          })}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!noOpenSlot && <MentorAvailabilityBadge availability={availability} />}
        <Badge tone="category">
          {t(`types.${mentor.mentorType}`)}
          {mentor.graduationYear ? ` · ${mentor.graduationYear}` : ''}
        </Badge>
      </div>

      {!compact && (
        <>
          {topics.length > 0 && (
            <ul aria-label={t('card.topicsLabel')} className="mt-3 flex flex-wrap gap-2">
              {topics.map((slug) => (
                <li
                  key={slug}
                  className="rounded-full border border-border-control px-3 py-1 text-sm text-fg"
                >
                  {tags(slug as TopicKey)}
                </li>
              ))}
            </ul>
          )}
          {mentor.skills.length > 0 && (
            <ul aria-label={t('card.skillsLabel')} className="mt-2 flex flex-wrap gap-2">
              {mentor.skills.map((skill) => (
                <li
                  key={skill}
                  title={skill}
                  className="max-w-full truncate rounded-full bg-surface-strong px-3 py-1 text-sm text-fg"
                >
                  {skill}
                </li>
              ))}
            </ul>
          )}
          <dl className="mt-3 grid gap-1 text-sm text-fg-muted">
            <div>
              <dt className="sr-only">{t('filters.meetingModes')}</dt>
              <dd>
                {mentor.meetingModes.map((mode) => t(`modes.${mode}`)).join(' · ')} ·{' '}
                {t('card.session', { minutes: mentor.sessionMinutes })}
              </dd>
            </div>
            <div>
              <dd>
                {t('card.capacity', { remaining: capacity.remaining, monthly: capacity.monthly })}
              </dd>
            </div>
            {mentor.cvReviewEnabled && (
              <div>
                <dd>{t('card.cvReview')}</dd>
              </div>
            )}
          </dl>
        </>
      )}

      {/* Saati olan mentorda randevu birincil; saati yoksa mesaj (yazılabiliyorsa) ya da profil. Dolu/ara veren
          mentorda randevu gösterilmez. */}
      {(() => {
        const profileHref = `/uye/${mentor.userId}`;
        const contactHref = withReturnPath(`/iletisim-iste/${mentor.userId}`, returnTo);
        const messageHref = `/mesajlar/yeni?kime=${encodeURIComponent(mentor.userId)}`;
        const canMessage = mentor.acceptsMessages === true;
        // Kartta tek ileti eylemi: yazılabiliyorsa "Mesaj gönder", yazılamıyorsa (açıksa) "İletişim iste". Profil ikisini de tutar.
        const reach = canMessage
          ? { href: messageHref, key: 'card.message' as const }
          : mentor.acceptsContactRequests !== true
            ? null
            : mentor.contactRequestPending === true
              ? { href: '/hesap/iletisim?box=OUTGOING', key: 'card.contactPending' as const }
              : { href: contactHref, key: 'card.contact' as const };
        const pendingLink = (className: string) =>
          pending && (
            <Link
              className={className}
              href={`/randevular/${pending}`}
              aria-label={named('card.pending')}
            >
              {t('card.pending')}
            </Link>
          );
        if (compact)
          return (
            <div className="mt-4 flex flex-wrap gap-2">
              {availability.available && <p className="w-full text-sm text-fg">{slotLine}</p>}
              {pendingLink(buttonClasses({}))}
              {canBook && (
                <Link
                  className={buttonClasses({})}
                  href={bookingHref(mentor.userId, mentor.nextSlotAt, mode)}
                  aria-label={named('card.appointment')}
                >
                  {t('card.appointment')}
                </Link>
              )}
              <Link
                className={buttonClasses({ variant: canBook || pending ? 'secondary' : 'primary' })}
                href={profileHref}
                aria-label={named('card.profile')}
              >
                {t('card.profile')}
              </Link>
            </div>
          );
        if (availability.available) {
          const messageFirst = !pending && !canBook && canMessage;
          const profileFirst = !pending && !canBook && !canMessage;
          const primary = cn(buttonClasses({}), 'col-span-2 w-full sm:col-span-1');
          // Mesaj birincil düğmeyken altında ikinci ileti bağlantısı kalmaz; profil düğmesi satırı doldurur.
          const reachLink = messageFirst ? null : reach;
          // Bekleyen iletişim talebinin yazısı uzun: telefonda yarım sütuna sığmaz, kendi satırında durur.
          const wideReach = reachLink?.key === 'card.contactPending';
          return (
            <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
              <p className="col-span-2 text-sm text-fg">{slotLine}</p>
              {/* Uzun yazı yarım sütunda iki satıra kırılıyordu: her genişlikte tam satır. */}
              {pendingLink(cn(buttonClasses({}), 'col-span-2 w-full'))}
              {canBook && (
                <Link
                  className={primary}
                  href={bookingHref(mentor.userId, mentor.nextSlotAt, mode)}
                  aria-label={named('card.appointment')}
                >
                  {t('card.appointment')}
                </Link>
              )}
              {messageFirst && (
                <Link className={primary} href={messageHref} aria-label={named('card.message')}>
                  {t('card.message')}
                </Link>
              )}
              <Link
                className={
                  profileFirst
                    ? primary
                    : cn(
                        buttonClasses({ variant: 'secondary' }),
                        'w-full',
                        // Yanında ileti bağlantısı yoksa satırı doldurur; geniş ekranda birincil düğmenin yanında durur.
                        (!reachLink || wideReach) &&
                          (pending ? 'col-span-2' : 'col-span-2 sm:col-span-1'),
                      )
                }
                href={profileHref}
                aria-label={named('card.profile')}
              >
                {t('card.profile')}
              </Link>
              {reachLink && (
                <Link
                  className={cn(
                    'press-control inline-flex min-h-11 items-center justify-center rounded-control px-3 text-sm font-semibold text-primary underline underline-offset-4',
                    // Bekleyen talepte "Profili gör" ile aynı satırda kalır; yoksa geniş ekranda alt satıra iner.
                    !pending && 'sm:col-span-2',
                    (profileFirst || wideReach) && 'col-span-2',
                  )}
                  href={reachLink.href}
                  aria-label={named(reachLink.key)}
                >
                  {t(reachLink.key)}
                </Link>
              )}
            </div>
          );
        }
        return (
          <div className="mt-auto flex flex-wrap gap-2 pt-4">
            {pendingLink(buttonClasses({}))}
            {reach && (
              <Link
                className={buttonClasses({ variant: 'secondary' })}
                href={reach.href}
                aria-label={named(reach.key)}
              >
                {t(reach.key)}
              </Link>
            )}
            <Link
              className={buttonClasses({ variant: 'secondary' })}
              href={profileHref}
              aria-label={named('card.profile')}
            >
              {t('card.profile')}
            </Link>
          </div>
        );
      })()}
    </article>
  );
}
