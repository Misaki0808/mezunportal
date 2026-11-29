'use server';

import {
  createHavuzAnswerSchema,
  createHavuzQuestionSchema,
  havuzModerateSchema,
  havuzDetailSchema,
  havuzReportSchema,
  havuzTargetSchema,
  searchHavuzSchema,
  updateHavuzAnswerSchema,
  updateHavuzQuestionSchema,
  type CreateHavuzAnswer,
  type CreateHavuzQuestion,
  type HavuzModerateInput,
  type HavuzDetailInput,
  type HavuzReportInput,
  type HavuzTarget,
  type SearchHavuzInput,
  type UpdateHavuzAnswer,
  type UpdateHavuzQuestion,
} from '@/contracts/havuz';
import { actionOk, parseInput } from '@/lib/action-result';
import { getDb } from '../db';
import { failAction } from '../fail-action';
import { requireAnyAdmin, requireVerifiedMember } from '../permissions';
import * as havuz from '../services/havuz';
import * as moderation from '../services/havuz-moderation';

export async function searchHavuz(input: SearchHavuzInput = {}) {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(searchHavuzSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await havuz.searchHavuz(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'searchHavuz');
  }
}
export async function getHavuzQuestion(input: HavuzDetailInput) {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(havuzDetailSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await havuz.getHavuzQuestion(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'getHavuzQuestion');
  }
}
export async function createHavuzQuestion(input: CreateHavuzQuestion) {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(createHavuzQuestionSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await havuz.createHavuzQuestion(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'createHavuzQuestion');
  }
}
export async function createHavuzAnswer(input: CreateHavuzAnswer) {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(createHavuzAnswerSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await havuz.createHavuzAnswer(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'createHavuzAnswer');
  }
}
export async function updateHavuzQuestion(input: UpdateHavuzQuestion) {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(updateHavuzQuestionSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await havuz.updateHavuzQuestion(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'updateHavuzQuestion');
  }
}
export async function updateHavuzAnswer(input: UpdateHavuzAnswer) {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(updateHavuzAnswerSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await havuz.updateHavuzAnswer(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'updateHavuzAnswer');
  }
}
export async function deleteHavuzQuestion(input: HavuzTarget) {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(havuzTargetSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await havuz.deleteHavuzQuestion(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'deleteHavuzQuestion');
  }
}
export async function deleteHavuzAnswer(input: HavuzTarget) {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(havuzTargetSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await havuz.deleteHavuzAnswer(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'deleteHavuzAnswer');
  }
}
export async function interestHavuzQuestion(input: HavuzTarget) {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(havuzTargetSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await havuz.interestHavuzQuestion(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'interestHavuzQuestion');
  }
}
export async function likeHavuzAnswer(input: HavuzTarget) {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(havuzTargetSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await havuz.likeHavuzAnswer(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'likeHavuzAnswer');
  }
}
export async function selectHavuzAnswer(input: HavuzTarget) {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(havuzTargetSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await havuz.selectHavuzAnswer(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'selectHavuzAnswer');
  }
}
export async function reportHavuz(input: HavuzReportInput) {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(havuzReportSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await havuz.reportHavuz(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'reportHavuz');
  }
}
export async function listHavuzModeration() {
  try {
    const actor = await requireAnyAdmin();
    return actionOk(await moderation.listHavuzModeration(getDb(), actor.userId));
  } catch (error) {
    return failAction(error, 'listHavuzModeration');
  }
}
export async function moderateHavuz(input: HavuzModerateInput) {
  try {
    const actor = await requireAnyAdmin();
    const parsed = parseInput(havuzModerateSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await moderation.moderateHavuz(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'moderateHavuz');
  }
}

export async function havuzDepartmentOptions() {
  try {
    const actor = await requireVerifiedMember();
    const { havuzDepartmentOptions: getOptions } = await import('../services/havuz-options');
    return actionOk(await getOptions(getDb(), actor));
  } catch (error) {
    return failAction(error, 'havuzDepartmentOptions');
  }
}

export async function resolveHavuzReport(
  input: import('@/contracts/havuz').ResolveHavuzReportInput,
) {
  try {
    const actor = await requireAnyAdmin();
    const { resolveHavuzReportSchema } = await import('@/contracts/havuz');
    const parsed = parseInput(resolveHavuzReportSchema, input);
    if (!parsed.ok) return parsed.failure;
    const { resolveHavuzReport: resolveReport } =
      await import('../services/havuz-report-moderation');
    return actionOk(await resolveReport(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'resolveHavuzReport');
  }
}
