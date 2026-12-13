import { sendSuccess, paginationMeta, parsePagination } from '../utils/response.js';
import { serializeProduct, serializeUser } from '../utils/serializers.js';
import { ApiError } from '../utils/ApiError.js';
import { prisma } from '../config/prisma.js';
import * as admin from '../services/admin.service.js';
import * as reports from '../services/report.service.js';
import * as reviews from '../services/review.service.js';
import { listAuditLogs, serializeAuditLog } from '../services/audit.service.js';
import { adminAnalytics } from '../services/analytics.service.js';

const serializeStudentForAdmin = (u) => ({
  ...serializeUser(u),
  rejectionReason: u.rejectionReason,
  listingCount: u._count?.products ?? undefined,
  reportCount: u._count?.reportsAgainst ?? undefined,
  reportsMadeCount: u._count?.reportsMade ?? undefined,
  verifiedBy: u.verifiedBy?.fullName,
  lastLoginAt: u.lastLoginAt,
  // Module 7: admins always see suspension details (serializeUser hides them for ACTIVE accounts).
  accountStatus: u.accountStatus,
  suspensionReason: u.suspensionReason,
  suspendedAt: u.suspendedAt,
  suspendedBy: u.suspendedBy?.fullName ?? null,
  deactivatedAt: u.deactivatedAt,
});

const txRow = (t) => ({
  id: t.id,
  requestType: t.requestType,
  status: t.status,
  productTitle: t.productTitle,
  productId: t.productId,
  requester: t.requester,
  seller: t.seller,
  createdAt: t.createdAt,
  completedAt: t.completedAt,
});
const adminProduct = (p) => ({ ...serializeProduct(p), openReports: p._count?.reports ?? undefined, moderatedBy: p.moderatedBy?.fullName });
const auditRows = (rows) => rows.map(serializeAuditLog);

export const dashboard = async (_req, res) => {
  const stats = await admin.getDashboardStats();
  return sendSuccess(res, { data: { ...stats, recentPending: stats.recentPending.map(serializeStudentForAdmin) } });
};

// ─── Students ───
export const listStudents = async (req, res) => {
  const q = req.validatedQuery || {};
  const pg = parsePagination(q, { defaultLimit: 20 });
  const { items, total } = await admin.listStudents({ ...q, ...pg });
  return sendSuccess(res, { data: { students: items.map(serializeStudentForAdmin) }, meta: paginationMeta(pg, total) });
};

export const listPending = async (req, res) => {
  const pg = parsePagination(req.query, { defaultLimit: 20 });
  const { items, total } = await admin.listStudents({ status: 'PENDING', ...pg });
  return sendSuccess(res, { data: { students: items.map(serializeStudentForAdmin) }, meta: paginationMeta(pg, total) });
};

export const getStudent = async (req, res) => {
  const d = await admin.getStudentDetail(req.params.id);
  return sendSuccess(res, {
    data: {
      student: serializeStudentForAdmin(d.student),
      listings: d.listings.map(serializeProduct),
      transactions: d.transactions.map(txRow),
      transactionCounts: d.txCounts,
      rating: d.rating,
      reports: d.reports.map((r) => ({ id: r.id, targetType: r.targetType, category: r.category, status: r.status, description: r.description, reporter: r.reporter, createdAt: r.createdAt })),
      audit: auditRows(d.audit),
    },
  });
};

export const approve = async (req, res) => {
  const s = await admin.setVerification(req.user, req.params.id, 'APPROVED');
  return sendSuccess(res, { message: `${s.fullName} has been approved.`, data: { student: serializeStudentForAdmin(s) } });
};

export const reject = async (req, res) => {
  const s = await admin.setVerification(req.user, req.params.id, 'REJECTED', req.body.reason);
  return sendSuccess(res, { message: `${s.fullName} has been rejected.`, data: { student: serializeStudentForAdmin(s) } });
};

export const suspend = async (req, res) => {
  const s = await admin.suspendStudent(req.user, req.params.id, req.body.reason);
  return sendSuccess(res, { message: `${s.fullName}'s account has been suspended.`, data: { student: serializeStudentForAdmin(s) } });
};

export const reactivate = async (req, res) => {
  const s = await admin.reactivateStudent(req.user, req.params.id, req.body.reason);
  return sendSuccess(res, { message: `${s.fullName}'s account is active again.`, data: { student: serializeStudentForAdmin(s) } });
};

export const deactivate = async (req, res) => {
  const s = await admin.deactivateStudent(req.user, req.params.id, req.body.reason);
  return sendSuccess(res, { message: `${s.fullName}'s account has been permanently deactivated.`, data: { student: serializeStudentForAdmin(s) } });
};

// ─── Products ───
export const listProducts = async (req, res) => {
  const q = req.validatedQuery || {};
  const pg = parsePagination(q, { defaultLimit: 20 });
  const { items, total } = await admin.listAllProducts({ ...q, ...pg });
  return sendSuccess(res, { data: { products: items.map(adminProduct) }, meta: paginationMeta(pg, total) });
};

export const getProduct = async (req, res) => {
  const d = await admin.getProductDetail(req.params.id);
  return sendSuccess(res, {
    data: {
      product: adminProduct(d.product),
      seller: d.seller ? serializeStudentForAdmin(d.seller) : null,
      sellerRating: d.sellerRating,
      sellerListings: d.sellerListings.map(serializeProduct),
      reports: d.reports.map((r) => ({ id: r.id, category: r.category, status: r.status, description: r.description, reporter: r.reporter, createdAt: r.createdAt })),
      requests: d.requests.map((t) => ({ id: t.id, requestType: t.requestType, status: t.status, requester: t.requester, createdAt: t.createdAt })),
      audit: auditRows(d.audit),
    },
  });
};

export const moderateProduct = async (req, res) => {
  const p = await admin.moderateProduct(req.user, req.params.id, req.body.action, req.body.reason || null);
  return sendSuccess(res, {
    message: req.body.action === 'REMOVE' ? 'Listing removed from the marketplace. The seller has been notified.' : 'Listing restored.',
    data: { product: serializeProduct(p) },
  });
};

// ─── Reports ───
export const listReports = async (req, res) => {
  const q = req.validatedQuery || {};
  const pg = parsePagination(q, { defaultLimit: 20 });
  const { items, total, counts } = await reports.adminListReports({ ...q, ...pg });
  return sendSuccess(res, { data: { reports: items.map((r) => reports.serializeReport(r, { admin: true })), counts }, meta: paginationMeta(pg, total) });
};

export const getReport = async (req, res) => {
  const d = await reports.adminGetReport(req.params.id);
  return sendSuccess(res, {
    data: {
      report: reports.serializeReport(d.report, { admin: true }),
      otherReports: d.otherReports.map((r) => ({ id: r.id, category: r.category, status: r.status, reporter: r.reporter, createdAt: r.createdAt })),
      reviewTransaction: d.reviewTransaction,
      audit: auditRows(d.audit),
    },
  });
};

export const updateReport = async (req, res) => {
  const r = await reports.adminUpdateReport(req.user, req.params.id, req.body);
  return sendSuccess(res, { message: 'Report updated.', data: { report: reports.serializeReport(r, { admin: true }) } });
};

// ─── Reviews ───
export const listReviews = async (req, res) => {
  const q = req.validatedQuery || {};
  const pg = parsePagination(q, { defaultLimit: 20 });
  const { items, total } = await reviews.adminListReviews({ ...q, ...pg });
  return sendSuccess(res, {
    data: { reviews: items.map((r) => ({ ...reviews.serializeReview(r, { admin: true }), openReports: r._count?.reports ?? 0 })) },
    meta: paginationMeta(pg, total),
  });
};

export const removeReview = async (req, res) => {
  const r = await reviews.setReviewStatus(req.user, req.params.id, 'REMOVED', req.body.reason);
  return sendSuccess(res, { message: 'Review removed. It no longer counts towards the rating.', data: { review: reviews.serializeReview(r, { admin: true }) } });
};

export const restoreReview = async (req, res) => {
  const r = await reviews.setReviewStatus(req.user, req.params.id, 'VISIBLE', req.body.reason);
  return sendSuccess(res, { message: 'Review restored.', data: { review: reviews.serializeReview(r, { admin: true }) } });
};

// ─── Audit logs & analytics ───
export const auditLogs = async (req, res) => {
  const q = req.validatedQuery || {};
  const pg = parsePagination(q, { defaultLimit: 25 });
  const { items, total } = await listAuditLogs({ ...q, ...pg });
  return sendSuccess(res, { data: { logs: auditRows(items) }, meta: paginationMeta(pg, total) });
};

export const analytics = async (req, res) => sendSuccess(res, { data: await adminAnalytics(req.validatedQuery?.range) });

// ─── College email domains ───
export const listDomains = async (_req, res) =>
  sendSuccess(res, { data: { domains: await prisma.collegeDomain.findMany({ orderBy: { domain: 'asc' } }) } });

export const addDomain = async (req, res) => {
  const domain = await admin.addDomain(req.user, req.body.domain);
  return sendSuccess(res, { status: 201, message: 'Domain added.', data: { domain } });
};

export const toggleDomain = async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) throw ApiError.badRequest('Invalid id.');
  const domain = await admin.toggleDomain(req.user, id, req.body.isActive);
  return sendSuccess(res, { message: domain.isActive ? 'Domain enabled.' : 'Domain disabled.', data: { domain } });
};
