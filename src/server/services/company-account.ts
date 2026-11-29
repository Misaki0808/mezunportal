import 'server-only';
import type { PrismaClient } from '@/generated/prisma/client';
import {
  companyApplicationSchema,
  companyDecisionSchema,
  type CompanyApplication,
  type CompanyDecision,
} from '@/contracts/company-account';
import { codedConflict, codedForbidden, codedNotFound, codedValidation } from '@/lib/errors';
import { loadActor } from '../permissions/actor';
import { evaluateAccess } from '../rules/authorization';
import { isCorporateEmail } from '../rules/company-account';
import { normalizeName } from '../rules/dictionary';
import { maskEmail } from '../rules/maskEmail';
import { covers, loadAnyAdmin, TX_OPTIONS } from './admin-access';
import { recordAdminAction } from './audit';
import { requireConsent } from './privacy';

/** E-posta oturum sahibinden alınır; istemcinin rol/kimlik veya doğrulama beyanına güvenilmez. */
export async function applyForCompany(
  db: PrismaClient,
  userId: string,
  input: CompanyApplication,
  now = new Date(),
) {
  const parsed = companyApplicationSchema.parse(input);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const actor = await loadActor(tx, userId, now);
    const access = evaluateAccess(actor?.facts ?? null, { action: 'selfProfile' });
    if (!actor || !access.allowed) throw codedForbidden('AUTH_FORBIDDEN');
    if (actor.facts.memberships.some((membership) => membership.endedAt === null))
      throw codedForbidden('AUTH_FORBIDDEN');
    await requireConsent(tx, userId);
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { email: true, emailVerified: true },
    });
    if (!user?.emailVerified || !isCorporateEmail(user.email))
      throw codedForbidden('EMAIL_DOMAIN_NOT_ALLOWED');
    const department = await tx.department.findUnique({
      where: { id: parsed.departmentId },
      select: { id: true, isActive: true },
    });
    if (!department?.isActive) throw codedNotFound('RESOURCE_NOT_FOUND');
    const existing = await tx.companyAccount.findUnique({
      where: { userId },
      select: { status: true },
    });
    if (existing && existing.status !== 'REJECTED') throw codedConflict('VALIDATION_INVALID');
    const normalizedName = normalizeName(parsed.companyName, 'COMPANY');
    if (!normalizedName) throw codedValidation('VALIDATION_INVALID');
    const company = await tx.company.upsert({
      where: { normalizedName },
      create: { name: parsed.companyName, normalizedName, aliases: [] },
      update: {},
      select: { id: true },
    });
    const account = await tx.companyAccount.upsert({
      where: { userId },
      create: {
        userId,
        companyId: company.id,
        departmentId: department.id,
        contactTitle: parsed.contactTitle,
      },
      update: {
        companyId: company.id,
        departmentId: department.id,
        contactTitle: parsed.contactTitle,
        status: 'PENDING',
        reviewedAt: null,
        reviewedById: null,
        rejectReason: null,
      },
      select: { id: true, status: true },
    });
    return account;
  }, TX_OPTIONS);
}

/** Yetki ve hedef kapsamı karar işlemi içinde tekrar yüklenir; kayıt ve karar atomiktir. */
export async function decideCompanyApplication(
  db: PrismaClient,
  adminId: string,
  input: CompanyDecision,
  now = new Date(),
) {
  const parsed = companyDecisionSchema.parse(input);
  return db.$transaction(async (tx) => {
    const admin = await loadAnyAdmin(tx, adminId, now);
    const before = await tx.companyAccount.findUnique({
      where: { id: parsed.id },
      select: { userId: true },
    });
    if (!before) throw codedNotFound('RESOURCE_NOT_FOUND');
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${before.userId} FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "CompanyAccount" WHERE "id" = ${parsed.id} FOR UPDATE`;
    const account = await tx.companyAccount.findUnique({
      where: { id: parsed.id },
      include: {
        user: {
          select: {
            email: true,
            emailVerified: true,
            deletedAt: true,
            banned: true,
            banExpires: true,
          },
        },
      },
    });
    if (!account || !(await covers(tx, admin, account.departmentId)))
      throw codedNotFound('RESOURCE_NOT_FOUND');
    if (account.status !== 'PENDING') throw codedConflict('VALIDATION_INVALID');
    if (
      account.user.deletedAt ||
      !account.user.emailVerified ||
      !isCorporateEmail(account.user.email) ||
      (account.user.banned && (!account.user.banExpires || account.user.banExpires > now))
    )
      throw codedForbidden('AUTH_FORBIDDEN');
    const active = await tx.membership.count({ where: { userId: account.userId, endedAt: null } });
    if (active) throw codedForbidden('AUTH_FORBIDDEN');
    const approved = parsed.decision === 'APPROVE';
    await tx.companyAccount.update({
      where: { id: account.id },
      data: {
        status: approved ? 'VERIFIED' : 'REJECTED',
        reviewedAt: now,
        reviewedById: adminId,
        rejectReason: approved ? null : parsed.reason,
      },
    });
    await recordAdminAction(tx, {
      actor: admin,
      action: approved ? 'COMPANY_APPROVE' : 'COMPANY_REJECT',
      targetType: 'COMPANY_ACCOUNT',
      targetId: account.id,
      reason: parsed.reason,
    });
    return { id: account.id, status: approved ? ('VERIFIED' as const) : ('REJECTED' as const) };
  }, TX_OPTIONS);
}

/** Kuyruk yalnız yöneticinin kapsamındaki bölümlere aittir. */
export async function listCompanyApplications(db: PrismaClient, adminId: string, now = new Date()) {
  return db.$transaction(async (tx) => {
    const admin = await loadAnyAdmin(tx, adminId, now);
    const { listManagedDepartmentIds } = await import('../permissions/scope');
    const departments = await listManagedDepartmentIds(tx, admin.facts);
    const rows = await tx.companyAccount.findMany({
      where: { status: 'PENDING', departmentId: { in: departments }, user: { deletedAt: null } },
      select: {
        id: true,
        contactTitle: true,
        createdAt: true,
        company: { select: { name: true } },
        department: { select: { name: true } },
        user: { select: { name: true, email: true } },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 100,
    });
    return rows.map(({ user, ...row }) => ({
      ...row,
      user: { name: user.name },
      maskedEmail: maskEmail(user.email),
    }));
  }, TX_OPTIONS);
}
