import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { shortDayLabel, timeLabel } from '@/components/appointments/time';
import { Avatar, Card, buttonClasses } from '@/components/ui';
import type { AppointmentView } from '@/contracts/appointment';
import { bookingHref } from '@/lib/booking-link';

import { homeDate } from './presentation';
import { RetryError } from './retry-error';
import type { HomePanels } from './widgets';

/** Kartta en çok üç mentor: dördüncüsü düğmeyi ekranın altına iter. */
const SHOWN_MENTORS = 3;

const textLink =
  'press-control inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline';

/**
 * Öğrenci ana sayfasının ilk ve birincil kartı (kart 618, "mentor önce"). Yaklaşan randevu varsa zamanı ve bağlantısı,
 * yoksa randevuya açık mentorlar (benzerler önde) tek dokunuşla "Randevu iste" ile gösterilir. Aynı mentora ikinci açık talep
 * sunucuda reddedildiği için yanıt bekleyen mentor listede yinelenmez; bekleyen talep ayrı satırda durur.
 */
export function MentorFirstCard({
  mine,
  mentors,
  now,
}: {
  /** Öğrencinin kendi istediği randevular (`MENTEE`; onaylı ve yanıt bekleyen). */
  mine: HomePanels['mine'];
  mentors: HomePanels['mentors'];
  now: Date;
}) {
  const t = useTranslations('home.mentorFirst');
  const appointments = useTranslations('home.dashboard.appointments');
  const ui = useTranslations('ui');
  // Düğme metinleri uygulamadaki mevcut karşılıklarıdır (dizin kartı ve randevu ayrıntısı).
  const card = useTranslations('mentors.card');
  const detail = useTranslations('appointments.detail');
  const items: readonly AppointmentView[] = mine?.ok ? mine.data.items : [];
  // Süren randevunun bağlantısı da görünür kalsın diye ölçü bitiş saatidir.
  const next = items
    .filter((item) => item.status === 'CONFIRMED' && item.endsAt > now)
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0];
  // Okunamayan liste boş liste değildir: randevular bilinmeden öneri gösterilmez.
  const failed = !mine?.ok ? mine : !next && !mentors?.ok ? mentors : undefined;
  const hasError = !mine?.ok || (!next && !mentors?.ok);
  const waiting = items.filter((item) => item.status === 'REQUESTED');
  const hasPendingRequest = waiting.some((item) => !item.expiresAt || item.expiresAt > now);
  const waitingWith = new Set(waiting.map((item) => item.counterpart.userId));
  const suggestions = mentors?.ok
    ? mentors.data.items.filter((mentor) => !waitingWith.has(mentor.userId)).slice(0, SHOWN_MENTORS)
    : [];
  const joinUrl = next?.mode === 'ONLINE' ? next.meetUrl : null;

  return (
    <Card
      as="section"
      aria-labelledby="home-mentor-first"
      className="min-w-0 border-primary bg-surface"
    >
      <h2
        id="home-mentor-first"
        tabIndex={-1}
        className="flex items-center gap-2 font-heading text-xl font-extrabold"
      >
        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-accent" />
        {t('title')}
      </h2>

      {waiting[0] && (
        <Link
          href={`/randevular/${waiting[0].id}`}
          className="press-row mt-3 flex min-h-12 items-center justify-between gap-3 rounded-control bg-primary-soft px-3 py-2 font-medium text-on-primary-soft"
        >
          <span className="min-w-0 break-words">
            {t('waiting', { name: waiting[0].counterpart.displayName, count: waiting.length - 1 })}
          </span>
          <span aria-hidden="true">→</span>
        </Link>
      )}

      {hasError ? (
        <RetryError
          errorCode={failed && !failed.ok ? failed.errorCode : 'SERVER_UNEXPECTED'}
          focusId="home-mentor-first"
        />
      ) : next ? (
        <div className="mt-3">
          <p className="text-fg-muted">{t('next')}</p>
          <h3 className="break-words text-lg font-semibold">
            {appointments('with', { name: next.counterpart.displayName })}
          </h3>
          <p className="mt-1">
            <time dateTime={next.startsAt.toISOString()}>
              {homeDate(next.startsAt, { weekday: 'long', day: 'numeric', month: 'long' })} ·{' '}
              {homeDate(next.startsAt, { timeStyle: 'short' })}
            </time>{' '}
            · {appointments(`mode.${next.mode}`)}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {joinUrl && (
              <a
                className={buttonClasses({ size: 'lg' }) + ' w-full sm:w-auto'}
                href={joinUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {detail('meetOpen')}
              </a>
            )}
            <Link
              className={
                buttonClasses({ size: 'lg', variant: joinUrl ? 'secondary' : 'primary' }) +
                ' w-full sm:w-auto'
              }
              href={`/randevular/${next.id}`}
            >
              {appointments('details')}
            </Link>
          </div>
        </div>
      ) : suggestions.length ? (
        <>
          <p className="mt-1 text-fg-muted">{t('lead')}</p>
          <ul className="mt-2 divide-y divide-border">
            {suggestions.map((mentor, index) => (
              <li key={mentor.userId} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                <Link
                  href={`/uye/${mentor.userId}`}
                  className="press-row flex min-h-11 min-w-0 flex-1 basis-32 items-center gap-3"
                >
                  <Avatar src={mentor.photoSrc} name={mentor.displayName} decorative />
                  <span className="min-w-0">
                    <span className="block break-words font-semibold">{mentor.displayName}</span>
                    <span className="block break-words text-sm text-fg-muted">
                      {mentor.position?.company ?? mentor.departmentName}
                    </span>
                  </span>
                </Link>
                <Link
                  href={bookingHref(mentor.userId, mentor.nextSlotAt)}
                  aria-label={ui('namedAction', {
                    action: card('appointment'),
                    target: mentor.displayName,
                  })}
                  className={buttonClasses({ variant: index === 0 ? 'primary' : 'secondary' })}
                >
                  {card('appointment')}
                </Link>
                {/* Düğme bu saati formda seçili açar; kullanıcı önce burada görür. Ad sütununda kırılmasın diye kendi satırında. */}
                {mentor.nextSlotAt && (
                  <p className="-mt-1 w-full pl-14 text-sm text-fg">
                    {card('nextSlot', {
                      day: shortDayLabel(mentor.nextSlotAt),
                      time: timeLabel(mentor.nextSlotAt),
                    })}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <p className="mt-1 text-fg-muted">{t(hasPendingRequest ? 'noneWithWaiting' : 'none')}</p>
          <Link
            href="/mentorlar"
            className={buttonClasses({ size: 'lg' }) + ' mt-4 w-full sm:w-auto'}
          >
            {t('find')}
          </Link>
        </>
      )}

      {/* Boş durumda birincil düğme zaten dizine gider; aynı bağlantı yinelenmez. */}
      {(hasError || next || suggestions.length > 0) && (
        <Link href="/mentorlar" className={textLink + ' mt-1'}>
          {t('all')}
        </Link>
      )}
    </Card>
  );
}
