// Module 7 (student reports) + Module 8 (reviews, notifications, personal dashboard).
// The acting student is always req.user (from the verified token + database).
import { sendSuccess, paginationMeta, parsePagination } from '../utils/response.js';
import * as reports from '../services/report.service.js';
import * as reviews from '../services/review.service.js';
import * as notifications from '../services/notification.service.js';
import { studentDashboard } from '../services/analytics.service.js';
import { getPublicProfile } from '../services/student.service.js';

// ─── Reports ───
export const createReport = async (req, res) => {
  const r = await reports.createReport(req.user, req.body);
  return sendSuccess(res, {
    status: 201,
    message: 'Thank you. Your report was sent to the College Bazaar administrators.',
    data: { report: reports.serializeReport(r) },
  });
};

export const myReports = async (req, res) => {
  const pg = parsePagination(req.validatedQuery || {}, { defaultLimit: 20 });
  const { items, total } = await reports.myReports(req.user.id, pg);
  return sendSuccess(res, { data: { reports: items.map((r) => reports.serializeReport(r)) }, meta: paginationMeta(pg, total) });
};

export const reportReview = async (req, res) => {
  const r = await reports.createReport(req.user, { targetType: 'REVIEW', reviewId: req.params.id, ...req.body });
  return sendSuccess(res, { status: 201, message: 'Thank you. An administrator will look at this review.', data: { report: reports.serializeReport(r) } });
};

// ─── Reviews ───
export const createReview = async (req, res) => {
  const r = await reviews.createReview(req.user, req.body);
  return sendSuccess(res, { status: 201, message: 'Thank you for your review.', data: { review: reviews.serializeReview(r) } });
};

export const userReviews = async (req, res) => {
  const pg = parsePagination(req.validatedQuery || {}, { defaultLimit: 10 });
  const { items, total, summary } = await reviews.listUserReviews(req.params.userId, pg);
  return sendSuccess(res, { data: { summary, reviews: items.map((r) => reviews.serializeReview(r)) }, meta: paginationMeta(pg, total) });
};

export const transactionReviews = async (req, res) => {
  const d = await reviews.transactionReviews(req.user, req.params.transactionId);
  const s = (r) => (r ? reviews.serializeReview(r) : null);
  return sendSuccess(res, {
    data: { transactionId: d.transactionId, status: d.status, canReview: d.canReview, myReview: s(d.myReview), reviewOfMe: s(d.reviewOfMe) },
  });
};

export const myReviews = async (req, res) => {
  const q = req.validatedQuery || {};
  if (q.tab === 'pending') {
    return sendSuccess(res, { data: { pending: await reviews.pendingReviews(req.user.id, { limit: 50 }) } });
  }
  const pg = parsePagination(q, { defaultLimit: 10 });
  const { items, total } = await reviews.writtenReviews(req.user.id, pg);
  return sendSuccess(res, { data: { reviews: items.map((r) => reviews.serializeReview(r)) }, meta: paginationMeta(pg, total) });
};

// ─── Notifications ───
export const listNotifications = async (req, res) => {
  const q = req.validatedQuery || {};
  const pg = parsePagination(q, { defaultLimit: 20 });
  const { items, total, unread } = await notifications.listNotifications(req.user.id, { ...q, ...pg });
  return sendSuccess(res, { data: { notifications: items.map(notifications.serializeNotification), unreadCount: unread }, meta: paginationMeta(pg, total) });
};

export const unreadCount = async (req, res) => sendSuccess(res, { data: { unreadCount: await notifications.unreadCount(req.user.id) } });

export const markRead = async (req, res) => {
  const n = await notifications.markRead(req.user.id, req.params.id);
  return sendSuccess(res, { data: { notification: notifications.serializeNotification(n) } });
};

export const markAllRead = async (req, res) => {
  const count = await notifications.markAllRead(req.user.id);
  return sendSuccess(res, { message: count ? 'All notifications marked as read.' : 'You are all caught up.', data: { updated: count } });
};

export const deleteNotification = async (req, res) => {
  await notifications.deleteNotification(req.user.id, req.params.id);
  return sendSuccess(res, { message: 'Notification dismissed.' });
};

export const getPreferences = async (req, res) =>
  sendSuccess(res, { data: { preferences: await notifications.getPreferences(req.user.id), alwaysOn: ALWAYS_ON } });

export const updatePreferences = async (req, res) =>
  sendSuccess(res, { message: 'Notification preferences saved.', data: { preferences: await notifications.updatePreferences(req.user.id, req.body), alwaysOn: ALWAYS_ON } });

/** Shown in Settings so students know what cannot be turned off, and why. */
const ALWAYS_ON = [
  'Account and security notices (suspension, reactivation)',
  'Moderation of your listings and the outcome of your reports',
  'Decisions on your deals: new requests and offers, accepted, declined or cancelled requests',
];

// ─── Personal dashboard + public profile ───
export const myDashboard = async (req, res) => sendSuccess(res, { data: await studentDashboard(req.user) });
export const publicProfile = async (req, res) => sendSuccess(res, { data: { profile: await getPublicProfile(req.user, req.params.id) } });
