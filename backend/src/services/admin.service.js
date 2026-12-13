// Module 1 + Module 7 — administration, trust & safety.
//
// Every admin action writes its AdminAuditLog row inside the SAME database
// transaction as the change. Side effects that must not run for a rolled-back
// change (notifications, socket disconnects, events) are returned as `after()`
// callbacks and run only after the commit.
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { productInclude } from './product.service.js';
import { cancelOpenRequestsForProducts, cancelOpenRequestsForUser } from './request.service.js';
import { emitEvent } from './events.service.js';
import { logAdminAction } from './audit.service.js';
import { safeNotify } from './notification.service.js';
import { revokeAllRefreshTokens } from './token.service.js';
import { disconnectUser } from '../sockets/hub.js';
import { ratingSummary } from './review.service.js';
import { CLOSED_STATUSES } from '../config/constants.js';

const OPEN_REPORT = ['PENDING', 'UNDER_REVIEW'];

const emitCancelled = (cancelled) => {
  for (const r of cancelled) {
    emitEvent('request.cancelled', { requestId: r.id, actorId: null, requesterId: r.requesterId, sellerId: r.sellerId, productId: r.productId, type: r.requestType });
  }
};

/** Runs `work(tx)` in a transaction, then its returned `after()` once committed. */
export const withAfterCommit = async (work) => {
  const { result, after } = await prisma.$transaction(work);
  if (after) await after().catch((err) => console.error('[admin] post-commit step failed:', err.message));
  return result;
};

// ─── Dashboard ─────────────────────────────────────────────────────────────
export const getDashboardStats = async () => {
  const [byStatus, byAccount, productsByStatus, reportsByStatus, reportedUsers, completed, recentPending, openProductReports] = await Promise.all([
    prisma.user.groupBy({ by: ['verificationStatus'], where: { role: 'STUDENT' }, _count: { _all: true } }),
    prisma.user.groupBy({ by: ['accountStatus'], where: { role: 'STUDENT' }, _count: { _all: true } }),
    prisma.product.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.report.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.report.findMany({ where: { reportedUserId: { not: null } }, distinct: ['reportedUserId'], select: { reportedUserId: true } }),
    prisma.transactionRequest.count({ where: { status: 'COMPLETED' } }),
    prisma.user.findMany({
      where: { role: 'STUDENT', verificationStatus: 'PENDING' },
      include: { department: true },
      orderBy: { createdAt: 'asc' },
      take: 5,
    }),
    prisma.report.count({ where: { targetType: 'PRODUCT', status: { in: OPEN_REPORT } } }),
  ]);
  const students = { PENDING: 0, APPROVED: 0, REJECTED: 0, TOTAL: 0, SUSPENDED: 0, DEACTIVATED: 0 };
  for (const r of byStatus) {
    students[r.verificationStatus] = r._count._all;
    students.TOTAL += r._count._all;
  }
  for (const r of byAccount) if (r.accountStatus !== 'ACTIVE') students[r.accountStatus] = r._count._all;
  const products = { ACTIVE: 0, SOLD: 0, ARCHIVED: 0, DONATED: 0, EXCHANGED: 0, TOTAL: 0 };
  for (const r of productsByStatus) {
    products[r.status] = r._count._all;
    products.TOTAL += r._count._all;
  }
  const reports = { PENDING: 0, UNDER_REVIEW: 0, RESOLVED: 0, REJECTED: 0, TOTAL: 0, OPEN_PRODUCT: openProductReports };
  for (const r of reportsByStatus) {
    reports[r.status] = r._count._all;
    reports.TOTAL += r._count._all;
  }
  return {
    students,
    products,
    reports,
    transactions: { COMPLETED: completed },
    reportedUsers: reportedUsers.length,
    recentPending,
    recentActivity: await recentActivity(),
  };
};

/** A merged feed of the latest real events across the platform (no synthetic entries). */
export const recentActivity = async (limit = 12) => {
  const take = limit;
  const [users, products, deals, reports, actions] = await Promise.all([
    prisma.user.findMany({ where: { role: 'STUDENT' }, orderBy: { createdAt: 'desc' }, take, select: { id: true, fullName: true, createdAt: true } }),
    prisma.product.findMany({ orderBy: { createdAt: 'desc' }, take, select: { id: true, title: true, createdAt: true, seller: { select: { fullName: true } } } }),
    prisma.transactionRequest.findMany({
      where: { status: 'COMPLETED' },
      orderBy: { completedAt: 'desc' },
      take,
      select: { id: true, productTitle: true, requestType: true, completedAt: true },
    }),
    prisma.report.findMany({ orderBy: { createdAt: 'desc' }, take, select: { id: true, targetType: true, category: true, createdAt: true, reporter: { select: { fullName: true } } } }),
    prisma.adminAuditLog.findMany({ orderBy: { createdAt: 'desc' }, take, include: { admin: { select: { fullName: true } } } }),
  ]);
  const feed = [
    ...users.map((u) => ({ kind: 'USER_REGISTERED', text: `${u.fullName} registered`, at: u.createdAt, link: `/admin/students/${u.id}` })),
    ...products.map((p) => ({ kind: 'PRODUCT_LISTED', text: `${p.seller.fullName} listed “${p.title}”`, at: p.createdAt, link: `/admin/products/${p.id}` })),
    ...deals.map((d) => ({ kind: 'TRANSACTION_COMPLETED', text: `${d.requestType.toLowerCase()} of “${d.productTitle}” completed`, at: d.completedAt, link: null })),
    ...reports.map((r) => ({ kind: 'REPORT_SUBMITTED', text: `${r.reporter.fullName} reported a ${r.targetType.toLowerCase()} (${r.category.replaceAll('_', ' ').toLowerCase()})`, at: r.createdAt, link: `/admin/reports/${r.id}` })),
    ...actions.map((a) => ({ kind: 'ADMIN_ACTION', text: `${a.admin.fullName}: ${a.actionType.replaceAll('_', ' ').toLowerCase()}`, at: a.createdAt, link: '/admin/audit-logs' })),
  ];
  return feed.sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, limit);
};

// ─── Students (user management) ────────────────────────────────────────────
export const listStudents = async ({ status, accountStatus, search, skip, limit }) => {
  const where = {
    role: 'STUDENT',
    ...(status && status !== 'ALL' ? { verificationStatus: status } : {}),
    ...(accountStatus && accountStatus !== 'ALL' ? { accountStatus } : {}),
    ...(search
      ? {
          OR: [
            { fullName: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
            { department: { name: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      include: { department: true, _count: { select: { products: true, reportsAgainst: true } } },
      orderBy: { createdAt: status === 'PENDING' ? 'asc' : 'desc' },
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);
  return { items, total };
};

export const getStudent = async (id, db = prisma) => {
  const student = await db.user.findFirst({
    where: { id, role: 'STUDENT' },
    include: {
      department: true,
      verifiedBy: { select: { fullName: true } },
      suspendedBy: { select: { fullName: true } },
      _count: { select: { products: true, reportsAgainst: true, reportsMade: true } },
    },
  });
  if (!student) throw ApiError.notFound('Student not found.', 'STUDENT_NOT_FOUND');
  return student;
};

/** Everything an admin needs before deciding: profile, listings, deals, rating, reports, history. */
export const getStudentDetail = async (id) => {
  const student = await getStudent(id);
  const party = { OR: [{ requesterId: id }, { sellerId: id }] };
  const [listings, transactions, txByStatus, rating, reports, audit] = await Promise.all([
    prisma.product.findMany({ where: { sellerId: id }, include: productInclude, orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.transactionRequest.findMany({
      where: party,
      include: { requester: { select: { id: true, fullName: true } }, seller: { select: { id: true, fullName: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 20,
    }),
    prisma.transactionRequest.groupBy({ by: ['status'], where: party, _count: { _all: true } }),
    ratingSummary(id),
    prisma.report.findMany({
      where: { reportedUserId: id },
      include: { reporter: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.adminAuditLog.findMany({ where: { targetType: 'USER', targetId: id }, include: { admin: { select: { fullName: true } } }, orderBy: { createdAt: 'desc' }, take: 20 }),
  ]);
  const txCounts = Object.fromEntries(txByStatus.map((r) => [r.status, r._count._all]));
  return { student, listings, transactions, txCounts, rating, reports, audit };
};

export const setVerification = async (admin, id, status, reason) =>
  withAfterCommit(async (tx) => {
    const before = await getStudent(id, tx); // ensures target is a STUDENT (admins cannot be modified here)
    const result = await tx.user.update({
      where: { id },
      data: {
        verificationStatus: status,
        rejectionReason: status === 'REJECTED' ? reason || null : null,
        verifiedAt: new Date(),
        verifiedById: admin.id,
      },
      include: { department: true, _count: { select: { products: true, reportsAgainst: true } } },
    });
    await logAdminAction(tx, {
      adminId: admin.id,
      actionType: status === 'APPROVED' ? 'STUDENT_APPROVED' : 'STUDENT_REJECTED',
      targetType: 'USER',
      targetId: id,
      reason: reason || null,
      metadata: { previousStatus: before.verificationStatus, newStatus: status },
    });
    return { result };
  });

/**
 * Suspend: blocks the student everywhere (REST guard, sockets, chat), hides their
 * listings from the marketplace, and cancels their open requests so the other
 * students are not left waiting. History is untouched; reversible.
 */
export const suspendStudentTx = async (tx, admin, id, reason, metadata = {}) => {
  const s = await getStudent(id, tx);
  if (s.accountStatus === 'SUSPENDED') throw ApiError.conflict('This account is already suspended.', 'ALREADY_SUSPENDED');
  if (s.accountStatus === 'DEACTIVATED') throw ApiError.conflict('This account is permanently deactivated.', 'ACCOUNT_DEACTIVATED');
  await tx.user.update({
    where: { id },
    data: { accountStatus: 'SUSPENDED', suspensionReason: reason, suspendedAt: new Date(), suspendedById: admin.id },
  });
  const cancelled = await cancelOpenRequestsForUser(tx, id, { reason: 'A student in this deal had their account suspended.' });
  await logAdminAction(tx, {
    adminId: admin.id,
    actionType: 'USER_SUSPENDED',
    targetType: 'USER',
    targetId: id,
    reason,
    metadata: { cancelledRequests: cancelled.length, ...metadata },
  });
  return {
    after: async () => {
      disconnectUser(id, 'account_suspended', { reason });
      emitCancelled(cancelled);
      await safeNotify({
        userId: id,
        type: 'ACCOUNT_SUSPENDED',
        title: 'Your account was suspended',
        message: `An administrator suspended your account. Reason: ${reason}`,
        entityType: 'USER',
        entityId: id,
      });
    },
  };
};

export const suspendStudent = (admin, id, reason) =>
  withAfterCommit(async (tx) => {
    const { after } = await suspendStudentTx(tx, admin, id, reason);
    return { result: await getStudent(id, tx), after };
  });

export const reactivateStudent = (admin, id, reason) =>
  withAfterCommit(async (tx) => {
    const s = await getStudent(id, tx);
    if (s.accountStatus === 'DEACTIVATED') {
      throw ApiError.conflict('Deactivated accounts are permanent and cannot be reactivated.', 'ACCOUNT_DEACTIVATED');
    }
    if (s.accountStatus !== 'SUSPENDED') throw ApiError.conflict('This account is not suspended.', 'NOT_SUSPENDED');
    await tx.user.update({ where: { id }, data: { accountStatus: 'ACTIVE', suspensionReason: null, suspendedAt: null, suspendedById: null } });
    await logAdminAction(tx, {
      adminId: admin.id,
      actionType: 'USER_REACTIVATED',
      targetType: 'USER',
      targetId: id,
      reason: reason || null,
      metadata: { suspendedAt: s.suspendedAt, suspensionReason: s.suspensionReason },
    });
    return {
      result: await getStudent(id, tx),
      after: () =>
        safeNotify({
          userId: id,
          type: 'ACCOUNT_REACTIVATED',
          title: 'Your account is active again',
          message: 'An administrator reactivated your account. Welcome back to College Bazaar.',
          entityType: 'USER',
          entityId: id,
        }),
    };
  });

/**
 * Permanent deactivation — deliberately a separate, two-step process: the
 * account must already be SUSPENDED, and the admin must type DEACTIVATE.
 * The user row is NOT deleted (listings, transactions, reviews and reports keep
 * their references); sign-in is refused and active listings are archived.
 */
export const deactivateStudent = (admin, id, reason) =>
  withAfterCommit(async (tx) => {
    const s = await getStudent(id, tx);
    if (s.accountStatus === 'DEACTIVATED') throw ApiError.conflict('This account is already deactivated.', 'ACCOUNT_DEACTIVATED');
    if (s.accountStatus !== 'SUSPENDED') {
      throw ApiError.conflict('Suspend the account first. Permanent deactivation is only possible for a suspended account.', 'NOT_SUSPENDED');
    }
    const now = new Date();
    const active = await tx.product.findMany({ where: { sellerId: id, status: 'ACTIVE' }, select: { id: true } });
    await tx.product.updateMany({ where: { sellerId: id, status: 'ACTIVE' }, data: { status: 'ARCHIVED', archivedAt: now } });
    const cancelled = [
      ...(await cancelOpenRequestsForUser(tx, id, { reason: 'A student in this deal no longer has an account.' })),
      ...(await cancelOpenRequestsForProducts(tx, active.map((p) => p.id), { reason: 'The listing was closed.' })),
    ];
    await tx.user.update({ where: { id }, data: { accountStatus: 'DEACTIVATED', deactivatedAt: now } });
    await logAdminAction(tx, {
      adminId: admin.id,
      actionType: 'USER_DEACTIVATED',
      targetType: 'USER',
      targetId: id,
      reason,
      metadata: { archivedListings: active.length, cancelledRequests: cancelled.length },
    });
    return {
      result: await getStudent(id, tx),
      after: async () => {
        await revokeAllRefreshTokens(id);
        disconnectUser(id, 'account_suspended', { reason });
        emitCancelled(cancelled);
      },
    };
  });

// ─── Products (moderation) ─────────────────────────────────────────────────
export const listAllProducts = async ({ status, search, categoryId, listingType, reported, removed, sellerId, skip, limit }) => {
  const where = {
    ...(status && status !== 'ALL' ? { status } : {}),
    ...(search ? { OR: [{ title: { contains: search, mode: 'insensitive' } }, { seller: { fullName: { contains: search, mode: 'insensitive' } } }] } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(listingType ? { listingType } : {}),
    ...(sellerId ? { sellerId } : {}),
    ...(reported ? { reports: { some: { status: { in: OPEN_REPORT } } } } : {}),
    ...(removed ? { removedByAdminAt: { not: null } } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: { ...productInclude, _count: { select: { reports: { where: { status: { in: OPEN_REPORT } } } } } },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.product.count({ where }),
  ]);
  return { items, total };
};

export const getProductDetail = async (id) => {
  const product = await prisma.product.findUnique({ where: { id }, include: { ...productInclude, moderatedBy: { select: { fullName: true } } } });
  if (!product) throw ApiError.notFound('Product not found.', 'PRODUCT_NOT_FOUND');
  const [sellerListings, reports, requests, audit, seller] = await Promise.all([
    prisma.product.findMany({ where: { sellerId: product.sellerId, NOT: { id } }, include: productInclude, orderBy: { createdAt: 'desc' }, take: 12 }),
    prisma.report.findMany({ where: { productId: id }, include: { reporter: { select: { id: true, fullName: true } } }, orderBy: { createdAt: 'desc' } }),
    prisma.transactionRequest.findMany({
      where: { productId: id },
      include: { requester: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
    prisma.adminAuditLog.findMany({ where: { targetType: 'PRODUCT', targetId: id }, include: { admin: { select: { fullName: true } } }, orderBy: { createdAt: 'desc' } }),
    getStudent(product.sellerId).catch(() => null),
  ]);
  return { product, seller, sellerListings, reports, requests, audit, sellerRating: seller ? await ratingSummary(seller.id) : null };
};

/**
 * REMOVE: listing leaves the marketplace (ARCHIVED + removedByAdminAt), open requests
 * on it are cancelled (buyers are notified through the normal request.cancelled
 * flow) and the seller is notified with the reason. Completed (sold/donated/
 * exchanged) listings stay as records. RESTORE: back to ACTIVE.
 */
export const moderateProductTx = async (tx, admin, id, action, reason, metadata = {}) => {
  const product = await tx.product.findUnique({ where: { id } });
  if (!product) throw ApiError.notFound('Product not found.', 'PRODUCT_NOT_FOUND');
  if (CLOSED_STATUSES.includes(product.status)) {
    throw ApiError.conflict('Completed listings are kept as transaction records and cannot be changed.', 'PRODUCT_SOLD');
  }
  let cancelled = [];
  if (action === 'REMOVE') {
    if (product.removedByAdminAt) throw ApiError.conflict('This listing has already been removed.', 'ALREADY_REMOVED');
    const res = await tx.product.updateMany({
      where: { id, status: product.status },
      data: { status: 'ARCHIVED', archivedAt: new Date(), removedByAdminAt: new Date(), moderationReason: reason, moderatedById: admin.id },
    });
    if (res.count !== 1) throw ApiError.conflict('This listing was just updated. Please refresh and try again.', 'PRODUCT_STATE_CHANGED');
    cancelled = await cancelOpenRequestsForProducts(tx, [id], { reason: 'An administrator removed this listing.', actorId: null });
  } else {
    // Only listings an administrator removed: a listing the seller archived is the seller's to restore.
    if (product.status !== 'ARCHIVED' || !product.removedByAdminAt) {
      throw ApiError.conflict('Only a listing removed by an administrator can be restored here.', 'NOT_REMOVED');
    }
    const res = await tx.product.updateMany({
      where: { id, status: 'ARCHIVED', removedByAdminAt: { not: null } },
      data: { status: 'ACTIVE', archivedAt: null, removedByAdminAt: null, moderationReason: null, moderatedById: admin.id },
    });
    if (res.count !== 1) throw ApiError.conflict('This listing was just updated. Please refresh and try again.', 'PRODUCT_STATE_CHANGED');
  }
  await logAdminAction(tx, {
    adminId: admin.id,
    actionType: action === 'REMOVE' ? 'PRODUCT_REMOVED' : 'PRODUCT_RESTORED',
    targetType: 'PRODUCT',
    targetId: id,
    reason,
    metadata: { title: product.title, sellerId: product.sellerId, previousStatus: product.status, cancelledRequests: cancelled.length, ...metadata },
  });
  return {
    after: async () => {
      emitCancelled(cancelled);
      await safeNotify(
        action === 'REMOVE'
          ? {
              userId: product.sellerId,
              type: 'PRODUCT_REMOVED',
              title: 'Your listing was removed',
              message: `An administrator removed “${product.title}”. Reason: ${reason}`,
              entityType: 'PRODUCT',
              entityId: id,
            }
          : {
              userId: product.sellerId,
              type: 'PRODUCT_RESTORED',
              title: 'Your listing was restored',
              message: `An administrator restored “${product.title}”. It is visible in the marketplace again.${reason ? ` Note: ${reason}` : ''}`,
              entityType: 'PRODUCT',
              entityId: id,
            },
      );
    },
  };
};

export const moderateProduct = (admin, id, action, reason) =>
  withAfterCommit(async (tx) => {
    const { after } = await moderateProductTx(tx, admin, id, action, reason);
    return { result: await tx.product.findUnique({ where: { id }, include: productInclude }), after };
  });

// ─── College email domains (audited) ──────────────────────────────────────
export const addDomain = (admin, domain) =>
  withAfterCommit(async (tx) => {
    const exists = await tx.collegeDomain.findUnique({ where: { domain } });
    if (exists) throw ApiError.conflict('This domain is already configured.', 'DUPLICATE');
    const result = await tx.collegeDomain.create({ data: { domain } });
    await logAdminAction(tx, { adminId: admin.id, actionType: 'DOMAIN_ADDED', targetType: 'DOMAIN', targetId: result.id, metadata: { domain } });
    return { result };
  });

export const toggleDomain = (admin, id, isActive) =>
  withAfterCommit(async (tx) => {
    const d = await tx.collegeDomain.findUnique({ where: { id } });
    if (!d) throw ApiError.notFound('Domain not found.', 'NOT_FOUND');
    if (!isActive) {
      const activeCount = await tx.collegeDomain.count({ where: { isActive: true, NOT: { id } } });
      if (activeCount === 0) throw ApiError.badRequest('At least one college domain must remain active.', 'LAST_DOMAIN');
    }
    const result = await tx.collegeDomain.update({ where: { id }, data: { isActive } });
    await logAdminAction(tx, { adminId: admin.id, actionType: 'DOMAIN_UPDATED', targetType: 'DOMAIN', targetId: id, metadata: { domain: d.domain, isActive } });
    return { result };
  });

