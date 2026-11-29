import { z } from 'zod';
import { seekerCardSchema } from './job-seekers';
import { previewSeekerContactSchema } from './job-seekers';
import { sendContactRequestSchema } from './contact-request';
import { idTextSchema } from '@/lib/id-text';

export const companyContactTargetSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('SEEKER'), ref: previewSeekerContactSchema.shape.ref }).strict(),
  z.object({ kind: z.literal('MENTOR'), userId: idTextSchema('VALIDATION_INVALID') }).strict(),
]);
export const companyContactSchema = z
  .object({
    target: companyContactTargetSchema,
    fields: sendContactRequestSchema.shape.fields,
    message: sendContactRequestSchema.shape.message,
  })
  .strict();
export type CompanyContactTarget = z.input<typeof companyContactTargetSchema>;
export type CompanyContactInput = z.input<typeof companyContactSchema>;
export const companyContactPreviewSchema = z.discriminatedUnion('canRequest', [
  z.object({ canRequest: z.literal(false), title: z.null(), fields: z.tuple([]) }).strict(),
  z
    .object({
      canRequest: z.literal(true),
      title: z.string(),
      fields: sendContactRequestSchema.shape.fields,
    })
    .strict(),
]);

/** Firmaya yalnız mevcut opak kart ve yeterli destek verisinin özeti döner. */
export const companySeekerCardSchema = seekerCardSchema
  .extend({
    completedMeetings: z.number().int().min(0),
    supportSummary: z
      .object({
        total: z.number().int().min(2),
        interested: z.number().int().min(0),
        prepared: z.boolean(),
        punctual: z.boolean(),
      })
      .strict()
      .nullable(),
  })
  .strict();
export const companySeekerPageSchema = z
  .object({
    items: z.array(companySeekerCardSchema),
    total: z.number().int().min(0),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    remainingCardsToday: z.number().int().min(0),
  })
  .strict();
export type CompanySeekerPage = z.infer<typeof companySeekerPageSchema>;
