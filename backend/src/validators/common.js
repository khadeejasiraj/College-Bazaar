import { z } from 'zod';
import { MAX_PRICE } from '../config/constants.js';

/** '' / whitespace → null (multipart forms send empty strings for blank fields). */
export const blankToNull = (v) => (typeof v === 'string' && v.trim() === '' ? null : v);

export const emailField = z
  .string({ required_error: 'Email is required.' })
  .trim()
  .toLowerCase()
  .min(1, 'Email is required.')
  .max(254, 'Email is too long.')
  .email('Please enter a valid email address.');

/** Password policy: 8–72 chars (bcrypt limit), upper, lower, digit, symbol. */
export const passwordField = z
  .string({ required_error: 'Password is required.' })
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password must be at most 72 characters.')
  .regex(/[a-z]/, 'Password must contain a lowercase letter.')
  .regex(/[A-Z]/, 'Password must contain an uppercase letter.')
  .regex(/[0-9]/, 'Password must contain a number.')
  .regex(/[^A-Za-z0-9]/, 'Password must contain a special character.');

export const fullNameField = z
  .string({ required_error: 'Full name is required.' })
  .trim()
  .min(2, 'Full name must be at least 2 characters.')
  .max(100, 'Full name must be at most 100 characters.')
  .regex(/^[\p{L}][\p{L} .'-]*$/u, 'Full name may only contain letters, spaces, dots, hyphens and apostrophes.');

export const phoneField = z.preprocess(
  (v) => {
    const b = blankToNull(v);
    return typeof b === 'string' ? b.replace(/[\s-]/g, '') : b;
  },
  z.string().regex(/^\+?[0-9]{10,15}$/, 'Enter a valid phone number (10–15 digits, optional +).').nullable().optional(),
);

export const idInt = (label) =>
  z.coerce.number({ invalid_type_error: `${label} is invalid.` }).int(`${label} is invalid.`).positive(`${label} is required.`);

export const academicYearField = z.enum(['FIRST_YEAR', 'SECOND_YEAR', 'THIRD_YEAR', 'FOURTH_YEAR'], {
  errorMap: () => ({ message: 'Please select a valid academic year.' }),
});

export const boolish = z.preprocess(
  (v) => (typeof v === 'string' ? ['true', '1', 'on', 'yes'].includes(v.toLowerCase()) : v),
  z.boolean(),
);

/** Money in INR: up to 2 decimals, 0 – MAX_PRICE. Blank → null. */
export const moneyField = (label) =>
  z.preprocess(
    (v) => {
      const b = blankToNull(v);
      if (b === null || b === undefined) return b;
      if (typeof b === 'string') return /^\d+(\.\d{1,2})?$/.test(b.trim()) ? Number(b) : NaN;
      return b;
    },
    z
      .number({ invalid_type_error: `${label} must be a valid amount (max 2 decimals).` })
      .finite(`${label} must be a valid amount.`)
      .min(0, `${label} cannot be negative.`)
      .max(MAX_PRICE, `${label} cannot exceed ₹${MAX_PRICE.toLocaleString('en-IN')}.`)
      .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, `${label} can have at most 2 decimals.`)
      .nullable()
      .optional(),
  );

export const uuidParam = z.object({ id: z.string().uuid('Invalid id.') });
