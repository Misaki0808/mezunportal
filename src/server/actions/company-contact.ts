'use server';
import { actionOk, parseInput } from '@/lib/action-result';
import {
  companyContactSchema,
  companyContactTargetSchema,
  type CompanyContactInput,
  type CompanyContactTarget,
} from '@/contracts/company-seekers';
import {
  closeContactRequestSchema,
  listContactRequestsSchema,
  type CloseContactRequestInput,
} from '@/contracts/contact-request';
import { failAction } from '../fail-action';
import { requireVerifiedCompany, withLockedCompany } from '../permissions/company';
import { previewCompanyContact, sendCompanyContact } from '../services/company-contact';
import { listContactRequests, withdrawContactRequest } from '../services/contactRequest';

export async function previewCompanyContactTarget(input: CompanyContactTarget) {
  try {
    await requireVerifiedCompany('CONTACT');
    const parsed = parseInput(companyContactTargetSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(
      await withLockedCompany('CONTACT', (tx, actor) =>
        previewCompanyContact(tx, actor, parsed.data),
      ),
    );
  } catch (error) {
    return failAction(error, 'previewCompanyContactTarget');
  }
}
export async function requestCompanyContact(input: CompanyContactInput) {
  try {
    await requireVerifiedCompany('CONTACT');
    const parsed = parseInput(companyContactSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(
      await withLockedCompany('CONTACT', (tx, actor) => sendCompanyContact(tx, actor, parsed.data)),
    );
  } catch (error) {
    return failAction(error, 'requestCompanyContact');
  }
}
export async function listCompanyContactRequests(input: { cursor?: string } = {}) {
  try {
    await requireVerifiedCompany('CONTACT');
    const parsed = parseInput(listContactRequestsSchema, { ...input, box: 'OUTGOING' });
    if (!parsed.ok) return parsed.failure;
    return actionOk(
      await withLockedCompany('CONTACT', (tx, actor) =>
        listContactRequests(tx, actor.userId, parsed.data),
      ),
    );
  } catch (error) {
    return failAction(error, 'listCompanyContactRequests');
  }
}
export async function withdrawCompanyContact(input: CloseContactRequestInput) {
  try {
    await requireVerifiedCompany('CONTACT');
    const parsed = parseInput(closeContactRequestSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(
      await withLockedCompany('CONTACT', (tx, actor) =>
        withdrawContactRequest(tx, actor.userId, parsed.data),
      ),
    );
  } catch (error) {
    return failAction(error, 'withdrawCompanyContact');
  }
}
