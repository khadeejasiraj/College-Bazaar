import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { sha256 } from '../utils/crypto.js';
import { ApiError } from '../utils/ApiError.js';

export const REFRESH_COOKIE = 'cb_refresh';

export const signAccessToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role, type: 'access' }, config.JWT_SECRET, {
    expiresIn: config.JWT_ACCESS_EXPIRES_IN,
    algorithm: 'HS256',
  });

export const verifyAccessToken = (token) => {
  try {
    const payload = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'] });
    if (payload.type !== 'access') throw ApiError.unauthorized('Invalid token.', 'INVALID_TOKEN');
    return payload;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err.name === 'TokenExpiredError') throw ApiError.unauthorized('Your session has expired.', 'TOKEN_EXPIRED');
    throw ApiError.unauthorized('Invalid authentication token.', 'INVALID_TOKEN');
  }
};

/** Issue a refresh token (JWT) and store its hash so it can be revoked. */
export const issueRefreshToken = async (userId, { persistent }) => {
  const ttlMs = persistent
    ? config.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000
    : config.SESSION_REFRESH_TOKEN_HOURS * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs);
  const record = await prisma.refreshToken.create({
    data: { userId, persistent, expiresAt, tokenHash: `pending-${crypto.randomUUID()}` },
  });
  const token = jwt.sign({ sub: userId, jti: record.id, type: 'refresh' }, config.JWT_REFRESH_SECRET, {
    expiresIn: Math.floor(ttlMs / 1000),
    algorithm: 'HS256',
  });
  await prisma.refreshToken.update({ where: { id: record.id }, data: { tokenHash: sha256(token) } });
  return { token, expiresAt, persistent };
};

/** Validate + rotate a refresh token. Reuse of a revoked token revokes every session of that user. */
export const rotateRefreshToken = async (token) => {
  let payload;
  try {
    payload = jwt.verify(token, config.JWT_REFRESH_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw ApiError.unauthorized('Your session has expired. Please log in again.', 'SESSION_EXPIRED');
  }
  if (payload.type !== 'refresh') throw ApiError.unauthorized('Invalid session.', 'SESSION_EXPIRED');

  const record = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!record || record.userId !== payload.sub) {
    throw ApiError.unauthorized('Invalid session.', 'SESSION_EXPIRED');
  }
  if (record.revokedAt) {
    await revokeAllRefreshTokens(record.userId);
    throw ApiError.unauthorized('Session was revoked. Please log in again.', 'SESSION_EXPIRED');
  }
  if (record.expiresAt < new Date()) throw ApiError.unauthorized('Your session has expired.', 'SESSION_EXPIRED');

  // Atomic revoke: only one concurrent refresh can win.
  const { count } = await prisma.refreshToken.updateMany({
    where: { id: record.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (count === 0) throw ApiError.unauthorized('Session was already refreshed.', 'SESSION_EXPIRED');

  const next = await issueRefreshToken(record.userId, { persistent: record.persistent });
  return { userId: record.userId, refresh: next };
};

export const revokeRefreshToken = async (token) => {
  if (!token) return;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: sha256(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
};

export const revokeAllRefreshTokens = (userId) =>
  prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });

export const setRefreshCookie = (res, { token, expiresAt, persistent }) => {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.COOKIE_SAMESITE,
    path: '/api/auth',
    // "Remember me" → persistent cookie; otherwise a browser-session cookie.
    ...(persistent ? { expires: expiresAt } : {}),
  });
};

export const clearRefreshCookie = (res) =>
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.COOKIE_SAMESITE,
    path: '/api/auth',
  });
