import type { NavAudience } from '@/contracts/shell-user';
import type { Actor } from '@/server/permissions';

/**
 * Yönetici gezinmesi değişmez (kart 618). Onun dışında doğrulanmış etkin öğrenci üyeliği `student`, mezun ya da
 * akademisyen üyeliği `mentor`; üyelik yoksa `default`.
 */
export function navAudience(facts: Actor['facts'] | undefined, showAdmin: boolean): NavAudience {
  if (!facts || showAdmin) return 'default';
  const roles = facts.memberships
    .filter((m) => m.verificationStatus === 'VERIFIED' && m.endedAt === null)
    .map((m) => m.role);
  if (roles.includes('STUDENT')) return 'student';
  if (roles.includes('ALUMNI') || roles.includes('ACADEMIC')) return 'mentor';
  return 'default';
}
