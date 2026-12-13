import { z } from 'zod';
import { academicYearField, boolish, emailField, fullNameField, idInt, passwordField, phoneField } from './common.js';

export const registerSchema = z
  .object({
    fullName: fullNameField,
    email: emailField,
    password: passwordField,
    confirmPassword: z.string({ required_error: 'Please confirm your password.' }),
    departmentId: idInt('Department'),
    academicYear: academicYearField,
    phoneNumber: phoneField,
  })
  .strict()
  .refine((d) => d.password === d.confirmPassword, { message: 'Passwords do not match.', path: ['confirmPassword'] });

export const loginSchema = z
  .object({
    email: emailField,
    password: z.string({ required_error: 'Password is required.' }).min(1, 'Password is required.').max(200),
    rememberMe: boolish.optional().default(false),
  })
  .strict();

export const forgotPasswordSchema = z.object({ email: emailField }).strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().regex(/^[a-f0-9]{64}$/, 'This reset link is invalid.'),
    password: passwordField,
    confirmPassword: z.string(),
  })
  .strict()
  .refine((d) => d.password === d.confirmPassword, { message: 'Passwords do not match.', path: ['confirmPassword'] });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.').max(200),
    newPassword: passwordField,
    confirmPassword: z.string(),
  })
  .strict()
  .refine((d) => d.newPassword === d.confirmPassword, { message: 'Passwords do not match.', path: ['confirmPassword'] })
  .refine((d) => d.newPassword !== d.currentPassword, {
    message: 'New password must be different from the current password.',
    path: ['newPassword'],
  });
