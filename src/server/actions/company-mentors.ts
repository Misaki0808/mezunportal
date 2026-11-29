'use server';
import { actionOk } from '@/lib/action-result';
import { getDb } from '../db';
import { failAction } from '../fail-action';
import { requireVerifiedCompany } from '../permissions/company';
import { companyMentorRanking } from '../services/company-mentors';

export async function listCompanyMentors() {
  try {
    const actor = await requireVerifiedCompany('MENTORS');
    return actionOk(await companyMentorRanking(getDb(), actor.userId, actor.account.departmentId));
  } catch (error) {
    return failAction(error, 'listCompanyMentors');
  }
}
