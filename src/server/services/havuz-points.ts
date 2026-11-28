import 'server-only';
import type { Prisma } from '@/generated/prisma/client';
import { awardPoint } from './points';

type Tx = Prisma.TransactionClient;
type Answer = { id: string; authorId: string | null; isArchive: boolean; publishedAt: Date | null };
const revoked = { status: 'REVOKED' as const, revokedReason: 'HAVUZ_SELECTION_CHANGED' as const };

/** Seçim değişikliğinin geri alması, yöneticinin ayrı bir nedenle iptal ettiği puanı geri açmaz. */
export async function setHavuzAnswerAward(
  tx: Tx,
  answer: Answer,
  questionAuthorId: string | null,
  selected: boolean,
  now: Date,
) {
  if (!answer.authorId || answer.isArchive || answer.authorId === questionAuthorId) return;
  const action = selected
    ? ('FAQ_ANSWER_SELECTED' as const)
    : ('FAQ_ANSWER_PARTICIPATION' as const);
  const opposite = selected
    ? ('FAQ_ANSWER_PARTICIPATION' as const)
    : ('FAQ_ANSWER_SELECTED' as const);
  await tx.pointEntry.updateMany({
    where: {
      userId: answer.authorId,
      sourceType: 'FAQ_ANSWER',
      sourceId: answer.id,
      action: opposite,
      status: { in: ['PENDING', 'FINAL'] },
    },
    data: { ...revoked, revokedAt: now },
  });
  const key = {
    userId: answer.authorId,
    action,
    sourceType: 'FAQ_ANSWER' as const,
    sourceId: answer.id,
  };
  const old = await tx.pointEntry.findUnique({
    where: { userId_action_sourceType_sourceId: key },
    select: { id: true, status: true, revokedReason: true, finalizesAt: true },
  });
  if (!old) {
    await awardPoint(tx, { ...key, eventAt: answer.publishedAt ?? now }, now);
  } else if (old.status === 'REVOKED' && old.revokedReason === 'HAVUZ_SELECTION_CHANGED') {
    const pending = old.finalizesAt !== null && old.finalizesAt > now;
    await tx.pointEntry.update({
      where: { id: old.id },
      data: {
        status: pending ? 'PENDING' : 'FINAL',
        revokedAt: null,
        revokedReason: null,
        revokedById: null,
        finalizedAt: pending ? null : old.finalizesAt ? now : null,
      },
    });
  }
}
export async function revokeHavuzSource(
  tx: Tx,
  sourceType: 'FAQ_ANSWER' | 'FAQ_REQUEST',
  sourceIds: string[],
  now: Date,
) {
  if (!sourceIds.length) return;
  await tx.pointEntry.updateMany({
    where: { sourceType, sourceId: { in: sourceIds }, status: { in: ['PENDING', 'FINAL'] } },
    data: { ...revoked, revokedAt: now },
  });
}
