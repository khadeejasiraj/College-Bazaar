import { prisma } from '../config/prisma.js';
import { config } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { dummyVerify, hashPassword, verifyPassword } from '../utils/password.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { isCollegeEmail } from './domain.service.js';
import { deleteImage, uploadImage } from './storage.service.js';
import { sendPasswordResetEmail } from './email.service.js';
import { issueRefreshToken, revokeAllRefreshTokens, signAccessToken } from './token.service.js';

const userInclude = { department: true };

export const registerStudent = async (data, profileFile) => {
  if (!(await isCollegeEmail(data.email))) {
    throw ApiError.badRequest('Please register with your official college email address.', 'INVALID_COLLEGE_DOMAIN', [
      { field: 'email', message: 'This email domain is not an approved college domain.' },
    ]);
  }
  const existing = await prisma.user.findUnique({ where: { email: data.email }, select: { id: true } });
  if (existing) {
    throw ApiError.conflict('An account with this email already exists. Try logging in instead.', 'EMAIL_IN_USE');
  }
  const department = await prisma.department.findFirst({ where: { id: data.departmentId, isActive: true } });
  if (!department) {
    throw ApiError.badRequest('Please select a valid department.', 'VALIDATION_ERROR', [
      { field: 'departmentId', message: 'Please select a valid department.' },
    ]);
  }

  const passwordHash = await hashPassword(data.password);
  const image = profileFile ? await uploadImage(profileFile, 'profiles') : null;

  try {
    // role + verificationStatus are set server-side only.
    return await prisma.user.create({
      data: {
        fullName: data.fullName,
        email: data.email,
        passwordHash,
        phoneNumber: data.phoneNumber ?? null,
        departmentId: department.id,
        academicYear: data.academicYear,
        role: 'STUDENT',
        verificationStatus: 'PENDING',
        profileImage: image?.url ?? null,
        profileImagePublicId: image?.publicId ?? null,
        profileImageProvider: image?.provider ?? null,
      },
      include: userInclude,
    });
  } catch (err) {
    if (image) await deleteImage(image);
    if (err?.code === 'P2002') throw ApiError.conflict('An account with this email already exists.', 'EMAIL_IN_USE');
    throw err;
  }
};

/** Shared credential check; `role` restricts which login form may be used. */
export const authenticateCredentials = async ({ email, password }, role) => {
  const user = await prisma.user.findUnique({ where: { email }, include: userInclude });
  if (!user) {
    await dummyVerify(password);
    throw ApiError.unauthorized('Incorrect email or password.', 'INVALID_CREDENTIALS');
  }
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) throw ApiError.unauthorized('Incorrect email or password.', 'INVALID_CREDENTIALS');
  if (user.accountStatus === 'DEACTIVATED') {
    throw ApiError.forbidden('This account has been permanently deactivated. Contact the college administration.', 'ACCOUNT_DEACTIVATED');
  }
  if (user.role !== role) {
    throw ApiError.forbidden(
      role === 'ADMIN' ? 'This account is not an administrator.' : 'Administrators must sign in through the admin login page.',
      'WRONG_PORTAL',
    );
  }
  return prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() }, include: userInclude });
};

export const createSession = async (user, { persistent }) => {
  const accessToken = signAccessToken(user);
  const refresh = await issueRefreshToken(user.id, { persistent });
  return { accessToken, refresh };
};

export const getUserById = (id) => prisma.user.findUnique({ where: { id }, include: userInclude });

export const requestPasswordReset = async (email) => {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return; // do not reveal whether the email exists

  const raw = randomToken(32);
  const minutes = config.PASSWORD_RESET_TOKEN_MINUTES;
  await prisma.$transaction([
    // Invalidate earlier unused tokens so only the newest link works.
    prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }),
    prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: sha256(raw), expiresAt: new Date(Date.now() + minutes * 60 * 1000) },
    }),
  ]);
  const base = config.corsOrigins[0] || 'http://localhost:5173';
  try {
    await sendPasswordResetEmail({ to: user.email, name: user.fullName, resetUrl: `${base}/reset-password?token=${raw}`, minutes });
  } catch (err) {
    console.error('Password reset email failed:', err?.message);
  }
};

export const resetPassword = async ({ token, password }) => {
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw ApiError.badRequest('This reset link is invalid or has expired. Please request a new one.', 'INVALID_RESET_TOKEN');
  }
  const passwordHash = await hashPassword(password);
  const now = new Date();
  const { count } = await prisma.passwordResetToken.updateMany({
    where: { id: record.id, usedAt: null },
    data: { usedAt: now },
  });
  if (!count) throw ApiError.badRequest('This reset link has already been used.', 'INVALID_RESET_TOKEN');
  await prisma.user.update({
    where: { id: record.userId },
    data: { passwordHash, passwordChangedAt: now, mustChangePassword: false },
  });
  await revokeAllRefreshTokens(record.userId);
};

export const changePassword = async (user, { currentPassword, newPassword }) => {
  const fresh = await prisma.user.findUnique({ where: { id: user.id } });
  if (!(await verifyPassword(currentPassword, fresh.passwordHash))) {
    throw ApiError.badRequest('Current password is incorrect.', 'INVALID_CURRENT_PASSWORD', [
      { field: 'currentPassword', message: 'Current password is incorrect.' },
    ]);
  }
  // Floor to the second so a token issued right after this change stays valid (JWT iat has 1s resolution).
  const changedAt = new Date(Math.floor(Date.now() / 1000) * 1000);
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(newPassword), passwordChangedAt: changedAt, mustChangePassword: false },
    include: userInclude,
  });
  await revokeAllRefreshTokens(user.id);
  return updated;
};
