import { z } from 'zod';

const note = (max, label) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string({ invalid_type_error: `${label} must be text.` }).trim().max(max, `${label} must be at most ${max} characters.`).optional(),
  );

const productId = z.string({ required_error: 'Product is required.' }).uuid('Invalid product id.');

// Buyer and seller ids are NOT accepted: both are derived on the server.
export const purchaseRequestSchema = z.object({ productId, message: note(500, 'Message') }).strict();
export const donationRequestSchema = purchaseRequestSchema;
export const exchangeRequestSchema = z
  .object({
    productId,
    offeredProductId: z.string({ required_error: 'Please choose one of your products to offer.' }).uuid('Invalid offered product id.'),
    message: note(500, 'Message'),
  })
  .strict();

export const respondSchema = z.object({ responseMessage: note(500, 'Response') }).strict();
export const cancelSchema = z.object({ reason: note(300, 'Reason') }).strict();

export const requestListQuerySchema = z.object({
  type: z.enum(['ALL', 'PURCHASE', 'EXCHANGE', 'DONATION']).optional().default('ALL'),
  status: z.enum(['ALL', 'OPEN', 'PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED', 'COMPLETED']).optional().default('ALL'),
  productId: z.string().uuid('Invalid product id.').optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(50).optional(),
});

export const historyQuerySchema = z.object({
  type: z.enum(['ALL', 'PURCHASE', 'EXCHANGE', 'DONATION']).optional().default('ALL'),
  role: z.enum(['ALL', 'BUYER', 'SELLER']).optional().default('ALL'),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(50).optional(),
});
