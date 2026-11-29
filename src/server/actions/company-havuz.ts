'use server';
import { z } from 'zod';
import { actionOk, parseInput } from '@/lib/action-result';
import { idTextSchema } from '@/lib/id-text';
import { havuzReportSchema, type HavuzReportInput } from '@/contracts/havuz';
import { getDb } from '../db';
import { failAction } from '../fail-action';
import { requireVerifiedCompany, withLockedCompany } from '../permissions/company';
import {
  companyHavuzQuestion,
  companyHavuzQuestions,
  reportCompanyHavuz,
} from '../services/company-havuz';

const pageSchema = z.object({ page: z.number().int().min(1).max(200).default(1) }).strict();
const detailSchema = pageSchema.extend({ id: idTextSchema('VALIDATION_INVALID') }).strict();
export async function listCompanyHavuz(input: z.input<typeof pageSchema> = {}) {
  try {
    await requireVerifiedCompany('HAVUZ_READ');
    const parsed = parseInput(pageSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(
      await withLockedCompany('HAVUZ_READ', (tx, actor) =>
        companyHavuzQuestions(tx, actor.account.departmentId, parsed.data.page),
      ),
    );
  } catch (error) {
    return failAction(error, 'listCompanyHavuz');
  }
}
export async function getCompanyHavuz(input: z.input<typeof detailSchema>) {
  try {
    await requireVerifiedCompany('HAVUZ_READ');
    const parsed = parseInput(detailSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(
      await withLockedCompany('HAVUZ_READ', (tx, actor) =>
        companyHavuzQuestion(tx, actor.account.departmentId, parsed.data.id, parsed.data.page),
      ),
    );
  } catch (error) {
    return failAction(error, 'getCompanyHavuz');
  }
}
export async function submitCompanyHavuzReport(input: HavuzReportInput) {
  try {
    const actor = await requireVerifiedCompany('HAVUZ_REPORT');
    const parsed = parseInput(havuzReportSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await reportCompanyHavuz(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'submitCompanyHavuzReport');
  }
}
