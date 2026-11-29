'use server';
import { actionOk } from '@/lib/action-result';
import { failAction } from '../fail-action';
import { withLockedCompany } from '../permissions/company';
import { companyMentorRanking } from '../services/company-mentors';

export async function listCompanyMentors() {
  try {
    return actionOk(
      await withLockedCompany('MENTORS', (tx, actor) =>
        companyMentorRanking(tx, actor.userId, actor.account.departmentId),
      ),
    );
  } catch (error) {
    return failAction(error, 'listCompanyMentors');
  }
}
