// Runs the API test-suite against a SEPARATE database (TEST_DATABASE_URL).
import 'dotenv/config';
import { execSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const url = process.env.TEST_DATABASE_URL;
if (!url) {
  console.error('TEST_DATABASE_URL is not set in backend/.env');
  process.exit(1);
}
if (url === process.env.DATABASE_URL) {
  console.error('Refusing to run: TEST_DATABASE_URL must differ from DATABASE_URL (tests wipe the test DB).');
  process.exit(1);
}
const env = {
  ...process.env,
  NODE_ENV: 'test',
  DATABASE_URL: url,
  AUTH_RATE_LIMIT_MAX: '1000',
  UPLOAD_DIR: path.join(os.tmpdir(), 'college-bazaar-test-uploads'),
  CLOUDINARY_CLOUD_NAME: '',
  CLOUDINARY_API_KEY: '',
  CLOUDINARY_API_SECRET: '',
  SMTP_HOST: '',
  // Module 6: tests/ai.test.js starts the real Flask AI service on this port with this key.
  AI_SERVICE_URL: 'http://127.0.0.1:5056',
  AI_SERVICE_KEY: 'test-internal-key-123',
  MESSAGE_RATE_LIMIT_MAX: '30',
};
execSync('npx prisma migrate deploy', { stdio: 'inherit', env });
execSync(`node --test --test-concurrency=1 ${process.argv.slice(2).join(' ') || "'tests/**/*.test.js'"}`, { stdio: 'inherit', env });
