import { z } from 'zod';
import { emailField } from './common.js';

export const adminLoginSchema = z
  .object({ email: emailField, password: z.string().min(1, 'Password is required.').max(200) })
  .strict();

export const rejectStudentSchema = z
  .object({ reason: z.preprocess((v) => (typeof v === 'string' && !v.trim() ? undefined : v), z.string().trim().max(500, 'Reason must be at most 500 characters.').optional()) })
  .strict();

export const studentListQuerySchema = z.object({
  status: z.enum(['ALL', 'PENDING', 'APPROVED', 'REJECTED']).optional().default('ALL'),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(50).optional(),
});

export const adminProductQuerySchema = z.object({
  status: z.enum(['ALL', 'ACTIVE', 'SOLD', 'ARCHIVED', 'DONATED', 'EXCHANGED']).optional().default('ALL'),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(50).optional(),
});


export const domainSchema = z
  .object({
    domain: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/, 'Enter a valid domain such as college.ac.in'),
  })
  .strict();

export const domainToggleSchema = z.object({ isActive: z.boolean() }).strict();

// ─── Module 7 / 8 ──────────────────────────────────────────────────────────
const optionalText = (max, label) =>
  z.preprocess((v) => (typeof v === 'string' && !v.trim() ? undefined : v), z.string().trim().max(max, `${label} must be at most ${max} characters.`).optional());
const requiredReason = (label = 'Reason') =>
  z
    .string({ required_error: `${label} is required.`, invalid_type_error: `${label} is required.` })
    .trim()
    .min(5, `${label} must be at least 5 characters.`)
    .max(500, `${label} must be at most 500 characters.`);
const pageFields = {
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(50).optional(),
};
const bool = z.enum(['true', 'false']).transform((v) => v === 'true');

export const studentAdminQuerySchema = studentListQuerySchema.extend({
  accountStatus: z.enum(['ALL', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED']).optional().default('ALL'),
});

export const suspendSchema = z.object({ reason: requiredReason('Suspension reason') }).strict();
export const reactivateSchema = z.object({ reason: optionalText(500, 'Note') }).strict();
export const deactivateSchema = z
  .object({
    reason: requiredReason(),
    confirm: z.literal('DEACTIVATE', { errorMap: () => ({ message: 'Type DEACTIVATE to confirm permanent deactivation.' }) }),
  })
  .strict();

export const adminProductListSchema = adminProductQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  listingType: z.enum(['FOR_SALE', 'FOR_EXCHANGE', 'FREE_DONATION']).optional(),
  sellerId: z.string().uuid().optional(),
  reported: bool.optional(),
  removed: bool.optional(),
});

export const moderateProductSchema = z
  .object({ action: z.enum(['REMOVE', 'RESTORE']), reason: z.string().trim().max(500, 'Reason must be at most 500 characters.').optional() })
  .strict()
  .superRefine((v, ctx) => {
    if (v.action === 'REMOVE' && (!v.reason || v.reason.length < 5)) {
      ctx.addIssue({ code: 'custom', path: ['reason'], message: 'Explain why the listing is removed (at least 5 characters). The seller will see it.' });
    }
  });

export const REPORT_CATEGORIES = ['PROHIBITED_ITEM', 'INAPPROPRIATE_CONTENT', 'FRAUD_OR_SCAM', 'SUSPICIOUS_ACTIVITY', 'HARASSMENT', 'FAKE_PROFILE', 'SPAM', 'OTHER'];

export const adminReportQuerySchema = z.object({
  status: z.enum(['ALL', 'OPEN', 'PENDING', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED']).optional().default('OPEN'),
  targetType: z.enum(['PRODUCT', 'USER', 'REVIEW']).optional(),
  category: z.enum(REPORT_CATEGORIES).optional(),
  search: z.string().trim().max(100).optional(),
  ...pageFields,
});

export const adminReportUpdateSchema = z
  .object({
    status: z.enum(['UNDER_REVIEW', 'RESOLVED', 'REJECTED']).optional(),
    adminNotes: z.string().trim().max(5000, 'Notes must be at most 5000 characters.').optional(),
    resolutionDetails: optionalText(1000, 'Resolution details'),
    action: z.enum(['NONE', 'PRODUCT_REMOVED', 'USER_SUSPENDED', 'REVIEW_REMOVED']).optional().default('NONE'),
    actionReason: optionalText(500, 'Action reason'),
  })
  .strict()
  .refine((v) => v.status || v.adminNotes !== undefined, { message: 'Nothing to update.' });

export const adminReviewQuerySchema = z.object({
  status: z.enum(['ALL', 'VISIBLE', 'REMOVED']).optional().default('ALL'),
  reported: bool.optional(),
  search: z.string().trim().max(100).optional(),
  ...pageFields,
});
export const reviewModerationSchema = z.object({ reason: requiredReason() }).strict();

export const AUDIT_ACTIONS = [
  'STUDENT_APPROVED', 'STUDENT_REJECTED', 'USER_SUSPENDED', 'USER_REACTIVATED', 'USER_DEACTIVATED', 'PRODUCT_REMOVED',
  'PRODUCT_RESTORED', 'REPORT_UPDATED', 'REPORT_RESOLVED', 'REPORT_REJECTED', 'REVIEW_REMOVED', 'REVIEW_RESTORED',
  'DOMAIN_ADDED', 'DOMAIN_UPDATED',
];
export const auditQuerySchema = z
  .object({
    actionType: z.enum(AUDIT_ACTIONS).optional(),
    targetType: z.enum(['USER', 'PRODUCT', 'REPORT', 'REVIEW', 'DOMAIN']).optional(),
    targetId: z.string().trim().max(64).optional(),
    adminId: z.string().uuid().optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    ...pageFields,
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, { message: '"From" must be before "to".', path: ['from'] });

export const analyticsQuerySchema = z.object({ range: z.enum(['7d', '30d', '90d', 'all']).optional().default('30d') });
