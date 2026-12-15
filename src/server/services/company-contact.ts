import 'server-only';
import { Prisma } from '@/generated/prisma/client';
import { CURRENT_CONSENT_VERSIONS } from '@/contracts/privacy';
import {
  companyContactPreviewSchema,
  companyContactSchema,
  companyContactTargetSchema,
  type CompanyContactInput,
  type CompanyContactTarget,
} from '@/contracts/company-seekers';
import { codedConflict, codedNotFound, codedValidation } from '@/lib/errors';
import { findSeekerByRef } from '../repositories/job-seekers';
import { companyMentorRanking } from './company-mentors';
import { requestableFieldsOf } from './contactRequest';
import { seekerCardFromRow } from './job-seekers';
import { stageNotification } from './notification-intent';
import { consumeRateLimit, RATE_LIMITS } from './rateLimit';
import { hasRequestBlock, lockRequestParticipants } from './request-block';

type Company = { userId: string; account: { id: string; departmentId: string } };
const unavailable = { canRequest: false, title: null, fields: [] } as const;

async function resolveTarget(
  tx: Prisma.TransactionClient,
  company: Company,
  input: CompanyContactTarget,
  now: Date,
) {
  const target = companyContactTargetSchema.parse(input);
  if (target.kind === 'MENTOR') {
    const mentors = await companyMentorRanking(tx, company.userId, company.account.departmentId);
    const mentor = mentors.find((row) => row.id === target.userId);
    if (!mentor) return null;
    const existing = await tx.contactRequest.findFirst({
      where: {
        requesterId: company.userId,
        targetId: mentor.id,
        source: 'PROFILE',
        status: { in: ['PENDING', 'APPROVED'] },
      },
      select: { id: true },
    });
    if (existing) return null;
    return { id: mentor.id, title: mentor.name, origin: null };
  }
  const department = await tx.department.findUnique({
    where: { id: company.account.departmentId },
    select: { faculty: { select: { universityId: true } } },
  });
  if (!department) return null;
  const query = {
    viewerId: company.userId,
    universityIds: [department.faculty.universityId],
    now,
    consentVersion: CURRENT_CONSENT_VERSIONS.JOB_SEEKER_VISIBILITY,
    companyConsentVersion: CURRENT_CONSENT_VERSIONS.JOB_SEEKER_COMPANY_VISIBILITY,
  };
  const first = await findSeekerByRef(tx, query, target.ref);
  if (!first) return null;
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${first.userId} FOR SHARE`;
  const current = await findSeekerByRef(tx, query, target.ref);
  if (!current) return null;
  const card = seekerCardFromRow(current, now);
  return {
    id: current.userId,
    title: card.headline ?? card.departmentName,
    origin: { title: card.headline ?? card.departmentName, organization: card.departmentName },
  };
}

export async function previewCompanyContact(
  tx: Prisma.TransactionClient,
  company: Company,
  input: CompanyContactTarget,
  now = new Date(),
) {
  await consumeRateLimit(tx, RATE_LIMITS.contactPreview, company.userId, now);
  const target = await resolveTarget(tx, company, input, now);
  const fields = await requestableFieldsOf(tx, target?.id ?? company.userId, now);
  if (
    !target ||
    target.id === company.userId ||
    fields.length === 0 ||
    (await hasRequestBlock(tx, company.userId, target.id))
  )
    return unavailable;
  return companyContactPreviewSchema.parse({ canRequest: true, title: target.title, fields });
}

export async function sendCompanyContact(
  tx: Prisma.TransactionClient,
  company: Company,
  input: CompanyContactInput,
  now = new Date(),
) {
  const parsed = companyContactSchema.parse(input);
  const target = await resolveTarget(tx, company, parsed.target, now);
  if (!target || target.id === company.userId) throw codedNotFound('RESOURCE_NOT_FOUND');
  await lockRequestParticipants(tx, company.userId, target.id);
  if (await hasRequestBlock(tx, company.userId, target.id))
    throw codedNotFound('RESOURCE_NOT_FOUND');
  const allowed = await requestableFieldsOf(tx, target.id, now);
  if (parsed.fields.some((field) => !allowed.includes(field)))
    throw codedValidation('CONTACT_FIELD_NOT_REQUESTABLE');
  await consumeRateLimit(tx, RATE_LIMITS.companyContact, company.userId, now);
  try {
    const row = await tx.contactRequest.create({
      data: {
        requesterId: company.userId,
        requesterCompanyId: company.account.id,
        targetId: target.id,
        fields: parsed.fields,
        message: parsed.message ?? null,
        ...(target.origin
          ? {
              source: 'SEEKER_PROFILE' as const,
              sourceTitle: target.origin.title,
              sourceOrganization: target.origin.organization,
            }
          : {}),
      },
      select: { id: true },
    });
    await stageNotification(tx, target.id, {
      type: 'generic',
      event: 'contact',
      eventId: row.id,
      path: '/hesap/iletisim',
    });
    return { requestId: row.id, status: 'PENDING' as const };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
      throw codedConflict('CONTACT_REQUEST_ALREADY_OPEN');
    throw error;
  }
}
