import 'server-only';
import type { PrismaClient } from '@/generated/prisma/client';
import { resolveHavuzReportSchema, type ResolveHavuzReportInput } from '@/contracts/havuz';
import { codedConflict, codedNotFound } from '@/lib/errors';
import { covers, loadAnyAdmin, TX_OPTIONS } from './admin-access';
import { recordAdminAction } from './audit';
import { reconcileHavuzAnswerAwards, revokeHavuzSource } from './havuz-points';

/** Şikâyet ve hedef güncel bölüm kapsamıyla aynı işlemde incelenir; raportör kimliği dönmez. */
export async function resolveHavuzReport(
  db: PrismaClient,
  adminId: string,
  input: ResolveHavuzReportInput,
  now = new Date(),
) {
  const parsed = resolveHavuzReportSchema.parse(input);
  return db.$transaction(async (tx) => {
    const admin = await loadAnyAdmin(tx, adminId, now);
    await tx.$queryRaw`SELECT "id" FROM "HavuzReport" WHERE "id" = ${parsed.id} FOR UPDATE`;
    const report = await tx.havuzReport.findUnique({
      where: { id: parsed.id },
      include: { question: true, answer: true },
    });
    const target = report?.question ?? report?.answer;
    if (!report || !target || !(await covers(tx, admin, target.departmentIdAtWrite)))
      throw codedNotFound('RESOURCE_NOT_FOUND');
    if (report.status !== 'OPEN') throw codedConflict('VALIDATION_INVALID');
    if (parsed.decision === 'REMOVE') {
      if (report.question) {
        const question = report.question;
        await tx.$queryRaw`SELECT "id" FROM "HavuzQuestion" WHERE "id" = ${question.id} FOR UPDATE`;
        const answers = await tx.havuzAnswer.findMany({
          where: { questionId: question.id },
          select: { id: true },
        });
        await revokeHavuzSource(tx, 'FAQ_REQUEST', [question.id], now);
        await revokeHavuzSource(
          tx,
          'FAQ_ANSWER',
          answers.map((answer) => answer.id),
          now,
        );
        await tx.havuzQuestion.update({ where: { id: question.id }, data: { status: 'REJECTED' } });
      } else if (report.answer) {
        const answer = report.answer;
        // Puan uzlaştırması ve hesap silme aynı kullanıcı → cevap kilit sırasını izler.
        if (answer.authorId)
          await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${answer.authorId} FOR SHARE`;
        await tx.$queryRaw`SELECT "id" FROM "HavuzAnswer" WHERE "id" = ${answer.id} FOR UPDATE`;
        await revokeHavuzSource(tx, 'FAQ_ANSWER', [answer.id], now);
        await tx.havuzAnswer.update({
          where: { id: answer.id },
          data: { status: 'REJECTED', isSelected: false },
        });
        await reconcileHavuzAnswerAwards(tx, answer.questionId, answer.authorId, now);
      }
    }
    await tx.havuzReport.update({
      where: { id: report.id },
      data: { status: parsed.decision === 'REMOVE' ? 'RESOLVED' : 'DISMISSED', reviewedAt: now },
    });
    await recordAdminAction(tx, {
      actor: admin,
      action: 'REPORT_RESOLVE',
      targetType: 'REPORT',
      targetId: report.id,
      reason: parsed.reason,
    });
    return { resolved: true };
  }, TX_OPTIONS);
}
