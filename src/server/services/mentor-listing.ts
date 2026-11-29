import 'server-only';

import type { Prisma } from '@/generated/prisma/client';
import { upperClassEntryYearLimits } from '../rules/classYear';

/**
 * Listelenme şartı (kart 572): mezun/akademisyen mentor etkin profiliyle listelenir; ÖĞRENCİ mentor (3. sınıf ve üstü kendiliğinden
 * mentordur) en az bir müsaitlik kuralı ekleyene dek listelenmez, otomatik açılan boş profiller dizini doldurmasın. Dizin, randevu,
 * CV incelemesi girişi, şirket sayfası ve ana sayfa sayacı aynı şartı kullanır.
 */
export function listedMentorUser(now: Date): Prisma.UserWhereInput {
  return {
    OR: [
      {
        memberships: {
          some: {
            endedAt: null,
            verificationStatus: 'VERIFIED',
            role: { in: ['ALUMNI', 'ACADEMIC'] },
          },
        },
      },
      {
        availabilityRules: { some: {} },
        memberships: {
          some: {
            endedAt: null,
            verificationStatus: 'VERIFIED',
            role: 'STUDENT',
            OR: upperClassEntryYearLimits(now).map(({ classOffset, maxEntryYear }) => ({
              classOffset,
              entryYear: { lte: maxEntryYear },
            })),
          },
        },
      },
    ],
  };
}
