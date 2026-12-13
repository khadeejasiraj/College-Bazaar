import { z } from 'zod';
import { blankToNull, idInt, moneyField } from './common.js';

const title = z.string({ required_error: 'Title is required.' }).trim().min(3, 'Title must be at least 3 characters.').max(120, 'Title must be at most 120 characters.');
const description = z
  .string({ required_error: 'Description is required.' })
  .trim()
  .min(10, 'Description must be at least 10 characters.')
  .max(2000, 'Description must be at most 2000 characters.');
const condition = z.enum(['NEW', 'LIKE_NEW', 'GOOD', 'USED'], { errorMap: () => ({ message: 'Please select a valid condition.' }) });
const listingType = z.enum(['FOR_SALE', 'FOR_EXCHANGE', 'FREE_DONATION'], {
  errorMap: () => ({ message: 'Please select a valid listing type.' }),
});
const productAgeMonths = z.coerce
  .number({ invalid_type_error: 'Product age is required.' })
  .int('Product age must be a whole number of months.')
  .min(0, 'Product age cannot be negative.')
  .max(600, 'Product age looks too large.');
const pickupDetails = z.preprocess(blankToNull, z.string().trim().max(300, 'Pickup details must be at most 300 characters.').nullable().optional());

const idList = z.preprocess((v) => {
  if (v === undefined || v === null || v === '') return [];
  if (Array.isArray(v)) return v;
  try {
    return JSON.parse(v);
  } catch {
    return [v];
  }
}, z.array(z.string().uuid('Invalid image id.')).max(20));

export const createProductSchema = z
  .object({
    title,
    description,
    categoryId: idInt('Category'),
    condition,
    listingType,
    originalPrice: moneyField('Original price'),
    sellingPrice: moneyField('Selling price'),
    expectedValue: moneyField('Expected value'),
    productAgeMonths,
    pickupDetails,
    /** Module 6: id of the AI suggestion shown while creating this listing (optional, own predictions only). */
    pricePredictionId: z.preprocess(blankToNull, z.string().uuid('Invalid prediction id.').nullable().optional()),
  })
  .strict();

export const updateProductSchema = z
  .object({
    title: title.optional(),
    description: description.optional(),
    categoryId: idInt('Category').optional(),
    condition: condition.optional(),
    listingType: listingType.optional(),
    originalPrice: moneyField('Original price'),
    sellingPrice: moneyField('Selling price'),
    expectedValue: moneyField('Expected value'),
    productAgeMonths: productAgeMonths.optional(),
    pickupDetails,
    removeImageIds: idList.optional(),
  })
  .strict();

export const productStatusSchema = z
  .object({ status: z.enum(['ACTIVE', 'SOLD', 'ARCHIVED'], { errorMap: () => ({ message: 'Invalid status.' }) }) })
  .strict();

export const myListingsQuerySchema = z.object({
  status: z.enum(['ALL', 'ACTIVE', 'SOLD', 'ARCHIVED', 'DONATED', 'EXCHANGED']).optional().default('ALL'),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(50).optional(),
});
