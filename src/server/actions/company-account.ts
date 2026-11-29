'use server';
import {
  companyApplicationSchema,
  companyDecisionSchema,
  type CompanyApplication,
  type CompanyDecision,
} from '@/contracts/company-account';
import { actionOk, parseInput } from '@/lib/action-result';
import { getDb } from '../db';
import { failAction } from '../fail-action';
import { requireAnyAdmin, requireCompanyApplicant } from '../permissions';
import * as companies from '../services/company-account';

export async function companyDepartments() {
  try {
    await requireCompanyApplicant();
    const rows = await getDb().department.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        faculty: { select: { name: true, university: { select: { name: true } } } },
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return actionOk(rows);
  } catch (error) {
    return failAction(error, 'companyDepartments');
  }
}
export async function myCompanyApplication() {
  try {
    const actor = await requireCompanyApplicant();
    const row = await getDb().companyAccount.findUnique({
      where: { userId: actor.userId },
      select: {
        status: true,
        rejectReason: true,
        company: { select: { name: true } },
        department: { select: { name: true } },
      },
    });
    return actionOk(row);
  } catch (error) {
    return failAction(error, 'myCompanyApplication');
  }
}
export async function submitCompanyApplication(input: CompanyApplication) {
  try {
    const actor = await requireCompanyApplicant();
    const parsed = parseInput(companyApplicationSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await companies.applyForCompany(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'submitCompanyApplication');
  }
}
export async function companyApplicationQueue() {
  try {
    const admin = await requireAnyAdmin();
    return actionOk(await companies.listCompanyApplications(getDb(), admin.userId));
  } catch (error) {
    return failAction(error, 'companyApplicationQueue');
  }
}
export async function reviewCompanyApplication(input: CompanyDecision) {
  try {
    const admin = await requireAnyAdmin();
    const parsed = parseInput(companyDecisionSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await companies.decideCompanyApplication(getDb(), admin.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'reviewCompanyApplication');
  }
}
