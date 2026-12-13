// Human labels for Module 7 / 8 enums used across the admin pages.

export const REPORT_CATEGORY_LABELS = {
  PROHIBITED_ITEM: 'Prohibited item',
  INAPPROPRIATE_CONTENT: 'Inappropriate content',
  FRAUD_OR_SCAM: 'Fraud or scam',
  SUSPICIOUS_ACTIVITY: 'Suspicious activity',
  HARASSMENT: 'Harassment',
  FAKE_PROFILE: 'Fake profile',
  SPAM: 'Spam',
  OTHER: 'Other',
};

export const REPORT_STATUS_LABELS = { PENDING: 'Pending', UNDER_REVIEW: 'Under review', RESOLVED: 'Resolved', REJECTED: 'Rejected' };
export const REPORT_TARGET_LABELS = { PRODUCT: 'Listing', USER: 'Student', REVIEW: 'Review' };
export const REPORT_ACTION_LABELS = {
  NONE: 'No moderation action',
  PRODUCT_REMOVED: 'Listing removed',
  USER_SUSPENDED: 'Student suspended',
  REVIEW_REMOVED: 'Review removed',
};

export const ACCOUNT_STATUS_LABELS = { ACTIVE: 'Active', SUSPENDED: 'Suspended', DEACTIVATED: 'Deactivated' };

export const AUDIT_ACTION_LABELS = {
  STUDENT_APPROVED: 'Student approved',
  STUDENT_REJECTED: 'Student rejected',
  USER_SUSPENDED: 'Account suspended',
  USER_REACTIVATED: 'Account reactivated',
  USER_DEACTIVATED: 'Account deactivated',
  PRODUCT_REMOVED: 'Listing removed',
  PRODUCT_RESTORED: 'Listing restored',
  REPORT_UPDATED: 'Report updated',
  REPORT_RESOLVED: 'Report resolved',
  REPORT_REJECTED: 'Report rejected',
  REVIEW_REMOVED: 'Review removed',
  REVIEW_RESTORED: 'Review restored',
  DOMAIN_ADDED: 'Domain added',
  DOMAIN_UPDATED: 'Domain updated',
};
export const AUDIT_TARGET_LABELS = { USER: 'Student', PRODUCT: 'Listing', REPORT: 'Report', REVIEW: 'Review', DOMAIN: 'Domain' };

/** Admin route for an audit target, or null when there is no page for it. */
export const auditTargetLink = (targetType, targetId) =>
  ({ USER: `/admin/students/${targetId}`, PRODUCT: `/admin/products/${targetId}`, REPORT: `/admin/reports/${targetId}` })[targetType] || null;

const META_LABELS = {
  previousStatus: 'Previous status',
  newStatus: 'New status',
  cancelledRequests: 'Requests cancelled',
  archivedListings: 'Listings archived',
  notesChanged: 'Notes changed',
  action: 'Action',
  title: 'Listing',
  rating: 'Rating',
  domain: 'Domain',
  isActive: 'Enabled',
  reportId: 'From report',
  suspensionReason: 'Suspension reason',
  suspendedAt: 'Suspended at',
};
const HIDDEN_META = ['sellerId', 'reviewerId', 'revieweeId', 'transactionId'];

/** Compact, readable [label, value] pairs for an audit row's metadata JSON. */
export const metadataEntries = (metadata) => {
  if (!metadata || typeof metadata !== 'object') return [];
  return Object.entries(metadata)
    .filter(([k, v]) => !HIDDEN_META.includes(k) && v !== null && v !== undefined && v !== '' && !(k === 'action' && v === 'NONE') && !(k === 'notesChanged' && v === false))
    .map(([k, v]) => {
      let value = v;
      if (typeof v === 'boolean') value = v ? 'Yes' : 'No';
      else if (k === 'action') value = REPORT_ACTION_LABELS[v] || v;
      else if (k === 'reportId') value = String(v).slice(0, 8).toUpperCase();
      else if (k === 'suspendedAt') value = new Date(v).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
      else if (typeof v === 'string') value = v.replaceAll('_', ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
      else if (typeof v === 'object') value = JSON.stringify(v);
      if (k === 'title' && typeof v === 'string') value = v;
      return [META_LABELS[k] || k.replace(/([A-Z])/g, ' $1').replace(/^\w/, (c) => c.toUpperCase()), String(value), k];
    });
};
