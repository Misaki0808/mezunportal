import { z } from 'zod';
import { adminReason } from '@/contracts/admin';
import { idTextSchema } from '@/lib/id-text';
import { userTextSchema } from '@/lib/user-text';

const id = idTextSchema('VALIDATION_INVALID');
export const companyApplicationSchema = z
  .object({
    departmentId: id,
    companyName: userTextSchema(2, 120, 'VALIDATION_INVALID'),
    contactTitle: userTextSchema(2, 120, 'VALIDATION_INVALID'),
  })
  .strict();
export const companyDecisionSchema = z
  .object({
    id,
    decision: z.enum(['APPROVE', 'REJECT']),
    reason: adminReason,
  })
  .strict();
export type CompanyApplication = z.input<typeof companyApplicationSchema>;
export type CompanyDecision = z.input<typeof companyDecisionSchema>;
