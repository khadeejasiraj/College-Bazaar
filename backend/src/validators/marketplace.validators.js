import { z } from 'zod';
import { MAX_PRICE, PRODUCT_AGE_BUCKETS, SORT_OPTIONS } from '../config/constants.js';

/** Accepts "a,b" or repeated params (?x=a&x=b) → ['a','b']; blank → undefined. */
const csv = (item) =>
  z.preprocess((v) => {
    if (v === undefined || v === null || v === '') return undefined;
    const list = (Array.isArray(v) ? v : String(v).split(',')).map((s) => String(s).trim()).filter(Boolean);
    return list.length ? [...new Set(list)] : undefined;
  }, z.array(item).max(12).optional());

const price = (label) =>
  z.preprocess(
    (v) => (v === undefined || v === null || String(v).trim() === '' ? undefined : Number(v)),
    z
      .number({ invalid_type_error: `${label} must be a number.` })
      .finite(`${label} must be a number.`)
      .min(0, `${label} cannot be negative.`)
      .max(MAX_PRICE, `${label} is too large.`)
      .optional(),
  );

const single = (v) => (Array.isArray(v) ? v[0] : v);
const blank = (v) => (v === undefined || v === null || String(v).trim() === '' ? undefined : v);

const condition = z.enum(['NEW', 'LIKE_NEW', 'GOOD', 'USED'], { errorMap: () => ({ message: 'Invalid condition filter.' }) });
const listingType = z.enum(['FOR_SALE', 'FOR_EXCHANGE', 'FREE_DONATION'], { errorMap: () => ({ message: 'Invalid listing type filter.' }) });

const baseQuery = z.object({
  search: z.preprocess((v) => blank(single(v)), z.string().trim().max(100, 'Search text is too long (max 100 characters).').optional()),
  // `q` is accepted as an alias of `search`.
  q: z.preprocess((v) => blank(single(v)), z.string().trim().max(100, 'Search text is too long (max 100 characters).').optional()),
  category: csv(z.string().regex(/^[a-z0-9-]{1,100}$/, 'Invalid category filter.')),
  condition: csv(condition),
  listingType: csv(listingType),
  minPrice: price('Minimum price'),
  maxPrice: price('Maximum price'),
  department: z.preprocess((v) => blank(single(v)), z.coerce.number().int().positive('Invalid department filter.').optional()),
  productAge: z.preprocess(
    (v) => blank(single(v)),
    z.enum(PRODUCT_AGE_BUCKETS.map((b) => b.value), { errorMap: () => ({ message: 'Invalid product age filter.' }) }).optional(),
  ),
  sort: z.preprocess(
    (v) => blank(single(v)),
    z.enum(SORT_OPTIONS.map((s) => s.value), { errorMap: () => ({ message: 'Invalid sort option.' }) }).optional().default('newest'),
  ),
  page: z.preprocess((v) => blank(single(v)), z.coerce.number().int().positive().max(10000).optional()),
  limit: z.preprocess((v) => blank(single(v)), z.coerce.number().int().positive().max(48).optional()),
});

const refineQuery = (schema) =>
  schema
    .transform(({ q, ...rest }) => ({ ...rest, search: rest.search ?? q }))
    .superRefine((v, ctx) => {
      if (v.minPrice !== undefined && v.maxPrice !== undefined && v.minPrice > v.maxPrice) {
        ctx.addIssue({ code: 'custom', path: ['maxPrice'], message: 'Maximum price must be greater than or equal to the minimum price.' });
      }
      const priced = v.minPrice !== undefined || v.maxPrice !== undefined;
      if (priced && v.listingType?.length && !v.listingType.includes('FOR_SALE')) {
        ctx.addIssue({ code: 'custom', path: ['minPrice'], message: 'Price filters only apply to items for sale.' });
      }
    });

export const marketplaceQuerySchema = refineQuery(baseQuery);

export const searchQuerySchema = refineQuery(baseQuery).superRefine((v, ctx) => {
  if (!v.search) ctx.addIssue({ code: 'custom', path: ['search'], message: 'Please enter something to search for.' });
});

export const limitQuerySchema = z.object({
  limit: z.preprocess((v) => blank(single(v)), z.coerce.number().int().positive().max(24).optional()),
});

export const productIdParam = z.object({ productId: z.string().uuid('Invalid product id.') });
