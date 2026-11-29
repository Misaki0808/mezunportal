import 'server-only';
import type { Prisma } from '@/generated/prisma/client';
import { companyPostingSchema, type CompanyPostingInput } from '@/contracts/company-postings';
import { jobPostingContentSchema } from '@/contracts/job-postings';
import { codedConflict, codedNotFound, codedValidation } from '@/lib/errors';
import { deadlineProblem, istanbulDay } from '../rules/jobPosting';
import { MY_POSTING_SELECT, projectMyPosting } from './job-postings';
import { consumeRateLimit, RATE_LIMITS } from './rateLimit';

type Company = { userId: string; account: { id: string; companyId: string; departmentId: string } };
export async function createCompanyPosting(
  tx: Prisma.TransactionClient,
  company: Company,
  input: CompanyPostingInput,
  now = new Date(),
) {
  const parsed = companyPostingSchema.parse(input);
  const organization = await tx.company.findUnique({
    where: { id: company.account.companyId },
    select: { name: true },
  });
  if (!organization) throw codedNotFound('RESOURCE_NOT_FOUND');
  const complete = jobPostingContentSchema.safeParse({
    ...parsed,
    organizationName: organization.name,
    companyId: company.account.companyId,
    applyMethod: 'URL',
    targetDepartmentIds: [company.account.departmentId],
    tagIds: [],
    targetGrades: [],
  });
  if (!complete.success) throw codedValidation('JOB_POSTING_INCOMPLETE');
  if (deadlineProblem(complete.data.deadlineOn, istanbulDay(now)))
    throw codedValidation('JOB_POSTING_DEADLINE_INVALID');
  await consumeRateLimit(tx, RATE_LIMITS.jobPostingSubmit, company.userId, now);
  const row = await tx.jobPosting.create({
    data: {
      authorId: company.userId,
      companyAccountId: company.account.id,
      companyId: company.account.companyId,
      departmentIdAtWrite: company.account.departmentId,
      organizationName: organization.name,
      kind: complete.data.kind,
      title: complete.data.title,
      location: complete.data.location ?? null,
      isRemote: complete.data.isRemote,
      description: complete.data.description,
      applyMethod: 'URL',
      applyUrl: complete.data.applyUrl!,
      deadlineOn: new Date(`${complete.data.deadlineOn}T00:00:00Z`),
      status: 'PENDING',
      submittedAt: now,
      targets: { create: [{ departmentId: company.account.departmentId }] },
    },
    select: { id: true },
  });
  return { postingId: row.id, status: 'PENDING' as const };
}
export async function listCompanyPostings(tx: Prisma.TransactionClient, company: Company) {
  const rows = await tx.jobPosting.findMany({
    where: { companyAccountId: company.account.id, authorId: company.userId },
    select: MY_POSTING_SELECT,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  return rows.map(projectMyPosting);
}
export async function closeCompanyPosting(
  tx: Prisma.TransactionClient,
  company: Company,
  postingId: string,
  now = new Date(),
) {
  const updated = await tx.jobPosting.updateMany({
    where: {
      id: postingId,
      companyAccountId: company.account.id,
      authorId: company.userId,
      status: { in: ['PENDING', 'PUBLISHED'] },
    },
    data: { status: 'CLOSED', endedAt: now },
  });
  if (!updated.count) {
    const exists = await tx.jobPosting.findFirst({
      where: { id: postingId, companyAccountId: company.account.id, authorId: company.userId },
      select: { id: true },
    });
    if (!exists) throw codedNotFound('RESOURCE_NOT_FOUND');
    throw codedConflict('JOB_POSTING_NOT_OPEN');
  }
  return { postingId, status: 'CLOSED' as const };
}
