'use server';
import { actionOk } from '@/lib/action-result';
import { getDb } from '../db';
import { failAction } from '../fail-action';
import { requireVerifiedCompany } from '../permissions/company';
import { companyExperiences } from '../services/company-experiences';

export async function listCompanyExperiences() {
  try {
    const actor = await requireVerifiedCompany('EXPERIENCE_READ');
    return actionOk(await companyExperiences(getDb(), actor.account.departmentId));
  } catch (error) {
    return failAction(error, 'listCompanyExperiences');
  }
}
