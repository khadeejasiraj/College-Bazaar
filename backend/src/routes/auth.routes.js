import { Router } from 'express';
import * as c from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { authLimiter, passwordResetLimiter } from '../middleware/rateLimiters.js';
import { profileImageUpload } from '../middleware/upload.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/auth.validators.js';

const r = Router();

r.post('/register', authLimiter, profileImageUpload, validate(registerSchema), c.register);
r.post('/login', authLimiter, validate(loginSchema), c.login);
r.post('/refresh', c.refresh);
r.post('/logout', c.logout);
r.get('/me', authenticate, c.me);
r.post('/forgot-password', passwordResetLimiter, validate(forgotPasswordSchema), c.forgotPassword);
r.post('/reset-password', authLimiter, validate(resetPasswordSchema), c.resetPassword);
r.post('/change-password', authLimiter, authenticate, validate(changePasswordSchema), c.changePassword);

export default r;
