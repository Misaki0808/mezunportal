'use server';
import { actionOk } from '@/lib/action-result';
import { z } from 'zod';
import { parseInput } from '@/lib/action-result';
import { failAction } from '../fail-action';
import { requireVerifiedCompany, withLockedCompany } from '../permissions/company';
import { companyExperiences } from '../services/company-experiences';

const pageSchema = z.object({ page: z.number().int().min(1).max(200).default(1) }).strict();
export async function listCompanyExperiences(input: z.input<typeof pageSchema> = {}) {
  try {
    await requireVerifiedCompany('EXPERIENCE_READ');
    const parsed = parseInput(pageSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(
      await withLockedCompany('EXPERIENCE_READ', (tx, actor) =>
        companyExperiences(tx, actor.account.departmentId, parsed.data.page),
      ),
    );
  } catch (error) {
    return failAction(error, 'listCompanyExperiences');
  }
}
