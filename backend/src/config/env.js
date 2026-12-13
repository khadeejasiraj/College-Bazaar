import 'dotenv/config';
import { z } from 'zod';

const bool = (def) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === '' ? def : ['true', '1', 'yes'].includes(v.toLowerCase())));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5050),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TOKEN_DAYS: z.coerce.number().int().positive().default(30),
  SESSION_REFRESH_TOKEN_HOURS: z.coerce.number().int().positive().default(24),
  COLLEGE_EMAIL_DOMAINS: z.string().default(''),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  CLOUDINARY_FOLDER: z.string().default('college-bazaar'),
  MAX_PRODUCT_IMAGES: z.coerce.number().int().min(1).max(10).default(5),
  MAX_IMAGE_SIZE_MB: z.coerce.number().positive().max(20).default(5),
  UPLOAD_DIR: z.string().default('uploads'),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: bool(false),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  MAIL_FROM: z.string().default('College Bazaar <no-reply@example.com>'),
  PASSWORD_RESET_TOKEN_MINUTES: z.coerce.number().int().positive().default(30),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  AUTH_RATE_LIMIT_WINDOW_MIN: z.coerce.number().int().positive().default(15),
  /** General API requests per IP per minute. Raise it if many students share one campus IP (NAT). */
  API_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  /** New purchase/exchange/donation requests per IP per 15 minutes. */
  REQUEST_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(40),
  /** Chat messages one student may send per minute (REST + Socket.IO combined). */
  MESSAGE_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),
  /** Module 6: internal URL of the Python/Flask AI service (server-to-server only, never sent to the browser). */
  AI_SERVICE_URL: z.string().url().default('http://127.0.0.1:5055'),
  /** Optional shared secret sent to the AI service as X-Internal-Key. */
  AI_SERVICE_KEY: z.string().optional().default(''),
  AI_SERVICE_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  // Stage 4 — analytics buckets (days/weeks/months) are computed in this time zone.
  APP_TIMEZONE: z.string().default('Asia/Kolkata'),
  REPORT_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  COOKIE_SECURE: bool(false),
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  TRUST_PROXY: bool(false),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Print only variable names + messages — never values.
  console.error('❌ Invalid environment configuration:');
  for (const issue of parsed.error.issues) console.error(`   ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

const env = parsed.data;

export const config = {
  ...env,
  isProduction: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  corsOrigins: env.FRONTEND_URL.split(',').map((s) => s.trim()).filter(Boolean),
  envCollegeDomains: env.COLLEGE_EMAIL_DOMAINS.split(',').map((d) => d.trim().toLowerCase()).filter(Boolean),
  cloudinaryEnabled: Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET),
  smtpEnabled: Boolean(env.SMTP_HOST),
  maxImageBytes: Math.round(env.MAX_IMAGE_SIZE_MB * 1024 * 1024),
  cookieSecure: env.COOKIE_SECURE || env.NODE_ENV === 'production',
};
