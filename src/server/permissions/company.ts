import 'server-only';

import { codedForbidden } from '@/lib/errors';
import { getDb } from '../db';
import { isCorporateEmail } from '../rules/company-account';
import { requireConsent } from '../services/privacy';
import { requireUserWithoutConsent } from './index';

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
export async function requireVerifiedCompany(capability: CompanyCapability) {
  if (!(COMPANY_CAPABILITIES as readonly string[]).includes(capability))
    throw codedForbidden('AUTH_FORBIDDEN');
  const actor = await requireUserWithoutConsent();
  const db = getDb();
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
