import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyAccessToken } from '../services/token.service.js';

/**
 * Verifies the Bearer access token and loads the user FRESH from PostgreSQL.
 * Role and verification status are never taken from the token or the client.
 */
export const authenticate = async (req, _res, next) => {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(ApiError.unauthorized());

  const payload = verifyAccessToken(token);
  const user = await prisma.user.findUnique({ where: { id: payload.sub }, include: { department: true } });
  if (!user) return next(ApiError.unauthorized('Account no longer exists.', 'INVALID_TOKEN'));

  // Tokens issued before the last password change are no longer valid.
  if (user.passwordChangedAt && payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) {
    return next(ApiError.unauthorized('Your password was changed. Please log in again.', 'TOKEN_REVOKED'));
  }
  req.user = user;
  next();
};

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) return next(ApiError.unauthorized());
  if (!roles.includes(req.user.role)) return next(ApiError.forbidden());
  next();
};

/** Students must be APPROVED by an admin and not suspended/deactivated. Admins pass through. */
export const requireApproved = (req, _res, next) => {
  const u = req.user;
  if (!u) return next(ApiError.unauthorized());
  if (u.role === 'ADMIN') return next();
  if (u.verificationStatus === 'PENDING') {
    return next(ApiError.forbidden('Your account is awaiting admin verification.', 'ACCOUNT_PENDING'));
  }
  if (u.verificationStatus === 'REJECTED') {
    return next(ApiError.forbidden('Your registration was not approved.', 'ACCOUNT_REJECTED'));
  }
  // Module 7: a suspended (or deactivated) student cannot list, request, chat or browse.
  if (u.accountStatus === 'SUSPENDED') {
    return next(ApiError.forbidden('Your account has been suspended by an administrator.', 'ACCOUNT_SUSPENDED'));
  }
  if (u.accountStatus === 'DEACTIVATED') {
    return next(ApiError.forbidden('This account has been deactivated.', 'ACCOUNT_DEACTIVATED'));
  }
  next();
};

/** Blocks everything except password change until a forced change is completed. */
export const requirePasswordFresh = (req, _res, next) => {
  if (req.user?.mustChangePassword) {
    return next(ApiError.forbidden('You must change your password before continuing.', 'PASSWORD_CHANGE_REQUIRED'));
  }
  next();
};

export const approvedStudent = [authenticate, requireRole('STUDENT'), requireApproved];
export const approvedUser = [authenticate, requireApproved, requirePasswordFresh];
export const adminOnly = [authenticate, requireRole('ADMIN'), requirePasswordFresh];
