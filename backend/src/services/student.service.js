import { prisma } from '../config/prisma.js';
import { ratingSummary } from './review.service.js';
import { ApiError } from '../utils/ApiError.js';
import { deleteImage, uploadImage } from './storage.service.js';

export const updateProfile = async (user, data, file) => {
  const update = {};
  if (data.fullName !== undefined) update.fullName = data.fullName;
  if (data.academicYear !== undefined) update.academicYear = data.academicYear;
  if (data.phoneNumber !== undefined) update.phoneNumber = data.phoneNumber;
  if (data.departmentId !== undefined) {
    const dep = await prisma.department.findFirst({ where: { id: data.departmentId, isActive: true } });
    if (!dep) throw ApiError.badRequest('Please select a valid department.', 'VALIDATION_ERROR', [{ field: 'departmentId', message: 'Please select a valid department.' }]);
    update.departmentId = dep.id;
  }

  const oldImage = user.profileImagePublicId ? { publicId: user.profileImagePublicId, provider: user.profileImageProvider } : null;
  let newImage = null;
  if (file) {
    newImage = await uploadImage(file, 'profiles');
    Object.assign(update, { profileImage: newImage.url, profileImagePublicId: newImage.publicId, profileImageProvider: newImage.provider });
  } else if (data.removeProfileImage) {
    Object.assign(update, { profileImage: null, profileImagePublicId: null, profileImageProvider: null });
  }

  try {
    const updated = await prisma.user.update({ where: { id: user.id }, data: update, include: { department: true } });
    if ((newImage || data.removeProfileImage) && oldImage) await deleteImage(oldImage);
    return updated;
  } catch (err) {
    if (newImage) await deleteImage(newImage);
    throw err;
  }
};

/**
 * Module 8: what one student may see about another before interacting — public
 * fields, rating summary and activity counts. Never email or phone.
 */
export const getPublicProfile = async (viewer, id) => {
  const u = await prisma.user.findFirst({
    where: { id, role: 'STUDENT', verificationStatus: 'APPROVED' },
    include: { department: true },
  });
  // Suspended/deactivated students are not shown to other students (admins can still see them).
  if (!u || (u.accountStatus !== 'ACTIVE' && viewer.role !== 'ADMIN')) throw ApiError.notFound('Student not found.', 'USER_NOT_FOUND');
  const [activeListings, completedDeals, rating] = await Promise.all([
    prisma.product.count({ where: { sellerId: id, status: 'ACTIVE' } }),
    prisma.transactionRequest.count({ where: { status: 'COMPLETED', OR: [{ requesterId: id }, { sellerId: id }] } }),
    ratingSummary(id),
  ]);
  return {
    id: u.id,
    fullName: u.fullName,
    profileImage: u.profileImage,
    department: u.department?.name ?? null,
    academicYear: u.academicYear,
    memberSince: u.createdAt,
    isSelf: viewer.id === u.id,
    activeListings,
    completedDeals,
    rating,
  };
};
