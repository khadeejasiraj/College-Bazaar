// Stage 4 — Module 7 (reports) and Module 8 (reviews, notifications, dashboard, public profiles).
import { api } from './api';

const d = (r) => r.data;

export const notificationService = {
  list: (params) => api.get('/notifications', { params }).then(d),
  unreadCount: () => api.get('/notifications/unread-count').then(d),
  markRead: (id) => api.patch(`/notifications/${id}/read`).then(d),
  markAllRead: () => api.patch('/notifications/read-all').then(d),
  dismiss: (id) => api.delete(`/notifications/${id}`).then(d),
  preferences: () => api.get('/notifications/preferences').then(d),
  updatePreferences: (body) => api.patch('/notifications/preferences', body).then(d),
};

export const reviewService = {
  create: (body) => api.post('/reviews', body).then(d),
  forUser: (userId, params) => api.get(`/reviews/user/${userId}`, { params }).then(d),
  forTransaction: (transactionId) => api.get(`/reviews/transaction/${transactionId}`).then(d),
  mine: (params) => api.get('/reviews/mine', { params }).then(d),
  report: (id, body) => api.post(`/reviews/${id}/report`, body).then(d),
};

export const reportService = {
  create: (body) => api.post('/reports', body).then(d),
  mine: (params) => api.get('/reports/my-reports', { params }).then(d),
};

export const userService = {
  dashboard: () => api.get('/students/me/dashboard').then(d),
  publicProfile: (id) => api.get(`/students/${id}/public-profile`).then(d),
};

/** Where a notification leads (relative to the student app). */
export const notificationLink = (n) => {
  switch (n.relatedEntityType) {
    case 'REQUEST': return `/requests/${n.relatedEntityId}`;
    case 'CONVERSATION': return `/messages/${n.relatedEntityId}`;
    case 'PRODUCT': return `/products/${n.relatedEntityId}`;
    case 'REVIEW': return '/reviews?tab=received';
    case 'REPORT': return '/reports';
    default: return null;
  }
};

export const REPORT_CATEGORY_LABELS = {
  PROHIBITED_ITEM: 'Prohibited or illegal item',
  INAPPROPRIATE_CONTENT: 'Inappropriate content',
  FRAUD_OR_SCAM: 'Fraud or scam',
  SUSPICIOUS_ACTIVITY: 'Suspicious activity',
  HARASSMENT: 'Harassment or abuse',
  FAKE_PROFILE: 'Fake profile',
  SPAM: 'Spam',
  OTHER: 'Something else',
};
export const REPORT_STATUS_LABELS = { PENDING: 'Submitted', UNDER_REVIEW: 'Under review', RESOLVED: 'Resolved', REJECTED: 'Closed — no action' };
