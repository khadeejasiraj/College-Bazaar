// Module 7 — reports & complaints.
//
// Students report a PRODUCT, another USER, or a REVIEW. The reporter always comes
// from the token. Abuse prevention: one OPEN report per reporter per target
// (partial unique index), you cannot report yourself or your own listing, and
// submissions are rate-limited per student (rateLimiters.js).
// Admins move a report PENDING → UNDER_REVIEW → RESOLVED | REJECTED, keep
// internal notes, and may take a moderation action while resolving; the action,
// the report change and both audit rows commit in one transaction.
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { logAdminAction } from './audit.service.js';
import { safeNotify } from './notification.service.js';
import { moderateProductTx, suspendStudentTx, withAfterCommit } from './admin.service.js';
import { setReviewStatusTx } from './review.service.js';

const OPEN = ['PENDING', 'UNDER_REVIEW'];
const brief = { select: { id: true, fullName: true, email: true, profileImage: true, accountStatus: true } };

export const reportInclude = {
  reporter: brief,
  reportedUser: brief,
  resolvedBy: { select: { id: true, fullName: true } },
  product: { select: { id: true, title: true, status: true, sellerId: true, removedByAdminAt: true, images: { orderBy: { position: 'asc' }, take: 1 } } },
  review: { select: { id: true, rating: true, comment: true, status: true, reviewerId: true, revieweeId: true, transactionId: true } },
};

const person = (u, { email = false } = {}) =>
  u && { id: u.id, fullName: u.fullName, profileImage: u.profileImage, accountStatus: u.accountStatus, ...(email ? { email: u.email } : {}) };

/** `admin` adds internal fields; the reporter never sees adminNotes or other people's emails. */
export const serializeReport = (r, { admin = false } = {}) => ({
  id: r.id,
  targetType: r.targetType,
  category: r.category,
  description: r.description,
  status: r.status,
  productTitle: r.productTitle || r.product?.title || null,
  product: r.product
    ? { id: r.product.id, title: r.product.title, status: r.product.status, removedByAdmin: Boolean(r.product.removedByAdminAt), primaryImage: r.product.images?.[0]?.imageUrl || null }
    : null,
  reportedUser: person(r.reportedUser, { email: admin }),
  review: r.review ? { id: r.review.id, rating: r.review.rating, comment: r.review.comment, status: r.review.status, transactionId: admin ? r.review.transactionId : undefined } : null,
  resolutionDetails: r.resolutionDetails,
  actionTaken: r.actionTaken,
  resolvedAt: r.resolvedAt,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
  ...(admin ? { reporter: person(r.reporter, { email: true }), adminNotes: r.adminNotes, resolvedBy: r.resolvedBy ? { id: r.resolvedBy.id, fullName: r.resolvedBy.fullName } : null } : {}),
});

// ─── Student side ──────────────────────────────────────────────────────────
export const createReport = async (user, { targetType, productId, userId, reviewId, category, description }) => {
  let data;
  if (targetType === 'PRODUCT') {
    const p = await prisma.product.findUnique({ where: { id: productId }, select: { id: true, title: true, sellerId: true } });
    if (!p) throw ApiError.notFound('This listing does not exist.', 'PRODUCT_NOT_FOUND');
    if (p.sellerId === user.id) throw ApiError.badRequest('You cannot report your own listing.', 'OWN_TARGET');
    data = { productId: p.id, productTitle: p.title, reportedUserId: p.sellerId, targetKey: `PRODUCT:${p.id}` };
  } else if (targetType === 'USER') {
    if (userId === user.id) throw ApiError.badRequest('You cannot report yourself.', 'OWN_TARGET');
    const u = await prisma.user.findFirst({ where: { id: userId, role: 'STUDENT' }, select: { id: true } });
    if (!u) throw ApiError.notFound('Student not found.', 'USER_NOT_FOUND');
    data = { reportedUserId: u.id, targetKey: `USER:${u.id}` };
  } else {
    const r = await prisma.review.findUnique({ where: { id: reviewId }, select: { id: true, reviewerId: true, revieweeId: true, status: true } });
    if (!r || r.status !== 'VISIBLE') throw ApiError.notFound('This review does not exist.', 'REVIEW_NOT_FOUND');
    if (r.reviewerId === user.id) throw ApiError.badRequest('You cannot report your own review.', 'OWN_TARGET');
    data = { reviewId: r.id, reportedUserId: r.reviewerId, targetKey: `REVIEW:${r.id}` };
  }
  try {
    return await prisma.report.create({
      data: { reporterId: user.id, targetType, category, description, ...data },
      include: reportInclude,
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw ApiError.conflict('You already reported this and it is still being reviewed.', 'DUPLICATE_REPORT');
    }
    throw err;
  }
};

export const myReports = async (userId, { skip, limit }) => {
  const where = { reporterId: userId };
  const [items, total] = await Promise.all([
    prisma.report.findMany({ where, include: reportInclude, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.report.count({ where }),
  ]);
  return { items, total };
};

// ─── Admin side ────────────────────────────────────────────────────────────
export const adminListReports = async ({ status, targetType, category, search, skip, limit }) => {
  const where = {
    ...(status === 'OPEN' ? { status: { in: OPEN } } : status && status !== 'ALL' ? { status } : {}),
    ...(targetType ? { targetType } : {}),
    ...(category ? { category } : {}),
    ...(search
      ? {
          OR: [
            { description: { contains: search, mode: 'insensitive' } },
            { productTitle: { contains: search, mode: 'insensitive' } },
            { reporter: { fullName: { contains: search, mode: 'insensitive' } } },
            { reportedUser: { fullName: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
  const [items, total, counts] = await Promise.all([
    prisma.report.findMany({ where, include: reportInclude, orderBy: [{ createdAt: 'desc' }], skip, take: limit }),
    prisma.report.count({ where }),
    prisma.report.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);
  return { items, total, counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
};

export const adminGetReport = async (id) => {
  const report = await prisma.report.findUnique({ where: { id }, include: reportInclude });
  if (!report) throw ApiError.notFound('Report not found.', 'REPORT_NOT_FOUND');
  const [otherReports, audit, reviewTransaction] = await Promise.all([
    prisma.report.findMany({
      where: { targetKey: report.targetKey, NOT: { id } },
      include: { reporter: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
    prisma.adminAuditLog.findMany({
      where: { OR: [{ targetType: 'REPORT', targetId: id }, { metadata: { path: ['reportId'], equals: id } }] },
      include: { admin: { select: { fullName: true } } },
      orderBy: { createdAt: 'asc' },
    }),
    // Review reports: show the transaction the review belongs to.
    report.review
      ? prisma.transactionRequest.findUnique({
          where: { id: report.review.transactionId },
          select: { id: true, requestType: true, status: true, productTitle: true, completedAt: true, requester: { select: { id: true, fullName: true } }, seller: { select: { id: true, fullName: true } } },
        })
      : null,
  ]);
  return { report, otherReports, audit, reviewTransaction };
};

/** Allowed moderation actions per report type (suspending the seller/author is allowed from any report about them). */
export const ACTIONS_FOR_TARGET = { PRODUCT: ['PRODUCT_REMOVED', 'USER_SUSPENDED'], USER: ['USER_SUSPENDED'], REVIEW: ['REVIEW_REMOVED', 'USER_SUSPENDED'] };

/**
 * One endpoint for every admin change to a report:
 *  { status?, adminNotes?, resolutionDetails?, action?, actionReason? }
 * Closing (RESOLVED/REJECTED) is final and requires resolutionDetails, which the
 * reporter sees. `action` (RESOLVED only) runs the moderation in the same transaction.
 */
export const adminUpdateReport = (admin, id, { status, adminNotes, resolutionDetails, action = 'NONE', actionReason }) =>
  withAfterCommit(async (tx) => {
    const r = await tx.report.findUnique({ where: { id }, include: { product: true, review: true } });
    if (!r) throw ApiError.notFound('Report not found.', 'REPORT_NOT_FOUND');
    if (!OPEN.includes(r.status)) throw ApiError.conflict('This report is closed and can no longer be changed.', 'REPORT_CLOSED');
    const closing = status === 'RESOLVED' || status === 'REJECTED';
    if (closing && !resolutionDetails) {
      throw ApiError.badRequest('Describe the outcome for the reporter before closing the report.', 'VALIDATION_ERROR', [
        { field: 'resolutionDetails', message: 'Resolution details are required to close a report.' },
      ]);
    }
    if (action !== 'NONE') {
      if (status !== 'RESOLVED') throw ApiError.badRequest('A moderation action can only be taken when resolving a report.', 'VALIDATION_ERROR');
      if (!ACTIONS_FOR_TARGET[r.targetType].includes(action)) {
        throw ApiError.badRequest(`That action does not apply to a ${r.targetType.toLowerCase()} report.`, 'INVALID_ACTION');
      }
    }

    const afters = [];
    const reason = (actionReason || resolutionDetails || '').trim();
    // Same rule as the direct suspend / remove endpoints: the affected student sees this reason.
    if (action !== 'NONE' && reason.length < 5) {
      throw ApiError.badRequest('Validation failed', 'VALIDATION_ERROR', [
        { field: 'actionReason', message: 'Give a reason of at least 5 characters for this action.' },
      ]);
    }
    if (action === 'PRODUCT_REMOVED') {
      if (!r.productId) throw ApiError.conflict('The reported listing no longer exists.', 'PRODUCT_NOT_FOUND');
      afters.push((await moderateProductTx(tx, admin, r.productId, 'REMOVE', reason, { reportId: id })).after);
    } else if (action === 'USER_SUSPENDED') {
      if (!r.reportedUserId) throw ApiError.conflict('No student is linked to this report.', 'USER_NOT_FOUND');
      afters.push((await suspendStudentTx(tx, admin, r.reportedUserId, reason, { reportId: id })).after);
    } else if (action === 'REVIEW_REMOVED') {
      if (!r.reviewId) throw ApiError.conflict('The reported review no longer exists.', 'REVIEW_NOT_FOUND');
      await setReviewStatusTx(tx, admin, r.reviewId, 'REMOVED', reason, { reportId: id });
    }

    const data = {
      ...(status ? { status } : {}),
      ...(adminNotes !== undefined ? { adminNotes: adminNotes || null } : {}),
      ...(closing ? { resolutionDetails, resolvedAt: new Date(), resolvedById: admin.id, actionTaken: action } : {}),
    };
    if (!Object.keys(data).length) throw ApiError.badRequest('Nothing to update.', 'VALIDATION_ERROR');
    // Conditional update guards against two admins closing the same report at once.
    const res = await tx.report.updateMany({ where: { id, status: r.status }, data });
    if (res.count !== 1) throw ApiError.conflict('This report was just updated by someone else. Please refresh.', 'REPORT_STATE_CHANGED');

    await logAdminAction(tx, {
      adminId: admin.id,
      actionType: status === 'RESOLVED' ? 'REPORT_RESOLVED' : status === 'REJECTED' ? 'REPORT_REJECTED' : 'REPORT_UPDATED',
      targetType: 'REPORT',
      targetId: id,
      reason: closing ? resolutionDetails : null,
      metadata: {
        previousStatus: r.status,
        newStatus: status || r.status,
        notesChanged: adminNotes !== undefined && (adminNotes || null) !== r.adminNotes,
        action,
      },
    });
    if (closing) {
      afters.push(() =>
        safeNotify({
          userId: r.reporterId,
          type: 'REPORT_UPDATE',
          title: status === 'RESOLVED' ? 'Your report was resolved' : 'Your report was reviewed',
          message: `${status === 'RESOLVED' ? 'Action was taken on' : 'No action was needed on'} your report${r.productTitle ? ` about “${r.productTitle}”` : ''}. ${resolutionDetails}`,
          entityType: 'REPORT',
          entityId: id,
        }),
      );
    }
    return {
      result: await tx.report.findUnique({ where: { id }, include: reportInclude }),
      after: async () => {
        for (const a of afters) await a();
      },
    };
  });
