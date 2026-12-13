import { z } from 'zod';
import { academicYearField, boolish, fullNameField, idInt, phoneField } from './common.js';

// Email, role and verification status are intentionally NOT accepted (strict → rejected).
export const updateProfileSchema = z
  .object({
    fullName: fullNameField.optional(),
    departmentId: idInt('Department').optional(),
    academicYear: academicYearField.optional(),
    phoneNumber: phoneField,
    removeProfileImage: boolish.optional(),
  })
  .strict();
