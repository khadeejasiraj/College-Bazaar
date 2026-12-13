import { sendSuccess } from '../utils/response.js';
import { serializeUser } from '../utils/serializers.js';
import { ApiError } from '../utils/ApiError.js';
import * as auth from '../services/auth.service.js';
import { emailDeliveryMode } from '../services/email.service.js';
import {
  REFRESH_COOKIE,
  clearRefreshCookie,
  revokeRefreshToken,
  rotateRefreshToken,
  setRefreshCookie,
  signAccessToken,
} from '../services/token.service.js';

const respondWithSession = async (res, user, { persistent, status = 200, message }) => {
  const { accessToken, refresh } = await auth.createSession(user, { persistent });
  setRefreshCookie(res, refresh);
  return sendSuccess(res, { status, message, data: { accessToken, user: serializeUser(user) } });
};

export const register = async (req, res) => {
  const user = await auth.registerStudent(req.body, req.file);
  // Logged in immediately so the student lands on the "verification pending" screen.
  return respondWithSession(res, user, {
    persistent: false,
    status: 201,
    message: 'Registration successful. Your account is awaiting admin verification.',
  });
};

export const login = async (req, res) => {
  const user = await auth.authenticateCredentials(req.body, 'STUDENT');
  return respondWithSession(res, user, { persistent: req.body.rememberMe, message: 'Logged in successfully.' });
};

export const adminLogin = async (req, res) => {
  const user = await auth.authenticateCredentials(req.body, 'ADMIN');
  return respondWithSession(res, user, { persistent: false, message: 'Logged in as administrator.' });
};

export const refresh = async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) throw ApiError.unauthorized('No active session.', 'NO_SESSION');
  try {
    const { userId, refresh: next } = await rotateRefreshToken(token);
    const user = await auth.getUserById(userId);
    if (!user) throw ApiError.unauthorized('Account no longer exists.', 'SESSION_EXPIRED');
    if (user.accountStatus === 'DEACTIVATED') throw ApiError.unauthorized('This account has been deactivated.', 'SESSION_EXPIRED');
    setRefreshCookie(res, next);
    return sendSuccess(res, { data: { accessToken: signAccessToken(user), user: serializeUser(user) } });
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
};

export const logout = async (req, res) => {
  await revokeRefreshToken(req.cookies?.[REFRESH_COOKIE]);
  clearRefreshCookie(res);
  return sendSuccess(res, { message: 'Logged out.' });
};

export const me = async (req, res) => sendSuccess(res, { data: { user: serializeUser(req.user) } });

export const forgotPassword = async (req, res) => {
  if (emailDeliveryMode === 'disabled') {
    throw new ApiError(503, 'EMAIL_NOT_CONFIGURED', 'Password reset by email is not available yet. Please contact the administrator.');
  }
  await auth.requestPasswordReset(req.body.email);
  return sendSuccess(res, {
    message: 'If an account exists for that email, a password reset link has been sent.',
    data: { deliveryMode: emailDeliveryMode },
  });
};

export const resetPassword = async (req, res) => {
  await auth.resetPassword(req.body);
  clearRefreshCookie(res);
  return sendSuccess(res, { message: 'Your password has been reset. Please log in with your new password.' });
};

export const changePassword = async (req, res) => {
  const user = await auth.changePassword(req.user, req.body);
  // All old sessions are revoked; issue a fresh one for this device.
  return respondWithSession(res, user, { persistent: false, message: 'Password changed successfully.' });
};
