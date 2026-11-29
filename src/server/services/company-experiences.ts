import 'server-only';
import { z } from 'zod';
import type { Prisma, PrismaClient } from '@/generated/prisma/client';
import { codedNotFound } from '@/lib/errors';
import { processStepSchema } from '@/contracts/experience';
import { analyzeIdentity } from '../rules/faq';

/** Firmaya giden gövde beyaz listeyle kurulur; isim/kimlik içerebilen içerik gönderilmez. */
export async function companyExperiences(
  db: PrismaClient | Prisma.TransactionClient,
  departmentId: string,
  page = 1,
) {
  const department = await db.department.findUnique({
    where: { id: departmentId },
    select: { faculty: { select: { universityId: true } } },
  });
  if (!department) throw codedNotFound('RESOURCE_NOT_FOUND');
  // Yayından kaldırma veya düzenleme ile firma yanıtı aynı satır kilidi altında sıralanır.
  await db.$queryRaw`SELECT e."id" FROM "Experience" e
    JOIN "Department" d ON d."id" = e."departmentIdAtWrite"
    JOIN "Faculty" f ON f."id" = d."facultyId"
    WHERE e."status" = 'PUBLISHED' AND f."universityId" = ${department.faculty.universityId}
    ORDER BY e."id" FOR SHARE OF e`;
  const rows = await db.experience.findMany({
    where: {
      status: 'PUBLISHED',
      department: { faculty: { universityId: department.faculty.universityId } },
    },
    select: {
      id: true,
      type: true,
      departmentIdAtWrite: true,
      organizationName: true,
      whatLearned: true,
      advice: true,
      processSteps: true,
      interviewQuestions: true,
      termYear: true,
      termSeason: true,
      department: { select: { name: true } },
      author: {
        select: {
          id: true,
          name: true,
          email: true,
          deletedAt: true,
          memberships: {
            where: { endedAt: null, verificationStatus: 'VERIFIED' },
            select: { role: true, departmentId: true },
            orderBy: { createdAt: 'desc' },
          },
        },
      },
    },
    orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
  });
  const safe = rows.flatMap((row) => {
    // Yazar bağı kopmuş ya da anonimleştirilmişse metindeki eski adı doğrulamak mümkün değildir.
    if (!row.author || row.author.deletedAt) return [];
    const steps = z.array(processStepSchema).safeParse(row.processSteps);
    if (!steps.success) return [];
    const content = [
      row.organizationName ?? '',
      row.whatLearned,
      row.advice,
      ...row.interviewQuestions,
      ...steps.data.flatMap((step) => [step.title, step.description]),
    ].join('\n');
    const identity = analyzeIdentity(
      content,
      row.author ? [row.author.name] : [],
      row.author ? [row.author.id, row.author.email] : [],
    );
    if (identity.blocked || identity.warnings.length) return [];
    return [
      {
        id: row.id,
        type: row.type,
        organizationName: row.organizationName,
        whatLearned: row.whatLearned,
        advice: row.advice,
        processSteps: steps.data,
        interviewQuestions: row.interviewQuestions,
        termYear: row.termYear,
        termSeason: row.termSeason,
        departmentName: row.department.name,
        authorRole:
          row.author?.memberships.find(
            (membership) => membership.departmentId === row.departmentIdAtWrite,
          )?.role ?? null,
      },
    ];
  });
  return { items: safe.slice((page - 1) * 20, page * 20), total: safe.length, page };
}
