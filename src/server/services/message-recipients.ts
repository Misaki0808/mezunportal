import 'server-only';

import {
  messageRecipientQuerySchema,
  messageRecipientsSchema,
  type MessageRecipient,
} from '@/contracts/messaging';
import type { Prisma, PrismaClient } from '@/generated/prisma/client';

import type { Actor } from '../permissions/actor';
import { evaluateAccess } from '../rules/authorization';
import { visibleAlumniWhere } from './alumni-directory';
import { namedSeekersForMember } from './job-seekers';
import { matchingUserNames } from '../repositories/turkish-filters';
import { REACHABLE_SELECT, availableMessageTargets } from './messaging';
import { notSuspended, visibleMentorWhere } from './mentor-directory';
import { photoSources } from './photo-presentation';
import { requireConsent } from './privacy';
import { consumeRateLimit, RATE_LIMITS } from './rateLimit';
import { viewerUniversityIds } from './search';

const RECIPIENT_PAGE_SIZE = 20;
const RECIPIENT_BATCH_SIZE = 60;

/** Same university boundary as member profiles. The picker never returns contact fields. */
export async function searchMessageRecipients(
  db: PrismaClient,
  actor: Actor,
  query: string,
  now: Date = new Date(),
): Promise<MessageRecipient[]> {
  const name = messageRecipientQuerySchema.parse(query);
  await requireConsent(db, actor.userId);
  await consumeRateLimit(db, RATE_LIMITS.messageRecipientSearch, actor.userId, now);
  const universityIds = await viewerUniversityIds(db, actor);
  if (universityIds.length === 0) return [];
  const matchingIds = await matchingUserNames(db, name, universityIds);
  if (matchingIds.length === 0) return [];

  const canUseDirectory = evaluateAccess(actor.facts, { action: 'directoryUse' }).allowed;
  const visible: Prisma.UserWhereInput[] = [
    {
      conversationMemberships: {
        some: {
          conversation: {
            status: { in: ['REQUESTED', 'ACCEPTED'] },
            members: { some: { userId: actor.userId } },
          },
        },
      },
    },
    { mentorAppointments: { some: { menteeId: actor.userId } } },
    { menteeAppointments: { some: { mentorId: actor.userId } } },
  ];
  if (canUseDirectory) {
    visible.push(
      { mentorProfile: { is: visibleMentorWhere(universityIds, actor.userId, {}, now) } },
      visibleAlumniWhere(actor.userId, universityIds, now),
    );
  }

  const seekerIds = await namedSeekersForMember(db, actor, matchingIds, now);
  if (seekerIds.length > 0) {
    visible.push({
      id: { in: seekerIds },
      receivedContactRequests: {
        some: { requesterId: actor.userId, source: 'SEEKER_PROFILE', status: 'APPROVED' },
      },
    });
  }

  const where: Prisma.UserWhereInput = {
    id: { in: matchingIds, not: actor.userId },
    deletedAt: null,
    ...notSuspended(now),
    OR: visible,
    memberships: {
      some: {
        endedAt: null,
        verificationStatus: 'VERIFIED',
        department: { faculty: { universityId: { in: universityIds } } },
      },
    },
  };
  const results: MessageRecipient[] = [];
  let cursor: string | undefined;
  while (results.length < RECIPIENT_PAGE_SIZE) {
    const batch = await db.user.findMany({
      where,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: RECIPIENT_BATCH_SIZE,
      select: REACHABLE_SELECT,
    });
    const available = await availableMessageTargets(db, actor.userId, batch, now);
    for (const target of batch) {
      const conversationId = available.get(target.id);
      if (conversationId !== undefined)
        results.push({ userId: target.id, name: target.name, conversationId });
      if (results.length === RECIPIENT_PAGE_SIZE) break;
    }
    if (batch.length < RECIPIENT_BATCH_SIZE) break;
    cursor = batch.at(-1)!.id;
  }
  const photos = await photoSources(
    db,
    results.map((item) => item.userId),
    { viewerId: actor.userId },
    now,
  );
  return messageRecipientsSchema.parse(
    results.map((item) => ({ ...item, photoSrc: photos.get(item.userId) })),
  );
}
