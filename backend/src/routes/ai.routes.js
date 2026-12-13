import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import * as c from '../controllers/ai.controller.js';
import { approvedStudent } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { config } from '../config/env.js';
import { aiLimitQuerySchema, predictPriceSchema } from '../validators/ai.validators.js';

// Module 6. Approved students only; the student is always identified from the token,
// so nobody can ask for another student's recommendations.
const r = Router();
r.use(approvedStudent);

/** Per-student limit on model calls (protects the AI service). */
const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: config.isTest ? 1000 : 30,
  keyGenerator: (req) => `ai:${req.user.id}`,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) =>
    res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message: 'Too many AI requests. Please wait a minute.' } }),
});

r.post('/predict-price', aiLimiter, validate(predictPriceSchema), c.predictPrice);
r.get('/model-info', c.modelInfo);
r.get('/recommendations', aiLimiter, validate(aiLimitQuerySchema, 'query'), c.recommendations);
r.get('/popular-products', validate(aiLimitQuerySchema, 'query'), c.popular);

export default r;
