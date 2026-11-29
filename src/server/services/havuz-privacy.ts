import 'server-only';
import type { Prisma } from '@/generated/prisma/client';
import messages from '../../../messages/tr.json';
import type { PublishedContentChoice } from './accountDeletion';
import { revokeHavuzSource } from './havuz-points';

/** Hesabı silinen yazarın bekleyenleri yok edilir; yayınlı içeriği seçimine göre kaldırılır veya kimlikten ayrılır. */
export async function eraseHavuzContent(
  tx: Prisma.TransactionClient,
  userId: string,
  choice: PublishedContentChoice,
) {
  const now = new Date();
  const questions = await tx.havuzQuestion.findMany({
    where: { authorId: userId },
    select: { id: true, status: true },
  });
  const answers = await tx.havuzAnswer.findMany({
    where: { authorId: userId },
    select: { id: true, status: true },
  });
  const removeQuestions = questions
    .filter((row) => row.status !== 'PUBLISHED' || choice === 'DELETE')
    .map((row) => row.id);
  const removeAnswers = answers
    .filter((row) => row.status !== 'PUBLISHED' || choice === 'DELETE')
    .map((row) => row.id);
  const related = await tx.havuzAnswer.findMany({
    where: { questionId: { in: removeQuestions } },
    select: { id: true },
  });
  await revokeHavuzSource(tx, 'FAQ_REQUEST', removeQuestions, now);
  await revokeHavuzSource(
    tx,
    'FAQ_ANSWER',
    [...removeAnswers, ...related.map((row) => row.id)],
    now,
  );
  await tx.havuzQuestion.updateMany({
    where: { id: { in: removeQuestions } },
    data: {
      status: 'DELETED',
      text: messages.privacyScreens.erasedPersonalText,
      authorId: null,
      authorRole: null,
    },
  });
  await tx.havuzAnswer.updateMany({
    where: { id: { in: removeAnswers } },
    data: {
      status: 'DELETED',
      text: messages.privacyScreens.erasedPersonalText,
      authorId: null,
      authorRole: null,
      isSelected: false,
    },
  });
  await tx.havuzQuestion.updateMany({
    where: { authorId: userId },
    data: { authorId: null, authorRole: null },
  });
  await tx.havuzAnswer.updateMany({
    where: { authorId: userId },
    data: { authorId: null, authorRole: null },
  });
  await tx.havuzInterest.deleteMany({ where: { userId } });
  await tx.havuzLike.deleteMany({ where: { userId } });
  await tx.havuzReport.updateMany({
    where: { reporterId: userId },
    data: { reporterId: null, reason: messages.privacyScreens.erasedPersonalText },
  });
}
