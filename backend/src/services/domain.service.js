import { prisma } from '../config/prisma.js';
import { config } from '../config/env.js';

/** Active domains from the database; falls back to COLLEGE_EMAIL_DOMAINS if the table is empty. */
export const getAllowedDomains = async () => {
  const rows = await prisma.collegeDomain.findMany({ where: { isActive: true }, select: { domain: true } });
  const total = rows.length ? rows.length : await prisma.collegeDomain.count();
  if (rows.length) return rows.map((r) => r.domain);
  return total === 0 ? config.envCollegeDomains : [];
};

/** Exact domain match (student@coet.in). Subdomains are NOT accepted implicitly. */
export const isCollegeEmail = async (email) => {
  const domain = email.split('@')[1]?.toLowerCase();
  if (!domain) return false;
  const allowed = await getAllowedDomains();
  return allowed.includes(domain);
};
