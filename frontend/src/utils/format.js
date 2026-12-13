export const CONDITION_LABELS = { NEW: 'New', LIKE_NEW: 'Like New', GOOD: 'Good', USED: 'Used' };
export const LISTING_TYPE_LABELS = { FOR_SALE: 'For Sale', FOR_EXCHANGE: 'Exchange', FREE_DONATION: 'Free Donation' };
export const STATUS_LABELS = { ACTIVE: 'Active', SOLD: 'Sold', ARCHIVED: 'Archived', DONATED: 'Donated', EXCHANGED: 'Exchanged' };
/** Product statuses that mean the item left the marketplace through a deal. */
export const CLOSED_STATUSES = ['SOLD', 'DONATED', 'EXCHANGED'];

// Module 4
export const REQUEST_TYPE_LABELS = { PURCHASE: 'Purchase', EXCHANGE: 'Exchange', DONATION: 'Donation' };
export const REQUEST_STATUS_LABELS = { PENDING: 'Pending', ACCEPTED: 'Accepted', REJECTED: 'Rejected', CANCELLED: 'Cancelled', COMPLETED: 'Completed' };
export const TRANSACTION_ROLE_LABELS = { BUYER: 'Buyer', SELLER: 'Seller', REQUESTER: 'Requested exchange', OWNER: 'Listed for exchange', RECIPIENT: 'Recipient', DONOR: 'Donor' };
export const shortId = (id = '') => id.slice(0, 8).toUpperCase();
export const ACADEMIC_YEAR_LABELS = { FIRST_YEAR: 'First Year', SECOND_YEAR: 'Second Year', THIRD_YEAR: 'Third Year', FOURTH_YEAR: 'Fourth Year' };
export const VERIFICATION_LABELS = { PENDING: 'Pending', APPROVED: 'Verified', REJECTED: 'Rejected' };

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 });
export const formatINR = (n) => (n === null || n === undefined ? '—' : inr.format(Number(n)));

/** Main price label for a product card. */
export const priceLabel = (p) => {
  if (p.listingType === 'FREE_DONATION') return 'FREE';
  if (p.listingType === 'FOR_EXCHANGE') return 'For Exchange';
  return formatINR(p.sellingPrice);
};

export const formatDate = (d, opts = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  d ? new Date(d).toLocaleDateString('en-IN', opts) : '—';

export const timeAgo = (d) => {
  const s = Math.floor((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'just now';
  const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [u, sec] of units) {
    const v = Math.floor(s / sec);
    if (v >= 1) return `${v} ${u}${v > 1 ? 's' : ''} ago`;
  }
  return 'just now';
};

export const productAgeLabel = (m) => {
  if (m === null || m === undefined) return '—';
  if (m === 0) return 'Less than a month';
  if (m < 12) return `${m} month${m > 1 ? 's' : ''}`;
  const y = Math.floor(m / 12);
  const r = m % 12;
  return `${y} year${y > 1 ? 's' : ''}${r ? ` ${r} month${r > 1 ? 's' : ''}` : ''}`;
};

export const initials = (name = '') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

export const formatDateTime = (d) =>
  d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';

// ─── Module 5: chat time helpers ──────────────────────────────────────────
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
export const isSameDay = (a, b) => sameDay(new Date(a), new Date(b));
export const formatTime = (d) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
/** "Today", "Yesterday" or "12 Dec 2026" — used for message date separators. */
export const formatDayLabel = (d) => {
  const date = new Date(d);
  const now = new Date();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (sameDay(date, now)) return 'Today';
  if (sameDay(date, y)) return 'Yesterday';
  return date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
};
/** Conversation list timestamp: time today, "Yesterday", weekday this week, else date. */
export const formatChatListTime = (d) => {
  if (!d) return '';
  const date = new Date(d);
  const now = new Date();
  if (sameDay(date, now)) return formatTime(date);
  const days = (now - date) / 86400000;
  if (days < 2 && sameDay(date, new Date(now.getTime() - 86400000))) return 'Yesterday';
  if (days < 7) return date.toLocaleDateString('en-IN', { weekday: 'short' });
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};
