'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';

import {
  Avatar,
  BadgeCheckIcon,
  BookOpenIcon,
  BriefcaseIcon,
  CalendarIcon,
  FileTextIcon,
  HomeIcon,
  InboxIcon,
  MapPinIcon,
  MenuIcon,
  MessageSquareIcon,
  SearchIcon,
  Sheet,
  SlidersIcon,
  UserIcon,
  UsersIcon,
  cn,
} from '@/components/ui';

import { NotificationBell, UnreadProvider } from '@/components/inbox/notification-bell';
import { useMessageUnreadCount } from '@/components/messages/unread';
import { MESSAGE_UNREAD_CAP } from '@/contracts/messaging';
import { ThemeToggle } from '@/components/theme/theme-toggle';

import type { ShellUser } from '@/contracts/shell-user';
import { SEARCH_QUERY_MAX, SEARCH_QUERY_MIN } from '@/contracts/search';
import { forgetSignInAddress } from '@/lib/sign-in-address';

import { KeyboardState } from './keyboard-state';
import { BrandLogo } from '@/components/brand/logo';

/** Klavye kullanıcısının ilk durağı: odaklanınca görünür, `main`'e atlar. Konum sınıfları çağırana göre değişir. */
function SkipLink({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <a
      href="#main-content"
      className={cn(
        'sr-only focus:not-sr-only focus:fixed focus:top-16 focus:left-2 focus:z-50 focus:rounded-control focus:bg-bg focus:px-4 focus:py-2 focus:shadow-overlay',
        className,
      )}
    >
      {children}
    </a>
  );
}

type NavId =
  | 'home'
  | 'jobs'
  | 'mentors'
  | 'alumni'
  | 'appointments'
  | 'messages'
  | 'experiences'
  | 'havuz'
  | 'events'
  | 'courses'
  | 'profile'
  | 'account';

/** Yalnız gerçek rotası olan öğeler (kart 384): yer tutucu ya da "yakında" öğesi yoktur. */
const MAIN_ITEMS: readonly { id: NavId; href: string; icon: ReactNode }[] = [
  { id: 'home', href: '/', icon: <HomeIcon /> },
  { id: 'jobs', href: '/ilanlar', icon: <BriefcaseIcon /> },
  { id: 'mentors', href: '/mentorlar', icon: <UsersIcon /> },
  { id: 'alumni', href: '/mezunlar', icon: <BadgeCheckIcon /> },
  { id: 'appointments', href: '/randevular', icon: <CalendarIcon /> },
  { id: 'messages', href: '/mesajlar', icon: <MessageSquareIcon /> },
  { id: 'experiences', href: '/deneyimler', icon: <FileTextIcon /> },
  { id: 'havuz', href: '/havuz', icon: <InboxIcon /> },
  { id: 'events', href: '/etkinlikler', icon: <MapPinIcon /> },
  { id: 'courses', href: '/ders-rehberi', icon: <BookOpenIcon /> },
];

/** Profilim gerçek profildir (`/profil`); hesap ayarları (`/hesap`) ayrı kalem, kullanıcı kartı ve avatardan açılır. */
const PROFILE_ITEM = { id: 'profile', href: '/profil', icon: <UserIcon /> } as const;
const ACCOUNT_ITEM = { id: 'account', href: '/hesap', icon: <SlidersIcon /> } as const;

type TabId = 'home' | 'jobs' | 'mentors' | 'appointments';

/** Telefon alt çubuğu: dört sekme + "Menü" (beşinci, alt sayfa açar; kart 387). */
const TAB_ITEMS: readonly { id: TabId; href: string; icon: ReactNode }[] = [
  { id: 'home', href: '/', icon: <HomeIcon /> },
  { id: 'jobs', href: '/ilanlar', icon: <BriefcaseIcon /> },
  { id: 'mentors', href: '/mentorlar', icon: <UsersIcon /> },
  { id: 'appointments', href: '/randevular', icon: <CalendarIcon /> },
];

/** "Menü" alt sayfasının keşfet grubu: alt çubukta yeri olmayan ekranlar (kimlik `MAIN_ITEMS` ile aynı). */
const MENU_EXPLORE_IDS: readonly NavId[] = [
  'messages',
  'experiences',
  'havuz',
  'alumni',
  'events',
  'courses',
];

/** Erişim bayrağına bağlı öğe: bayrak kapalıyken hem yan menüde hem telefon Menü'sünde çizilmez. */
const COURSE_GUIDE_ID: NavId = 'courses';

function isCurrent(pathname: string, href: string): boolean {
  if (href === '/ilanlar' && pathname === '/ilanlarim') return true;
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

/** Yan menü öğesi: lacivert zeminde; etkin öğe etkin zemin + solda 3 px mercan çizgi. */
function sideLinkClasses(current: boolean): string {
  return cn(
    'press-control inline-flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-[0.95rem] font-medium outline-side-fg',
    current
      ? 'bg-side-active text-side-fg shadow-[inset_3px_0_0_var(--color-accent)]'
      : 'text-side-muted hover:bg-side-active hover:text-side-fg',
  );
}

/** Okunmamış mesaj sayısı rozeti (yan menü ve telefon Menü'sü); sayı yokken çizilmez. Erişilebilir ad bağlantının `aria-label`'ındadır. */
function MessageCountPill({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span
      data-testid="message-badge"
      aria-hidden="true"
      className="ml-auto inline-flex min-w-6 items-center justify-center rounded-full bg-accent px-1.5 text-sm font-semibold leading-6 text-on-accent"
    >
      {count >= MESSAGE_UNREAD_CAP ? '99+' : count}
    </span>
  );
}

/**
 * Uygulama düzeni (görünüm A "Gece ve Kâğıt", docs/design.md): ≥ 1024 px'te sabit lacivert yan menü + üst çubuk,
 * altında telefon düzeni: yapışkan üst çubuk + beş sekmeli alt çubuk. Atlama bağlantısı klavye kullanıcısını gezinmenin
 * üzerinden içeriğe taşır. Oturumsuz ziyaretçi ve giriş ekranları yan menüsüz, aynı token'larla çizilir.
 */
export function AppShellClient({
  children,
  showAdmin = false,
  showCourseGuide = false,
  signedIn = false,
  consentPending = false,
  canRefreshNotifications = false,
  unreadNotifications = 0,
  unreadMessages = 0,
  shellUser = null,
}: {
  children: ReactNode;
  showAdmin?: boolean;
  /** "Ders rehberi" yalnız doğrulanmış öğrenciye açıktır; kabuk yalnız bayrağı bilir, yetkiyi sunucu verir. */
  showCourseGuide?: boolean;
  signedIn?: boolean;
  /** Oturum açık ama zorunlu onay eksik: gezinme henüz kullanılamayan yerlere götürür, bu yüzden çizilmez. */
  consentPending?: boolean;
  canRefreshNotifications?: boolean;
  /** Okunmamış bildirim sayısı (üst sınırlı); yalnız oturum açıkken anlamlıdır. */
  unreadNotifications?: number;
  /** Okunmamış mesaj sayısı (üst sınırlı; kart 582); yalnız oturum açıkken anlamlıdır, kabuk 60 sn'de bir tazeler. */
  unreadMessages?: number;
  /** Yan menü alt kartı: oturumdaki kişinin kendi adı ve üyelik satırı; yoksa kart çizilmez. */
  shellUser?: ShellUser | null;
}) {
  const t = useTranslations('nav');
  const mainItems = MAIN_ITEMS.filter((item) => item.id !== COURSE_GUIDE_ID || showCourseGuide);
  const menuExplore = MENU_EXPLORE_IDS.flatMap((id) => mainItems.filter((item) => item.id === id));
  const themeText = useTranslations('theme');
  const themeLabels = { toLight: themeText('switchToLight'), toDark: themeText('switchToDark') };
  const pathname = usePathname();
  const messageUnread = useMessageUnreadCount(unreadMessages, canRefreshNotifications);
  const messaging = useTranslations('messaging');
  // Telefon menüsü: açık/kapalı durumu bulunulan yola bağlıdır, sayfa değişince kendiliğinden kapanır (etki gerekmez).
  const [menu, setMenu] = useState({ open: false, path: pathname });
  const menuOpen = menu.open && menu.path === pathname;
  const [bottomNav, setBottomNav] = useState<HTMLElement | null>(null);
  const [bottomNavHeight, setBottomNavHeight] = useState(0);

  // Yazı boyutu veya güvenli alan değişirse son içerik gerçek sekme çubuğu kadar boşluk alır.
  useEffect(() => {
    if (!bottomNav) return;
    const measure = () => setBottomNavHeight(Math.ceil(bottomNav.getBoundingClientRect().height));
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    // Güvenli alan dolgusu içerik kutusuna dahil değildir; dış kutudaki değişimi izle.
    observer.observe(bottomNav, { box: 'border-box' });
    return () => observer.disconnect();
  }, [bottomNav]);

  // Sabit üst başlığın (telefonda üst çubuk, bilgisayarda arama çubuğu) gerçek yüksekliği `--app-header-h` olarak yayımlanır;
  // `globals.css` odaklanan öğelere bu kadar kayma payı bırakır, böylece hata sonrası odaklanan alan başlığın ARKASINDA kalmaz
  // (kart 568, P2). Biri `display: none` olan iki başlıktan görünen yüksektir; yazı boyutu ya da sarma değişince ölçü güncellenir.
  useEffect(() => {
    const headers = [...document.querySelectorAll<HTMLElement>('[data-app-header]')];
    if (!headers.length) return;
    const root = document.documentElement;
    const publish = () => {
      const tallest = Math.max(
        0,
        ...headers.map((header) => Math.ceil(header.getBoundingClientRect().height)),
      );
      if (tallest > 0) root.style.setProperty('--app-header-h', `${tallest}px`);
      else root.style.removeProperty('--app-header-h');
    };
    publish();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', publish);
      return () => {
        window.removeEventListener('resize', publish);
        root.style.removeProperty('--app-header-h');
      };
    }
    const observer = new ResizeObserver(publish);
    for (const header of headers) observer.observe(header, { box: 'border-box' });
    return () => {
      observer.disconnect();
      root.style.removeProperty('--app-header-h');
    };
  }, [pathname]);

  // Giriş tamamlandı (oturumlu bir ekran çizildi): "E-postanı kontrol et" ekranı için tutulan adres bu sekmede kalmasın.
  useEffect(() => {
    if (signedIn) forgetSignInAddress();
  }, [signedIn]);

  // Girişsiz karşılama sayfası kendi gezinmesini ve ana içeriğini sunar.
  if (!signedIn && pathname === '/') return <>{children}</>;

  // Giriş ve bağlantı kontrol ekranları ile oturumsuz ziyaretçi: yan menü yok, yalnız logo (ve girişsizse "Giriş yap").
  const authScreen = pathname === '/giris' || pathname.startsWith('/giris/');
  if (authScreen || !signedIn) {
    return (
      <div className="min-h-dvh">
        <SkipLink>{t('skipToContent')}</SkipLink>
        <header className="flex h-14 items-center justify-between border-b border-border px-5 lg:px-8">
          <Link href="/" className="press-control inline-flex min-h-11 items-center">
            <BrandLogo className="h-7 w-auto" label={t('brand')} />
          </Link>
          <div className="flex items-center gap-1">
            <ThemeToggle labels={themeLabels} />
            {!signedIn && !authScreen && (
              <Link
                href="/giris"
                className="press-control inline-flex min-h-11 items-center px-2 font-semibold text-primary"
              >
                {t('signIn')}
              </Link>
            )}
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="outline-none">
          {children}
        </main>
      </div>
    );
  }

  const tools = !consentPending;

  // Daralan kapsayıcıda etiket ve aralıklar sınırlanır; normal yazıda mevcut sekme görünümü korunur. Eşik PİKSELDİR (rem DEĞİL):
  // rem tabanlı eşik kök yazıyla büyür (%200'de 25rem = 800 px) ve 768 px'te büyük yazıyı 12 px'e sabitlerdi. 416 px, önceki 13rem eşiğinin
  // %200 yazıdaki değeridir (390 px / %200 davranışı aynı); normal yazıda 360–414 px telefonlarda "Randevular" tek satırda kalır.
  function renderTab(item: (typeof TAB_ITEMS)[number]) {
    const current = isCurrent(pathname, item.href);
    return (
      <Link
        href={item.href}
        aria-label={t(`items.${item.id}`)}
        aria-current={current ? 'page' : undefined}
        className={cn(
          'press-control inline-flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-control px-1 py-1 text-xs font-semibold @max-[416px]:px-0',
          current
            ? 'bg-primary-soft text-on-primary-soft'
            : 'text-fg-muted hover:bg-surface-strong',
        )}
      >
        {item.icon}
        <span className="max-w-full break-words text-center leading-[1.125] @max-[416px]:whitespace-nowrap @max-[416px]:text-[12px] @max-[416px]:tracking-[-0.05em]">
          {t(`shortItems.${item.id}`)}
        </span>
      </Link>
    );
  }

  const messageLabel =
    messageUnread >= MESSAGE_UNREAD_CAP
      ? messaging('navLabelMany')
      : messageUnread > 0
        ? messaging('navLabelUnread', { count: messageUnread })
        : messaging('navLabel');
  const closeMenu = () => setMenu({ open: false, path: pathname });
  const menuCurrent =
    [...menuExplore, PROFILE_ITEM, ACCOUNT_ITEM].some((item) => isCurrent(pathname, item.href)) ||
    isCurrent(pathname, '/bildirimler') ||
    (showAdmin && isCurrent(pathname, '/yonetim'));

  /** Alt çubuğun beşinci öğesi: bir sayfa değil alt sayfa açar; menüdeki bir ekran açıkken etkin görünür. */
  const menuTab = (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={menuOpen}
      aria-current={menuCurrent ? 'true' : undefined}
      onClick={() => setMenu({ open: true, path: pathname })}
      className={cn(
        'press-control inline-flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-control px-1 py-1 text-xs font-semibold @max-[416px]:px-0',
        menuCurrent
          ? 'bg-primary-soft text-on-primary-soft'
          : 'text-fg-muted hover:bg-surface-strong',
      )}
    >
      <span className="relative inline-flex">
        <MenuIcon />
        {messageUnread > 0 && (
          <span
            data-testid="menu-message-dot"
            aria-hidden="true"
            className="absolute -top-0.5 -right-1 size-2.5 rounded-full bg-accent ring-2 ring-surface"
          />
        )}
      </span>
      <span className="max-w-full break-words text-center leading-[1.125] @max-[416px]:whitespace-nowrap @max-[416px]:text-[12px] @max-[416px]:tracking-[-0.05em]">
        {t('shortItems.menu')}
      </span>
    </button>
  );

  function renderMenuItem(item: { id: NavId; href: string; icon: ReactNode }) {
    const current = isCurrent(pathname, item.href);
    return (
      <Link
        href={item.href}
        aria-label={item.id === 'messages' ? messageLabel : undefined}
        aria-current={current ? 'page' : undefined}
        onClick={closeMenu}
        className={cn(
          'press-control inline-flex min-h-12 w-full items-center gap-3 rounded-control px-3 text-base font-medium',
          current ? 'bg-primary-soft text-on-primary-soft' : 'text-fg hover:bg-surface-strong',
        )}
      >
        {item.icon}
        <span>{t(`items.${item.id}`)}</span>
        {item.id === 'messages' && <MessageCountPill count={messageUnread} />}
      </Link>
    );
  }

  function renderSideItem(item: { id: NavId; href: string; icon: ReactNode }) {
    const current = isCurrent(pathname, item.href);
    return (
      <Link
        href={item.href}
        aria-label={item.id === 'messages' ? messageLabel : undefined}
        aria-current={current ? 'page' : undefined}
        className={sideLinkClasses(current)}
      >
        {item.icon}
        <span>{t(`items.${item.id}`)}</span>
        {item.id === 'messages' && <MessageCountPill count={messageUnread} />}
      </Link>
    );
  }

  function standingText(membership: NonNullable<ShellUser['membership']>): string | null {
    switch (membership.standing) {
      case 'GRADE':
        return t('userCard.grade', { grade: membership.grade ?? 0 });
      case 'PREPARATORY':
        return t('userCard.preparatory');
      case 'ALUMNI':
        return t('userCard.alumni');
      case 'ACADEMIC':
        return t('userCard.academic');
      default:
        return null;
    }
  }
  const membershipLine = shellUser?.membership
    ? [shellUser.membership.departmentCode, standingText(shellUser.membership)]
        .filter(Boolean)
        .join(' · ')
    : null;

  const accountAvatar = shellUser ? (
    <Link
      href="/hesap"
      aria-label={t('accountLink')}
      className="press-control inline-flex size-11 items-center justify-center rounded-full"
    >
      <Avatar src={shellUser.photoSrc} name={shellUser.name} size="sm" decorative />
    </Link>
  ) : null;

  return (
    <UnreadProvider initial={unreadNotifications} refreshEnabled={canRefreshNotifications}>
      <div className="min-h-dvh lg:pl-[15.75rem]" data-no-nav={consentPending ? 'true' : undefined}>
        <SkipLink className="lg:focus:top-2 lg:focus:left-[16.25rem]">
          {t('skipToContent')}
        </SkipLink>

        <aside className="fixed inset-y-0 left-0 hidden w-[15.75rem] flex-col gap-6 border-r border-side-line bg-side-bg px-4 py-6 text-side-fg lg:flex">
          <Link
            href="/"
            className="press-control inline-flex min-h-11 items-center px-3 outline-side-fg"
          >
            <BrandLogo className="h-8 w-auto" label={t('brand')} variant="on-dark" />
          </Link>
          <nav
            aria-label={t('labelSide')}
            hidden={consentPending}
            className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto"
          >
            <ul className="flex flex-col gap-0.5">
              {mainItems.map((item) => (
                <li key={item.id}>{renderSideItem(item)}</li>
              ))}
            </ul>
            <p
              id="side-group-account"
              className="px-3 pt-5 pb-1.5 text-[0.6875rem] font-semibold tracking-[0.08em] text-side-muted uppercase"
            >
              {t('groups.account')}
            </p>
            <ul aria-labelledby="side-group-account" className="flex flex-col gap-0.5">
              <li>
                <NotificationBell
                  initial={unreadNotifications}
                  layout="side"
                  refreshEnabled={canRefreshNotifications}
                />
              </li>
              <li>{renderSideItem(PROFILE_ITEM)}</li>
              <li>{renderSideItem(ACCOUNT_ITEM)}</li>
            </ul>
            {showAdmin && (
              <>
                <p
                  id="side-group-admin"
                  className="px-3 pt-5 pb-1.5 text-[0.6875rem] font-semibold tracking-[0.08em] text-side-muted uppercase"
                >
                  {t('groups.admin')}
                </p>
                <ul aria-labelledby="side-group-admin" className="flex flex-col gap-0.5">
                  <li>
                    <Link
                      href="/yonetim"
                      aria-current={isCurrent(pathname, '/yonetim') ? 'page' : undefined}
                      className={sideLinkClasses(isCurrent(pathname, '/yonetim'))}
                    >
                      <InboxIcon />
                      <span>{t('admin')}</span>
                    </Link>
                  </li>
                </ul>
              </>
            )}
          </nav>
          {shellUser && !consentPending && (
            <Link
              href="/hesap"
              aria-label={t('userCard.link', { name: shellUser.name })}
              aria-current={isCurrent(pathname, '/hesap') ? 'page' : undefined}
              className="press-control flex items-center gap-3 rounded-control bg-side-foot p-3 outline-side-fg hover:bg-side-active"
            >
              <Avatar src={shellUser.photoSrc} name={shellUser.name} size="sm" decorative />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-side-fg">{shellUser.name}</p>
                {membershipLine && (
                  <p className="truncate text-xs text-side-muted">{membershipLine}</p>
                )}
              </div>
            </Link>
          )}
        </aside>

        <div className="flex min-h-dvh min-w-0 flex-col">
          <header
            data-app-header=""
            className="sticky top-0 z-30 flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-border bg-bg px-4 py-1 lg:hidden"
          >
            <Link href="/" className="press-control inline-flex min-h-11 items-center">
              <BrandLogo className="h-7 w-auto" label={t('brand')} />
            </Link>
            <div className="flex items-center gap-1">
              {/* Tema düğmesi onay beklerken de görünür (görünüm tercihi onaya bağlı değildir). */}
              <ThemeToggle labels={themeLabels} />
              {tools && (
                <>
                  <NotificationBell
                    initial={unreadNotifications}
                    layout="header"
                    refreshEnabled={canRefreshNotifications}
                  />
                  {accountAvatar}
                </>
              )}
            </div>
          </header>

          <header
            data-app-header=""
            className="sticky top-0 z-30 hidden h-[4.5rem] items-center gap-3.5 border-b border-border bg-bg px-8 lg:flex"
          >
            {tools && (
              <form
                role="search"
                action="/deneyimler"
                method="get"
                className="relative w-full max-w-[28.75rem]"
              >
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-subtle" />
                <input
                  type="search"
                  name="q"
                  aria-label={t('search.label')}
                  placeholder={t('search.placeholder')}
                  minLength={SEARCH_QUERY_MIN}
                  maxLength={SEARCH_QUERY_MAX}
                  autoComplete="off"
                  className="block min-h-11 w-full rounded-control border border-border-control bg-surface py-2 pr-3 pl-10 text-[0.9375rem] text-fg placeholder:text-fg-subtle"
                />
              </form>
            )}
            <div className="ml-auto flex items-center gap-3">
              {/* Tema düğmesi onay beklerken de görünür (görünüm tercihi onaya bağlı değildir). */}
              <ThemeToggle labels={themeLabels} className="border border-border bg-surface" />
              {tools && (
                <>
                  <NotificationBell
                    initial={unreadNotifications}
                    layout="icon"
                    refreshEnabled={canRefreshNotifications}
                  />
                  {accountAvatar}
                </>
              )}
            </div>
          </header>

          <KeyboardState />
          <main
            id="main-content"
            tabIndex={-1}
            style={{ '--bottom-nav-height': `${bottomNavHeight}px` } as CSSProperties}
            className={cn(
              'outline-none lg:pb-0',
              consentPending
                ? 'pb-[calc(env(safe-area-inset-bottom)+var(--action-bar-h,0px))]'
                : 'pb-[calc(max(calc(4.5rem+env(safe-area-inset-bottom)),var(--bottom-nav-height))+var(--action-bar-h,0px))]',
            )}
          >
            {/* Masaüstünde içerik yan menünün sağındaki alanda ORTALANIR (kart 561): kap `mx-auto`, kapın doğrudan çocukları (dar sayfa kökleri:
                max-w-2xl/3xl/4xl) kendi genişliğinde ortada durur; geniş liste sayfaları (genişlik 100%) aynen doludur. */}
            <div className="app-content mx-auto w-full max-w-[80rem] px-4 pt-4 pb-6 lg:px-8 lg:pt-7 lg:pb-10 [&>*]:mx-auto">
              {children}
            </div>
          </main>
        </div>

        {!consentPending && (
          <nav
            data-bottom-nav
            ref={setBottomNav}
            aria-label={t('labelBottom')}
            className="@container fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
          >
            <ul className="grid grid-cols-5 gap-0.5 px-1 pt-1 @max-[416px]:gap-[2px] @max-[416px]:px-[4px]">
              {TAB_ITEMS.map((item) => (
                <li key={item.id}>{renderTab(item)}</li>
              ))}
              <li>{menuTab}</li>
            </ul>
          </nav>
        )}

        {!consentPending && (
          <Sheet open={menuOpen} onClose={closeMenu} title={t('menu.title')}>
            <nav aria-label={t('menu.title')} className="flex flex-col gap-5">
              <div>
                <p
                  id="menu-group-explore"
                  className="px-3 pb-1.5 text-xs font-semibold tracking-[0.08em] text-fg-muted uppercase"
                >
                  {t('groups.explore')}
                </p>
                <ul aria-labelledby="menu-group-explore" className="flex flex-col gap-0.5">
                  {menuExplore.map((item) => (
                    <li key={item.id}>{renderMenuItem(item)}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p
                  id="menu-group-account"
                  className="px-3 pb-1.5 text-xs font-semibold tracking-[0.08em] text-fg-muted uppercase"
                >
                  {t('groups.account')}
                </p>
                <ul aria-labelledby="menu-group-account" className="flex flex-col gap-0.5">
                  <li>
                    <NotificationBell
                      initial={unreadNotifications}
                      layout="row"
                      refreshEnabled={canRefreshNotifications}
                      onNavigate={closeMenu}
                    />
                  </li>
                  <li>{renderMenuItem(PROFILE_ITEM)}</li>
                  <li>{renderMenuItem(ACCOUNT_ITEM)}</li>
                </ul>
              </div>
              {showAdmin && (
                <div>
                  <p
                    id="menu-group-admin"
                    className="px-3 pb-1.5 text-xs font-semibold tracking-[0.08em] text-fg-muted uppercase"
                  >
                    {t('groups.admin')}
                  </p>
                  <ul aria-labelledby="menu-group-admin" className="flex flex-col gap-0.5">
                    <li>
                      <Link
                        href="/yonetim"
                        aria-current={isCurrent(pathname, '/yonetim') ? 'page' : undefined}
                        onClick={closeMenu}
                        className={cn(
                          'press-control inline-flex min-h-12 w-full items-center gap-3 rounded-control px-3 text-base font-medium',
                          isCurrent(pathname, '/yonetim')
                            ? 'bg-primary-soft text-on-primary-soft'
                            : 'text-fg hover:bg-surface-strong',
                        )}
                      >
                        <InboxIcon />
                        <span>{t('admin')}</span>
                      </Link>
                    </li>
                  </ul>
                </div>
              )}
            </nav>
          </Sheet>
        )}
      </div>
    </UnreadProvider>
  );
}
