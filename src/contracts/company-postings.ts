import { z } from 'zod';
import { jobPostingContentSchema } from './job-postings';

/** Firma yalnız kendi kurumuna bağlı, URL başvurulu staj/iş ilanı oluşturabilir. */
export const companyPostingSchema = z
  .object({
    kind: z.enum(['INTERNSHIP', 'JOB']),
    title: jobPostingContentSchema.shape.title,
    location: jobPostingContentSchema.shape.location,
    isRemote: jobPostingContentSchema.shape.isRemote,
    description: jobPostingContentSchema.shape.description,
    applyUrl: jobPostingContentSchema.shape.applyUrl,
    deadlineOn: jobPostingContentSchema.shape.deadlineOn,
  })
  .strict();
export type CompanyPostingInput = z.input<typeof companyPostingSchema>;
