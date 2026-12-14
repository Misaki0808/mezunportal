import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { Avatar, Card, buttonClasses } from '@/components/ui';
import type { AppointmentView } from '@/contracts/appointment';

import { homeDate } from './presentation';
import { RetryError } from './retry-error';
import type { HomePanels } from './widgets';

/** Kartta en çok üç istek; kalanı randevular ekranındadır. */
const SHOWN_REQUESTS = 3;
/** Ana sayfanın istediği liste boyu (`app/page.tsx`): bu kadar istek geldiyse sayı özetten alınır. */
export const INBOX_PAGE_SIZE = 20;

const textLink =
  'press-control inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline';

const when = (date: Date) =>
  `${homeDate(date, { weekday: 'long', day: 'numeric', month: 'long' })} · ${homeDate(date, { timeStyle: 'short' })}`;

export function mentorInboxRequests(appointments: HomePanels['incoming'], now: Date) {
  const items = appointments?.ok ? appointments.data.items : [];
  // Süresi dolmuş ama henüz süpürülmemiş istek yanıtlanamaz; bekleyen sayılmaz.
  return items.filter(
    (item) => item.status === 'REQUESTED' && !(item.expiresAt && item.expiresAt <= now),
  );
}

/**
 * Mezun/akademisyen mentorun ilk kartı ve öğrenci mentorun gelen istek satırları. Sırayla tek durum gösterir:
 * yanıt bekleyen istekler, sıradaki randevu veya uygun saat/bekleyen istek durumu.
 */
export function MentorInboxCard({
  appointments,
  settings,
  pendingCount,
  now,
  primaryAnswer = true,
}: {
  /** Mentorun gelen kutusu: yanıt bekleyen ve onaylı randevular (sunucu sırası: bekleyenler önce, saate göre). */
  appointments: HomePanels['appointments'];
  settings: HomePanels['settings'];
  pendingCount: number;
  now: Date;
  primaryAnswer?: boolean;
}) {
  const t = useTranslations('home.mentorInbox');
  const home = useTranslations('home.dashboard');
  const student = useTranslations('home.mentorFirst');
  const detail = useTranslations('appointments.detail');
  const items: readonly AppointmentView[] = appointments?.ok ? appointments.data.items : [];
  const requests = mentorInboxRequests(appointments, now);
  const count =
    requests.length >= INBOX_PAGE_SIZE ? Math.max(pendingCount, requests.length) : requests.length;
  // Süren randevunun bağlantısı da görünür kalsın diye ölçü bitiş saatidir.
  const next = items
    .filter((item) => item.status === 'CONFIRMED' && item.endsAt > now)
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0];
  const mentor = settings?.ok ? settings.data : null;
  const open = mentor?.settings?.isActive ?? true;
  const paused = Boolean(mentor?.settings?.pausedUntil && mentor.settings.pausedUntil > now);
  // Ayar satırı olmayan mentor dizinde hiç görünmez; saati olmayan mentorun formu boş çıkar. İkisinde de istek gelemez.
  const unreachable = Boolean(
    mentor && open && !paused && (!mentor.settings || mentor.rules.length === 0),
  );
  const joinUrl = next?.mode === 'ONLINE' ? next.meetUrl : null;

  return (
    <Card as="section" aria-labelledby="home-inbox" className="min-w-0 border-primary bg-surface">
      <h2
        id="home-inbox"
        tabIndex={-1}
        className="flex items-center gap-2 font-heading text-xl font-extrabold break-words"
      >
        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-accent" />
        {requests.length
          ? t('requests', { count })
          : next
            ? student('next')
            : unreachable
              ? t('unreachableTitle')
              : t('title')}
      </h2>

      {!appointments?.ok ? (
        <RetryError
          errorCode={
            appointments && !appointments.ok ? appointments.errorCode : 'SERVER_UNEXPECTED'
          }
          focusId="home-inbox"
        />
      ) : requests.length ? (
        <>
          <ul className="mt-2 divide-y divide-border">
            {requests.slice(0, SHOWN_REQUESTS).map((item, index) => (
              <li key={item.id}>
                <Link
                  href={`/randevular/${item.id}`}
                  className="press-row flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 py-3"
                >
                  <Avatar
                    src={item.counterpart.photoSrc}
                    name={item.counterpart.displayName}
                    decorative
                  />
                  <span className="min-w-0 flex-1 basis-36">
                    <span className="block break-words font-semibold">
                      {item.counterpart.displayName}
                    </span>
                    <span className="block text-sm">{when(item.startsAt)}</span>
                    {item.note && (
                      <span className="block truncate text-sm text-fg-muted">{item.note}</span>
                    )}
                  </span>
                  <span
                    className={buttonClasses({
                      variant: primaryAnswer && index === 0 ? 'primary' : 'secondary',
                    })}
                  >
                    {t('answer')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/randevular" className={textLink + ' mt-1'}>
            {home('appointments.all')}
          </Link>
        </>
      ) : next ? (
        <div className="mt-3">
          <h3 className="break-words text-lg font-semibold">
            {home('appointments.with', { name: next.counterpart.displayName })}
          </h3>
          <p className="mt-1">
            <time dateTime={next.startsAt.toISOString()}>{when(next.startsAt)}</time> ·{' '}
            {home(`appointments.mode.${next.mode}`)}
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
              {home('appointments.details')}
            </Link>
          </div>
        </div>
      ) : unreachable ? (
        <>
          <p className="mt-1 text-fg-muted">{t('unreachable')}</p>
          <Link
            href="/mentor/ayarlar#haftalik"
            className={buttonClasses({ size: 'lg' }) + ' mt-4 w-full sm:w-auto'}
          >
            {t('openHours')}
          </Link>
        </>
      ) : (
        <>
          <p className="mt-1 text-fg-muted">{t('empty')}</p>
          <Link href="/mentor/ayarlar" className={textLink + ' mt-1'}>
            {home('actions.mentorSettings')}
          </Link>
        </>
      )}
    </Card>
  );
}
