// Prepares the TEST database for the browser E2E suite: migrate → wipe → seed.
// Only ever touches TEST_DATABASE_URL (refuses if it equals DATABASE_URL).
import 'dotenv/config';
import { execSync } from 'node:child_process';

const url = process.env.TEST_DATABASE_URL;
if (!url || url === process.env.DATABASE_URL) {
  console.error('TEST_DATABASE_URL must be set and must differ from DATABASE_URL.');
  process.exit(1);
}
const env = { ...process.env, DATABASE_URL: url };
execSync('npx prisma migrate deploy', { stdio: 'inherit', env });

// Point Prisma at the test DB *before* loading the app modules, then reuse the test-suite wipe.
process.env.DATABASE_URL = url;
process.env.NODE_ENV = 'test';
const { resetDb, prisma } = await import('../tests/helpers.js');
await resetDb();
await prisma.$disconnect();
console.log('Test database wiped.');

execSync('node prisma/seed.js', { stdio: 'inherit', env });
