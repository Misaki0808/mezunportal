import 'server-only';

import { codedForbidden } from '@/lib/errors';
import type { Prisma, PrismaClient } from '@/generated/prisma/client';
import { getDb } from '../db';
import { isCorporateEmail } from '../rules/company-account';
import { requireConsent } from '../services/privacy';
import { requireUserWithoutConsent } from './index';
import { loadActor, type Actor } from './actor';
import { evaluateAccess } from '../rules/authorization';

/** Firma yalnız bu açık kapsamla çalışır; üyelik korumaları değiştirilmez. */
export const COMPANY_CAPABILITIES = [
  'HOME',
  'MENTORS',
  'HAVUZ_READ',
  'HAVUZ_REPORT',
  'EXPERIENCE_READ',
  'CANDIDATES',
  'CONTACT',
  'EXTERNAL_POSTING',
  'ACCOUNT',
] as const;
export type CompanyCapability = (typeof COMPANY_CAPABILITIES)[number];

/** Aktif oturum, güncel rıza, doğrulanmış kurumsal e-posta ve ayrı onay kaydı birlikte zorunludur. */
async function checkCompany(
  db: PrismaClient | Prisma.TransactionClient,
  actor: Actor,
  capability: CompanyCapability,
) {
  if (!(COMPANY_CAPABILITIES as readonly string[]).includes(capability))
    throw codedForbidden('AUTH_FORBIDDEN');
  if (!evaluateAccess(actor.facts, { action: 'selfProfile' }).allowed)
    throw codedForbidden('AUTH_FORBIDDEN');
  await requireConsent(db, actor.userId);
  const user = await db.user.findUnique({
    where: { id: actor.userId },
    select: { email: true, emailVerified: true },
  });
  const account = await db.companyAccount.findUnique({
    where: { userId: actor.userId },
    select: { id: true, status: true, companyId: true, departmentId: true },
  });
  if (!user?.emailVerified || !isCorporateEmail(user.email) || account?.status !== 'VERIFIED')
    throw codedForbidden('AUTH_FORBIDDEN');
  // Firmanın hiçbir etkin üyeliği yoktur: ortak üye kapıları kazara erişim sağlamaz.
  if (actor.facts.memberships.some((membership) => membership.endedAt === null))
    throw codedForbidden('AUTH_FORBIDDEN');
  return { userId: actor.userId, account };
}

export async function requireVerifiedCompany(capability: CompanyCapability) {
  return checkCompany(getDb(), await requireUserWithoutConsent(), capability);
}

/** Veri ve yetki aynı kullanıcı kilidi altında okunur; askı, silme ve rıza geri alımıyla sıralanır. */
export async function withLockedCompany<T>(
  capability: CompanyCapability,
  read: (
    tx: Prisma.TransactionClient,
    company: Awaited<ReturnType<typeof checkCompany>>,
  ) => Promise<T>,
): Promise<T> {
  const sessionActor = await requireUserWithoutConsent();
  return getDb().$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${sessionActor.userId} FOR SHARE`;
      const actor = await loadActor(tx, sessionActor.userId, new Date());
      if (!actor) throw codedForbidden('AUTH_FORBIDDEN');
      const company = await checkCompany(tx, actor, capability);
      return read(tx, company);
    },
    { timeout: 20_000, maxWait: 10_000 },
  );
}
