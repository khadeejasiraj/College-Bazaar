import { z } from 'zod';

export const MESSAGE_MAX_LENGTH = 2000;

/** Exactly one of productId / requestId. Unknown fields are rejected (.strict). */
export const startConversationSchema = z
  .object({
    productId: z.string().uuid('Invalid product id.').optional(),
    requestId: z.string().uuid('Invalid request id.').optional(),
  })
  .strict()
  .refine((v) => Boolean(v.productId) !== Boolean(v.requestId), {
    message: 'Provide either productId or requestId.',
    path: ['productId'],
  });

export const messageContentField = z
  .string({ required_error: 'Message is required.', invalid_type_error: 'Message must be text.' })
  .trim()
  .min(1, 'Message cannot be empty.')
  .max(MESSAGE_MAX_LENGTH, `Message must be at most ${MESSAGE_MAX_LENGTH} characters.`);

/** clientMessageId: client-generated (UUID or similar) id that makes retries idempotent. */
export const clientMessageIdField = z
  .string()
  .regex(/^[A-Za-z0-9_-]{8,64}$/, 'Invalid client message id.')
  .optional();

export const sendMessageSchema = z.object({ content: messageContentField, clientMessageId: clientMessageIdField }).strict();

/** Socket payload: the conversation id travels in the body (still re-authorised on the server). */
export const socketSendSchema = z
  .object({ conversationId: z.string().uuid('Invalid conversation id.'), content: messageContentField, clientMessageId: clientMessageIdField })
  .strict();
export const socketConversationSchema = z.object({ conversationId: z.string().uuid('Invalid conversation id.') }).strict();

export const messagesQuerySchema = z
  .object({
    before: z.string().uuid('Invalid cursor.').optional(),
    after: z.string().uuid('Invalid cursor.').optional(),
    limit: z.coerce.number().int().min(1).max(100).default(30),
  })
  .refine((v) => !(v.before && v.after), { message: 'Use either before or after, not both.', path: ['before'] });

export const conversationListQuerySchema = z.object({
  search: z.string().trim().max(100).optional().transform((v) => v || undefined),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const muteSchema = z.object({ muted: z.boolean({ required_error: 'muted is required.' }) }).strict();
