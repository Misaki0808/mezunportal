'use server';
import { actionOk, parseInput } from '@/lib/action-result';
import { companyPostingSchema, type CompanyPostingInput } from '@/contracts/company-postings';
import { jobPostingIdSchema, type JobPostingIdInput } from '@/contracts/job-postings';
import { failAction } from '../fail-action';
import { requireVerifiedCompany, withLockedCompany } from '../permissions/company';
import {
  closeCompanyPosting,
  createCompanyPosting,
  listCompanyPostings,
} from '../services/company-postings';

export async function submitCompanyPosting(input: CompanyPostingInput) {
  try {
    await requireVerifiedCompany('EXTERNAL_POSTING');
    const parsed = parseInput(companyPostingSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(
      await withLockedCompany('EXTERNAL_POSTING', (tx, actor) =>
        createCompanyPosting(tx, actor, parsed.data),
      ),
    );
  } catch (error) {
    return failAction(error, 'submitCompanyPosting');
  }
}
export async function getCompanyPostings() {
  try {
    return actionOk(
      await withLockedCompany('EXTERNAL_POSTING', (tx, actor) => listCompanyPostings(tx, actor)),
    );
  } catch (error) {
    return failAction(error, 'getCompanyPostings');
  }
}
export async function withdrawCompanyPosting(input: JobPostingIdInput) {
  try {
    await requireVerifiedCompany('EXTERNAL_POSTING');
    const parsed = parseInput(jobPostingIdSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(
      await withLockedCompany('EXTERNAL_POSTING', (tx, actor) =>
        closeCompanyPosting(tx, actor, parsed.data.postingId),
      ),
    );
  } catch (error) {
    return failAction(error, 'withdrawCompanyPosting');
  }
}
