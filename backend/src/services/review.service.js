// Module 8 — transaction-based reviews.
//
// Eligibility is derived ONLY from the database: the TransactionRequest must be
// COMPLETED (both students confirmed the handover in Module 4) and the reviewer
// must be its requester or seller. The reviewee is always the OTHER participant,
// never taken from the client. One review per reviewer per transaction (unique
// index), immutable once posted. Exchanges are one request with two parties, so
// each side reviews the other once. Ratings are never stored as an editable
// average: they are aggregated from VISIBLE reviews, so the only way an admin
// can affect a rating is removing a review, which requires a reason and is audited.
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { emitEvent } from './events.service.js';
import { logAdminAction } from './audit.service.js';

const userBrief = { select: { id: true, fullName: true, profileImage: true, department: { select: { name: true } } } };
export const reviewInclude = {
  reviewer: userBrief,
  reviewee: userBrief,
  transaction: { select: { id: true, requestType: true, productTitle: true, productId: true, completedAt: true } },
};

const brief = (u) => u && { id: u.id, fullName: u.fullName, profileImage: u.profileImage, department: u.department?.name ?? null };

export const serializeReview = (r, { admin = false } = {}) => ({
  id: r.id,
  rating: r.rating,
  comment: r.status === 'VISIBLE' || admin ? r.comment : null,
  status: r.status,
  reviewer: brief(r.reviewer),
  reviewee: brief(r.reviewee),
  transaction: r.transaction && {
    id: r.transaction.id,
    requestType: r.transaction.requestType,
    productTitle: r.transaction.productTitle,
    productId: r.transaction.productId,
    completedAt: r.transaction.completedAt,
  },
  createdAt: r.createdAt,
  ...(admin
    ? { removedReason: r.removedReason, removedAt: r.removedAt, removedBy: r.removedBy ? { id: r.removedBy.id, fullName: r.removedBy.fullName } : null }
    : {}),
});

/** Average + count + 1–5 distribution over VISIBLE reviews (rounded to 1 decimal). */
export const ratingSummary = async (userId) => {
  const rows = await prisma.review.groupBy({
    by: ['rating'],
    where: { revieweeId: userId, status: 'VISIBLE' },
    _count: { _all: true },
  });
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let count = 0;
  let sum = 0;
  for (const r of rows) {
    distribution[r.rating] = r._count._all;
    count += r._count._all;
    sum += r.rating * r._count._all;
  }
  return { average: count ? Math.round((sum / count) * 10) / 10 : null, count, distribution };
};

const otherParty = (t, userId) => (t.requesterId === userId ? t.sellerId : t.requesterId);

export const createReview = async (user, { transactionId, rating, comment }) => {
  const t = await prisma.transactionRequest.findUnique({ where: { id: transactionId }, select: { id: true, status: true, requesterId: true, sellerId: true, productTitle: true } });
  if (!t) throw ApiError.notFound('This transaction does not exist.', 'TRANSACTION_NOT_FOUND');
  if (t.requesterId !== user.id && t.sellerId !== user.id) {
    throw ApiError.forbidden('Only the two students in this transaction can review each other.', 'NOT_TRANSACTION_PARTICIPANT');
  }
  if (t.status !== 'COMPLETED') {
    throw ApiError.conflict('You can review only after both of you have confirmed the handover.', 'TRANSACTION_NOT_COMPLETED');
  }
  const revieweeId = otherParty(t, user.id);
  if (revieweeId === user.id) throw ApiError.badRequest('You cannot review yourself.', 'SELF_REVIEW');
  let review;
  try {
    review = await prisma.review.create({
      data: { transactionId, reviewerId: user.id, revieweeId, rating, comment: comment || null },
      include: reviewInclude,
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw ApiError.conflict('You have already reviewed this transaction.', 'ALREADY_REVIEWED');
    }
    throw err;
  }
  emitEvent('review.created', {
    reviewId: review.id,
    revieweeId,
    reviewerName: user.fullName,
    rating,
    productTitle: t.productTitle,
  });
  return review;
};

export const listUserReviews = async (userId, { skip, limit }) => {
  const target = await prisma.user.findFirst({ where: { id: userId, role: 'STUDENT' }, select: { id: true } });
  if (!target) throw ApiError.notFound('Student not found.', 'USER_NOT_FOUND');
  const where = { revieweeId: userId, status: 'VISIBLE' };
  const [items, total, summary] = await Promise.all([
    prisma.review.findMany({ where, include: reviewInclude, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.review.count({ where }),
    ratingSummary(userId),
  ]);
  return { items, total, summary };
};

/** Both reviews of a transaction + whether the viewer can still write theirs. Participants (and admins) only. */
export const transactionReviews = async (user, transactionId) => {
  const t = await prisma.transactionRequest.findUnique({ where: { id: transactionId } });
  if (!t) throw ApiError.notFound('This transaction does not exist.', 'TRANSACTION_NOT_FOUND');
  const participant = t.requesterId === user.id || t.sellerId === user.id;
  if (!participant && user.role !== 'ADMIN') {
    throw ApiError.forbidden('Only the two students in this transaction can see its reviews.', 'NOT_TRANSACTION_PARTICIPANT');
  }
  const reviews = await prisma.review.findMany({ where: { transactionId }, include: reviewInclude, orderBy: { createdAt: 'asc' } });
  const mine = participant ? reviews.find((r) => r.reviewerId === user.id) : null;
  return {
    transactionId,
    status: t.status,
    canReview: participant && t.status === 'COMPLETED' && !mine,
    myReview: mine || null,
    reviewOfMe: participant ? reviews.find((r) => r.revieweeId === user.id) || null : null,
    reviews,
  };
};

/** Completed transactions the student has not reviewed yet. */
export const pendingReviews = async (userId, { limit = 20 } = {}) => {
  const rows = await prisma.transactionRequest.findMany({
    where: {
      status: 'COMPLETED',
      OR: [{ requesterId: userId }, { sellerId: userId }],
      reviews: { none: { reviewerId: userId } },
    },
    include: {
      requester: userBrief,
      seller: userBrief,
      product: { include: { images: { orderBy: { position: 'asc' }, take: 1 } } },
    },
    orderBy: { completedAt: 'desc' },
    take: limit,
  });
  return rows.map((t) => {
    const other = t.requesterId === userId ? t.seller : t.requester;
    return {
      transactionId: t.id,
      requestType: t.requestType,
      productTitle: t.productTitle,
      productImage: t.product?.images?.[0]?.imageUrl || null,
      completedAt: t.completedAt,
      otherParty: brief(other),
    };
  });
};

export const writtenReviews = (userId, { skip, limit }) =>
  Promise.all([
    prisma.review.findMany({ where: { reviewerId: userId }, include: reviewInclude, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.review.count({ where: { reviewerId: userId } }),
  ]).then(([items, total]) => ({ items, total }));

// ─── Admin moderation ──────────────────────────────────────────────────────
export const adminListReviews = async ({ status, reported, search, skip, limit }) => {
  const where = {
    ...(status && status !== 'ALL' ? { status } : {}),
    ...(reported ? { reports: { some: { status: { in: ['PENDING', 'UNDER_REVIEW'] } } } } : {}),
    ...(search
      ? {
          OR: [
            { comment: { contains: search, mode: 'insensitive' } },
            { reviewer: { fullName: { contains: search, mode: 'insensitive' } } },
            { reviewee: { fullName: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    prisma.review.findMany({
      where,
      include: {
        ...reviewInclude,
        removedBy: { select: { id: true, fullName: true } },
        _count: { select: { reports: { where: { status: { in: ['PENDING', 'UNDER_REVIEW'] } } } } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.review.count({ where }),
  ]);
  return { items, total };
};

/** Inside the caller's transaction so a report resolution and the removal commit together. */
export const setReviewStatusTx = async (tx, admin, id, status, reason, metadata = {}) => {
  const r = await tx.review.findUnique({ where: { id } });
  if (!r) throw ApiError.notFound('Review not found.', 'REVIEW_NOT_FOUND');
  if (r.status === status) {
    throw ApiError.conflict(status === 'REMOVED' ? 'This review is already removed.' : 'This review is already visible.', 'REVIEW_STATE_UNCHANGED');
  }
  const updated = await tx.review.update({
    where: { id },
    data:
      status === 'REMOVED'
        ? { status, removedReason: reason, removedAt: new Date(), removedById: admin.id }
        : { status, removedReason: null, removedAt: null, removedById: null },
  });
  await logAdminAction(tx, {
    adminId: admin.id,
    actionType: status === 'REMOVED' ? 'REVIEW_REMOVED' : 'REVIEW_RESTORED',
    targetType: 'REVIEW',
    targetId: id,
    reason,
    metadata: { rating: r.rating, reviewerId: r.reviewerId, revieweeId: r.revieweeId, transactionId: r.transactionId, ...metadata },
  });
  return updated;
};

export const setReviewStatus = async (admin, id, status, reason) => {
  await prisma.$transaction((tx) => setReviewStatusTx(tx, admin, id, status, reason));
  return prisma.review.findUnique({ where: { id }, include: { ...reviewInclude, removedBy: { select: { id: true, fullName: true } } } });
};
