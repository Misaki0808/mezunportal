import { z } from 'zod';
import { adminId } from './admin';
import { userTextSchema } from '@/lib/user-text';

export const HAVUZ_CATEGORIES = ['CAMPUS', 'COURSES', 'CAREER', 'OTHER'] as const;
export const havuzCategorySchema = z.enum(HAVUZ_CATEGORIES);
export const havuzIdSchema = adminId;
export const havuzQuestionTextSchema = userTextSchema(5, 500, 'VALIDATION_INVALID');
export const havuzAnswerTextSchema = userTextSchema(2, 2000, 'VALIDATION_INVALID');
export const createHavuzQuestionSchema = z
  .object({ text: havuzQuestionTextSchema, category: havuzCategorySchema })
  .strict();
export const createHavuzAnswerSchema = z
  .object({ questionId: havuzIdSchema, text: havuzAnswerTextSchema })
  .strict();
export const updateHavuzQuestionSchema = createHavuzQuestionSchema
  .extend({ id: havuzIdSchema })
  .strict();
export const updateHavuzAnswerSchema = z
  .object({ id: havuzIdSchema, text: havuzAnswerTextSchema })
  .strict();
export const havuzTargetSchema = z.object({ id: havuzIdSchema }).strict();
export const havuzDetailSchema = havuzTargetSchema
  .extend({ answerCursor: havuzIdSchema.optional() })
  .strict();
export const havuzReportSchema = z
  .object({
    id: havuzIdSchema,
    target: z.enum(['QUESTION', 'ANSWER']),
    reason: userTextSchema(5, 500, 'VALIDATION_INVALID'),
  })
  .strict();
export const havuzModerateSchema = z
  .object({
    id: havuzIdSchema,
    target: z.enum(['QUESTION', 'ANSWER']),
    decision: z.enum(['PUBLISH', 'REJECT', 'REMOVE']),
  })
  .strict();
export const searchHavuzSchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    category: havuzCategorySchema.optional(),
    departmentId: havuzIdSchema.optional(),
    sort: z.enum(['RECENT', 'POPULAR']).default('RECENT'),
    page: z.number().int().min(1).max(200).default(1),
  })
  .strict();
export type CreateHavuzQuestion = z.input<typeof createHavuzQuestionSchema>;
export type CreateHavuzAnswer = z.input<typeof createHavuzAnswerSchema>;
export type UpdateHavuzQuestion = z.input<typeof updateHavuzQuestionSchema>;
export type UpdateHavuzAnswer = z.input<typeof updateHavuzAnswerSchema>;
export type HavuzTarget = z.input<typeof havuzTargetSchema>;
export type HavuzDetailInput = z.input<typeof havuzDetailSchema>;
export type HavuzReportInput = z.input<typeof havuzReportSchema>;
export type HavuzModerateInput = z.input<typeof havuzModerateSchema>;
export type SearchHavuzInput = z.input<typeof searchHavuzSchema>;

export const resolveHavuzReportSchema = z
  .object({
    id: havuzIdSchema,
    decision: z.enum(['REMOVE', 'DISMISS']),
    reason: userTextSchema(3, 1000, 'VALIDATION_INVALID'),
  })
  .strict();
export type ResolveHavuzReportInput = z.input<typeof resolveHavuzReportSchema>;
