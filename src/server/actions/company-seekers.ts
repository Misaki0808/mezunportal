'use server';
import { actionOk, parseInput } from '@/lib/action-result';
import { searchSeekersSchema, type SearchSeekersInput } from '@/contracts/job-seekers';
import { failAction } from '../fail-action';
import { requireVerifiedCompany, withLockedCompany } from '../permissions/company';
import { searchCompanySeekers } from '../services/company-seekers';

export async function searchCompanyCandidates(input: SearchSeekersInput = {}) {
  try {
    await requireVerifiedCompany('CANDIDATES');
    const parsed = parseInput(searchSeekersSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(
      await withLockedCompany('CANDIDATES', (tx, actor) =>
        searchCompanySeekers(tx, actor.userId, actor.account.departmentId, parsed.data),
      ),
    );
  } catch (error) {
    return failAction(error, 'searchCompanyCandidates');
  }
}
