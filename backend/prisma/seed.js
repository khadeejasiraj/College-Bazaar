/**
 * Idempotent seed: departments, categories, college domains and the initial admin.
 * Safe to run repeatedly — it never deletes data and never overwrites an existing admin's password.
 *
 *   ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME come from backend/.env (never hard-coded).
 *   The admin must change the password on first login.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import { DEFAULT_CATEGORIES, DEFAULT_DEPARTMENTS } from '../src/config/constants.js';

const prisma = new PrismaClient();

const strong = (p) => p.length >= 10 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p);

async function main() {
  for (const [i, name] of DEFAULT_DEPARTMENTS.entries()) {
    await prisma.department.upsert({ where: { name }, update: {}, create: { name, sortOrder: i } });
  }
  console.log(`✔ Departments: ${DEFAULT_DEPARTMENTS.length}`);

  for (const [i, c] of DEFAULT_CATEGORIES.entries()) {
    await prisma.category.upsert({ where: { slug: c.slug }, update: {}, create: { ...c, sortOrder: i } });
  }
  console.log(`✔ Categories: ${DEFAULT_CATEGORIES.length}`);

  const domains = (process.env.COLLEGE_EMAIL_DOMAINS || '').split(',').map((d) => d.trim().toLowerCase()).filter(Boolean);
  for (const domain of domains) {
    await prisma.collegeDomain.upsert({ where: { domain }, update: {}, create: { domain } });
  }
  console.log(`✔ College domains: ${domains.join(', ') || '(none — set COLLEGE_EMAIL_DOMAINS)'}`);

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn('⚠ ADMIN_EMAIL / ADMIN_PASSWORD not set — skipping admin creation.');
    return;
  }
  if (!strong(password)) {
    throw new Error('ADMIN_PASSWORD must be ≥10 chars with upper, lower, digit and symbol.');
  }
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.role !== 'ADMIN') throw new Error(`${email} already exists as a non-admin account.`);
    console.log(`✔ Admin ${email} already exists (password unchanged).`);
    return;
  }
  await prisma.user.create({
    data: {
      fullName: process.env.ADMIN_NAME?.trim() || 'College Bazaar Admin',
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: 'ADMIN',
      verificationStatus: 'APPROVED',
      verifiedAt: new Date(),
      mustChangePassword: true,
    },
  });
  console.log(`✔ Admin created: ${email} (password change required on first login)`);
}

main()
  .catch((e) => {
    console.error('Seed failed:', e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
