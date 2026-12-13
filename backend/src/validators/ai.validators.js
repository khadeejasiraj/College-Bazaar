import { z } from 'zod';
import { idInt } from './common.js';

/** Input for POST /api/ai/predict-price. Strict: unknown fields are rejected; nothing is coerced silently. */
export const predictPriceSchema = z
  .object({
    originalPrice: z
      .number({ required_error: 'Original price is required.', invalid_type_error: 'Original price must be a number.' })
      .finite('Original price must be a number.')
      .positive('Original price must be greater than 0.')
      .max(1000000, 'Original price cannot exceed ₹10,00,000.'),
    productAgeMonths: z
      .number({ required_error: 'Product age is required.', invalid_type_error: 'Product age must be a number of months.' })
      .int('Product age must be a whole number of months.')
      .min(0, 'Product age cannot be negative.')
      .max(600, 'Product age must be at most 600 months.'),
    condition: z.enum(['NEW', 'LIKE_NEW', 'GOOD', 'USED'], { errorMap: () => ({ message: 'Please select a valid condition.' }) }),
    categoryId: idInt('Category'),
  })
  .strict();

export const aiLimitQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(24).default(8) });
