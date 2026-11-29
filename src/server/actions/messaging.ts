'use server';

import {
  blockUserSchema,
  conversationQuerySchema,
  deleteMessageSchema,
  listMessageReportsSchema,
  markConversationReadSchema,
  messageTargetSchema,
  reportMessageSchema,
  resolveMessageReportSchema,
  respondMessageRequestSchema,
  sendMessageSchema,
  setMessageRequestsOpenSchema,
  startConversationSchema,
  type BlockUserInput,
  type ConversationList,
  type ConversationQuery,
  type ConversationThread,
  type DeleteMessageInput,
  type ListMessageReportsInput,
  type MarkConversationReadInput,
  type MessageReportPage,
  type MessageSettings,
  type MessageTargetInput,
  type MessageTargetView,
  type ReportMessageInput,
  type ResolveMessageReportInput,
  type ResolveMessageReportOutput,
  type RespondMessageRequestInput,
  type RespondMessageRequestOutput,
  type SendMessageInput,
  type SendMessageOutput,
  type SetMessageRequestsOpenInput,
  type StartConversationInput,
  type StartConversationOutput,
} from '@/contracts/messaging';
import type { ActionResult } from '@/contracts/result';
import { actionOk, parseInput } from '@/lib/action-result';
import { getDb } from '../db';
import { failAction } from '../fail-action';
import { requireAnyAdmin, requireVerifiedMember } from '../permissions';
import * as moderation from '../services/message-moderation';
import * as messaging from '../services/messaging';
import { adminUserDeps } from './deps';

/**
 * Uygulama içi mesajlaşma eylemleri (hata kodları: `MESSAGING_ACTION_ERRORS`). Sıra: koruma → Zod → servis. Kimlik oturumdan gelir;
 * istemci kimlikleri yalnız hedefi gösterir ve yetki vermez. Mesaj içeriği hiçbir yerde loglanmaz (`failAction` yalnız kod yazar).
 */

export async function startConversation(
  input: StartConversationInput,
): Promise<ActionResult<StartConversationOutput>> {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(startConversationSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await messaging.startConversation(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'startConversation');
  }
}

export async function sendMessage(
  input: SendMessageInput,
): Promise<ActionResult<SendMessageOutput>> {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(sendMessageSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await messaging.sendMessage(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'sendMessage');
  }
}

export async function respondMessageRequest(
  input: RespondMessageRequestInput,
): Promise<ActionResult<RespondMessageRequestOutput>> {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(respondMessageRequestSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await messaging.respondMessageRequest(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'respondMessageRequest');
  }
}

export async function deleteMessage(
  input: DeleteMessageInput,
): Promise<ActionResult<{ messageId: string }>> {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(deleteMessageSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await messaging.deleteMessage(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'deleteMessage');
  }
}

export async function markConversationRead(
  input: MarkConversationReadInput,
): Promise<ActionResult<{ lastReadPosition: number }>> {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(markConversationReadSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await messaging.markConversationRead(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'markConversationRead');
  }
}

export async function listConversations(): Promise<ActionResult<ConversationList>> {
  try {
    const actor = await requireVerifiedMember();
    return actionOk(await messaging.listConversations(getDb(), actor.userId));
  } catch (error) {
    return failAction(error, 'listConversations');
  }
}

export async function getConversation(
  input: ConversationQuery,
): Promise<ActionResult<ConversationThread>> {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(conversationQuerySchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await messaging.getConversation(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'getConversation');
  }
}

export async function getMessageTarget(
  input: MessageTargetInput,
): Promise<ActionResult<MessageTargetView>> {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(messageTargetSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await messaging.getMessageTarget(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'getMessageTarget');
  }
}

export async function blockUser(input: BlockUserInput): Promise<ActionResult<{ userId: string }>> {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(blockUserSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await messaging.blockUser(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'blockUser');
  }
}

export async function unblockUser(
  input: BlockUserInput,
): Promise<ActionResult<{ userId: string }>> {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(blockUserSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await messaging.unblockUser(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'unblockUser');
  }
}

export async function getMessageSettings(): Promise<ActionResult<MessageSettings>> {
  try {
    const actor = await requireVerifiedMember();
    return actionOk(await messaging.getMessageSettings(getDb(), actor.userId));
  } catch (error) {
    return failAction(error, 'getMessageSettings');
  }
}

export async function setMessageRequestsOpen(
  input: SetMessageRequestsOpenInput,
): Promise<ActionResult<MessageSettings>> {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(setMessageRequestsOpenSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await messaging.setMessageRequestsOpen(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'setMessageRequestsOpen');
  }
}

export async function reportMessage(
  input: ReportMessageInput,
): Promise<ActionResult<{ reported: true }>> {
  try {
    const actor = await requireVerifiedMember();
    const parsed = parseInput(reportMessageSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(await messaging.reportMessage(getDb(), actor.userId, parsed.data));
  } catch (error) {
    return failAction(error, 'reportMessage');
  }
}

/** Yönetim: şikâyet edilen mesajlar (yalnız kapsamdaki göndericiler; konuşmanın başka mesajı yok). */
export async function listMessageReports(
  input: ListMessageReportsInput = {},
): Promise<ActionResult<MessageReportPage>> {
  try {
    const admin = await requireAnyAdmin();
    const parsed = parseInput(listMessageReportsSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(
      await moderation.listMessageReports(adminUserDeps(), admin.userId, parsed.data),
    );
  } catch (error) {
    return failAction(error, 'listMessageReports');
  }
}

export async function resolveMessageReport(
  input: ResolveMessageReportInput,
): Promise<ActionResult<ResolveMessageReportOutput>> {
  try {
    const admin = await requireAnyAdmin();
    const parsed = parseInput(resolveMessageReportSchema, input);
    if (!parsed.ok) return parsed.failure;
    return actionOk(
      await moderation.resolveMessageReport(adminUserDeps(), admin.userId, parsed.data),
    );
  } catch (error) {
    return failAction(error, 'resolveMessageReport');
  }
}
