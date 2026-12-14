import { getTranslations } from 'next-intl/server';
import { getDb } from '@/server/db';
import { Badge } from '@/components/ui';
import { MentorAvailabilityBadge } from '@/components/mentors/mentor-availability-badge';
import { MentorEntryPoints } from '@/components/mentors/mentor-entry-points';
import { getMentorEntryPoints } from '@/server/actions/mentor-directory';
import { ProfileView } from '@/components/profile/profile-view';
import { ErrorState } from '@/components/ui';
import { getCvReviewAvailability } from '@/server/actions/cv-review-request';
import { getMessageTarget } from '@/server/actions/messaging';
import { MessageLink } from '@/components/messages/message-link';
import { requestMemberProfile } from '@/app/detail-route';

export const dynamic = 'force-dynamic';
export default async function MemberProfilePage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  const result = await requestMemberProfile(userId).catch(() => null);
  if (!result) return <ErrorState errorCode="SERVER_UNEXPECTED" />;
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  const [entry, availability, messageTarget] = await Promise.all([
    getMentorEntryPoints({ userId }).catch(() => null),
    getCvReviewAvailability({ mentorId: userId }).catch(() => null),
    // "Mesaj gönder" yalnız yazılabilen kişide görünür (kendi profilin, kapalı istek ve erişilemeyen kişi dahil değil).
    getMessageTarget({ targetUserId: userId }).catch(() => null),
  ]);
  const canMessage = Boolean(messageTarget?.ok && messageTarget.data.mode !== 'UNAVAILABLE');
  const messageFirst =
    canMessage &&
    Boolean(
      entry?.ok && !entry.data.openRequestId && entry.data.appointment.reason === 'NO_OPEN_SLOT',
    );
  // Karttaki kural: saati olmayan mentorda "Müsait" rozeti çizilmez.
  const shownAvailability =
    entry?.ok && !(entry.data.availability?.available && !entry.data.nextSlotAt)
      ? entry.data.availability
      : undefined;
  const [count, t, feedback] = await Promise.all([
    getDb().referralClaim.count({
      where: {
        alumnusId: userId,
        approvedAt: { not: null },
        status: { notIn: ['CANCELLED', 'REJECTED'] },
      },
    }),
    getTranslations('referrals'),
    getTranslations('feedback'),
  ]);
  return (
    <ProfileView
      profile={result.data}
      badges={
        shownAvailability || (entry?.ok && entry.data.ratingSummary) || count > 0 ? (
          <span className="flex flex-wrap items-center gap-2">
            {shownAvailability && <MentorAvailabilityBadge availability={shownAvailability} />}
            {entry?.ok && entry.data.ratingSummary && (
              <Badge>
                {feedback('ratingSummary', {
                  average: new Intl.NumberFormat('tr-TR', {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  }).format(entry.data.ratingSummary.average),
                  count: entry.data.ratingSummary.count,
                })}
              </Badge>
            )}
            {count > 0 && <Badge>{t('profileCount', { count })}</Badge>}
          </span>
        ) : undefined
      }
      actions={
        entry?.ok || canMessage ? (
          <div className="flex flex-col gap-3">
            {entry?.ok && (
              <MentorEntryPoints
                userId={userId}
                entry={entry.data}
                cvAvailability={availability?.ok ? availability.data : null}
                messageFirst={messageFirst}
              />
            )}
            {canMessage && (
              <div>
                <MessageLink
                  userId={userId}
                  name={result.data.displayName}
                  variant={messageFirst ? 'primary' : 'secondary'}
                />
              </div>
            )}
          </div>
        ) : undefined
      }
    />
  );
}
