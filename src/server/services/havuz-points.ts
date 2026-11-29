import 'server-only';
import type { Prisma } from '@/generated/prisma/client';
import { awardPoint, type AwardInput } from './points';
import { accountStatusOf } from '../rules/authorization';

type Tx = Prisma.TransactionClient;
const revoked = { status: 'REVOKED' as const, revokedReason: 'HAVUZ_SELECTION_CHANGED' as const };

/** Yalnız Havuz seçimi nedeniyle geri alınmış puan yeniden açılır; yönetici/ihlal kararı açılmaz. */
async function restoreOrAward(tx: Tx, input: AwardInput, now: Date) {
  const key = {
    userId: input.userId,
    action: input.action,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
  };
  const old = await tx.pointEntry.findUnique({
    where: { userId_action_sourceType_sourceId: key },
    select: { id: true, status: true, revokedReason: true, finalizesAt: true },
  });
  if (!old) return awardPoint(tx, input, now);
  if (old.status !== 'REVOKED' || old.revokedReason !== 'HAVUZ_SELECTION_CHANGED') return;
  const user = await tx.user.findUnique({
    where: { id: input.userId },
    select: { deletedAt: true, banned: true, banExpires: true },
  });
  if (!user || accountStatusOf(user, now) !== 'ACTIVE') return;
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

/** Eski SSS gibi soru başına bir yazar bir katılım puanı alır; seçilirse katılım yerine seçili puanı alır. */
export async function reconcileHavuzAnswerAwards(
  tx: Tx,
  questionId: string,
  authorId: string | null,
  now: Date,
) {
  if (!authorId) return;
  const question = await tx.havuzQuestion.findUnique({
    where: { id: questionId },
    select: { status: true, authorId: true },
  });
  const answers = await tx.havuzAnswer.findMany({
    where: { questionId, authorId, isArchive: false },
    select: { id: true, status: true, isSelected: true, publishedAt: true },
  });
  const eligible = question?.status === 'PUBLISHED' && question.authorId !== authorId;
  const published = eligible ? answers.filter((answer) => answer.status === 'PUBLISHED') : [];
  const selected = published.find((answer) => answer.isSelected);
  const ids = answers.map((answer) => answer.id);
  if (ids.length)
    await tx.pointEntry.updateMany({
      where: {
        userId: authorId,
        action: 'FAQ_ANSWER_SELECTED',
        sourceType: 'FAQ_ANSWER',
        sourceId: { in: ids },
        ...(selected ? { NOT: { sourceId: selected.id } } : {}),
        status: { in: ['PENDING', 'FINAL'] },
      },
      data: { ...revoked, revokedAt: now },
    });
  if (!published.length || selected)
    await tx.pointEntry.updateMany({
      where: {
        userId: authorId,
        action: 'FAQ_ANSWER_PARTICIPATION',
        sourceType: 'FAQ_REQUEST',
        sourceId: questionId,
        status: { in: ['PENDING', 'FINAL'] },
      },
      data: { ...revoked, revokedAt: now },
    });
  if (selected) {
    await restoreOrAward(
      tx,
      {
        userId: authorId,
        action: 'FAQ_ANSWER_SELECTED',
        sourceType: 'FAQ_ANSWER',
        sourceId: selected.id,
        eventAt: selected.publishedAt ?? now,
      },
      now,
    );
  } else if (published.length) {
    await restoreOrAward(
      tx,
      {
        userId: authorId,
        action: 'FAQ_ANSWER_PARTICIPATION',
        sourceType: 'FAQ_REQUEST',
        sourceId: questionId,
        eventAt: published[0]!.publishedAt ?? now,
      },
      now,
    );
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
