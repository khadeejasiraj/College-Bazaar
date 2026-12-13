import { rateLimit } from 'express-rate-limit';
import { config } from '../config/env.js';

const handler = (_req, res) =>
  res.status(429).json({
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many attempts. Please wait a few minutes and try again.' },
  });

export const authLimiter = rateLimit({
  windowMs: config.AUTH_RATE_LIMIT_WINDOW_MIN * 60 * 1000,
  limit: config.AUTH_RATE_LIMIT_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler,
});

export const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: Math.max(5, Math.floor(config.AUTH_RATE_LIMIT_MAX / 2)),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler,
});

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: config.isTest ? 10000 : config.API_RATE_LIMIT_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler,
});

/** Limits how fast one client can create transaction requests (spam protection). */
export const requestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.isTest ? 10000 : config.REQUEST_RATE_LIMIT_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) =>
    res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message: 'You are sending requests too quickly. Please wait a few minutes.' } }),
});

// ─── Stage 4: per-account limits on sensitive actions (run AFTER authenticate) ───
const perUser = (windowMs, limit, message) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req) => `u:${req.user?.id}`,
    handler: (_req, res) => res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message } }),
  });

/** Reports per student per hour (with the one-open-report-per-target rule, this stops report spam). */
export const reportLimiter = perUser(60 * 60 * 1000, config.REPORT_RATE_LIMIT_MAX, 'You have sent many reports recently. Please wait before reporting again.');
export const reviewLimiter = perUser(60 * 60 * 1000, 20, 'You are posting reviews too quickly. Please wait a while.');
/** Admin moderation actions (suspend, deactivate, remove, resolve) per admin per minute. */
export const adminActionLimiter = perUser(60 * 1000, config.isTest ? 1000 : 60, 'Too many moderation actions in a short time. Please slow down.');
