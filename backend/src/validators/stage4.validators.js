// Module 7 (reports) + Module 8 (reviews, notifications) — student-facing validation.
import { z } from 'zod';
import { REPORT_CATEGORIES } from './admin.validators.js';

const pageFields = {
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(50).optional(),
};
export const pageQuerySchema = z.object(pageFields);

export const createReportSchema = z
  .object({
    targetType: z.enum(['PRODUCT', 'USER']),
    productId: z.string().uuid('Invalid product.').optional(),
    userId: z.string().uuid('Invalid user.').optional(),
    category: z.enum(REPORT_CATEGORIES, { errorMap: () => ({ message: 'Choose what is wrong.' }) }),
    description: z
      .string({ required_error: 'Please describe the problem.' })
      .trim()
      .min(10, 'Please describe the problem in at least 10 characters.')
      .max(1000, 'Description must be at most 1000 characters.'),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.targetType === 'PRODUCT' && (!v.productId || v.userId)) ctx.addIssue({ code: 'custom', path: ['productId'], message: 'A product report needs productId only.' });
    if (v.targetType === 'USER' && (!v.userId || v.productId)) ctx.addIssue({ code: 'custom', path: ['userId'], message: 'A user report needs userId only.' });
  });

export const reportReviewSchema = z
  .object({
    category: z.enum(['INAPPROPRIATE_CONTENT', 'HARASSMENT', 'SPAM', 'FRAUD_OR_SCAM', 'OTHER'], { errorMap: () => ({ message: 'Choose what is wrong.' }) }),
    description: z.string().trim().min(10, 'Please describe the problem in at least 10 characters.').max(1000, 'Description must be at most 1000 characters.'),
  })
  .strict();

export const createReviewSchema = z
  .object({
    transactionId: z.string().uuid('Invalid transaction.'),
    // Strict integer 1–5: strings ("5"), decimals (4.5) and out-of-range values are rejected.
    rating: z
      .number({ required_error: 'Choose a rating from 1 to 5 stars.', invalid_type_error: 'Rating must be a whole number from 1 to 5.' })
      .int('Rating must be a whole number from 1 to 5.')
      .min(1, 'Rating must be at least 1 star.')
      .max(5, 'Rating can be at most 5 stars.'),
    comment: z.preprocess(
      (v) => (typeof v === 'string' && !v.trim() ? undefined : v),
      z.string().trim().max(1000, 'Review must be at most 1000 characters.').optional(),
    ),
  })
  .strict();

export const transactionIdParam = z.object({ transactionId: z.string().uuid('Invalid id.') });
export const userIdParam = z.object({ userId: z.string().uuid('Invalid id.') });

export const myReviewsQuerySchema = z.object({ tab: z.enum(['written', 'pending']).optional().default('written'), ...pageFields });

export const notificationQuerySchema = z.object({
  status: z.enum(['ALL', 'UNREAD', 'READ']).optional().default('ALL'),
  category: z.enum(['TRANSACTION', 'CHAT', 'PRODUCT', 'REVIEW', 'RECOMMENDATION', 'ACCOUNT', 'REPORT']).optional(),
  ...pageFields,
});

export const preferencesSchema = z
  .object({
    transactionNotifications: z.boolean().optional(),
    chatNotifications: z.boolean().optional(),
    recommendationNotifications: z.boolean().optional(),
    reviewNotifications: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update.' });
