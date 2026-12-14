import type { ReactNode } from 'react';
import { unstable_rethrow } from 'next/navigation';

import { hasAdminAccess } from './admin-access';
import { AppShellClient } from './app-shell-client';
import { navAudience } from './nav-audience';
import { isCodedError } from '@/lib/errors';
import { getDb } from '@/server/db';
import { requireUser, requireUserWithoutConsent } from '@/server/permissions';
import { canUseCourseGuide } from '@/server/permissions/course-guide-access';
import { countPendingRequests } from '@/server/services/home';
import { countMyUnread } from '@/server/services/inbox';
import { countUnread as countUnreadMessages } from '@/server/services/messaging';
import { getShellUser } from '@/server/services/shell-user';

/** Yetkiyi istemci girdisinden değil sunucu korumalarından alır. */
export async function AppShell({ children }: { children: ReactNode }) {
  const [showAdmin, actor] = await Promise.all([
    hasAdminAccess(),
    requireUserWithoutConsent().catch((error: unknown) => {
      unstable_rethrow(error);
      return null;
    }),
  ]);
  // Firma hesabı üye kabuğunu ve bağlantılarını almaz; kendi gezinmesi portalındadır.
  if (actor) {
    const company = await getDb().companyAccount.findUnique({
      where: { userId: actor.userId },
      select: { id: true },
    });
    if (company) return children;
  }
  // Rozet süs bilgidir: sayım başarısız olursa sayfa açılır, rozet gizli kalır. Gezinme YALNIZ güncel onay eksikse
  // (CONSENT_REQUIRED) kapanır: veritabanı gibi başka bir hata gezinmeyi gizlememeli.
  let consented: Awaited<ReturnType<typeof requireUser>> | null = null;
  let consentPending = false;
  if (actor) {
    try {
      consented = await requireUser();
    } catch (error) {
      unstable_rethrow(error);
      consentPending = isCodedError(error) && error.code === 'CONSENT_REQUIRED';
    }
  }
  // Yan menü alt kartı da süstür: okunamazsa kart çizilmez, sayfa açılır.
  const [unread, shellUser, unreadMessages, pendingRequests] = consented
    ? await Promise.all([
        countMyUnread({ db: getDb() }, consented.userId).catch(() => 0),
        getShellUser({ db: getDb() }, consented.userId).catch(() => null),
        // Mesaj rozeti de süstür: sayım başarısız olursa sayfa açılır, rozet gizli kalır.
        countUnreadMessages(getDb(), consented.userId)
          .then((result) => result.unread)
          .catch(() => 0),
        // Bekleyen talep rozeti de süstür.
        countPendingRequests(getDb(), consented.userId).catch(() => 0),
      ])
    : [0, null, 0, 0];
  return (
    <AppShellClient
      showAdmin={showAdmin}
      // "Ders rehberi" yalnız erişebilen role görünür (hesap ayarlarıyla aynı koşul); yetkiyi sunucu verir.
      showCourseGuide={actor ? canUseCourseGuide(actor.facts) : false}
      signedIn={!!actor}
      // Oturum var ama güncel onay yok: onay ekranı dışındaki her sayfa onaya geri yollar; gezinme kapalı kalır.
      consentPending={consentPending}
      canRefreshNotifications={!!consented}
      unreadNotifications={unread}
      unreadMessages={unreadMessages}
      audience={navAudience(actor?.facts, showAdmin)}
      pendingRequests={pendingRequests}
      shellUser={shellUser}
    >
      {children}
    </AppShellClient>
  );
}
