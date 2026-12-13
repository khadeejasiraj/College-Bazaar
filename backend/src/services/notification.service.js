// Module 8 — in-app notifications.
//
// • Every notification is written to PostgreSQL FIRST, then pushed over the
//   existing Socket.IO user room (`notification_new`), so a student who is
//   offline sees it after logging back in.
// • Preferences are enforced HERE, on the server. Types without a preference key
//   are essential (account/security, moderation, report outcomes and decisions
//   on a student's deals) and are always delivered.
// • Notification failures are logged and never undo the action that caused them.
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { emitToUser } from '../sockets/hub.js';

export const NOTIFICATION_TYPES = {
  REQUEST_RECEIVED: { category: 'TRANSACTION' },
  EXCHANGE_OFFER_RECEIVED: { category: 'TRANSACTION' },
  REQUEST_ACCEPTED: { category: 'TRANSACTION' },
  REQUEST_REJECTED: { category: 'TRANSACTION' },
  REQUEST_CANCELLED: { category: 'TRANSACTION' },
  HANDOVER_CONFIRMED: { category: 'TRANSACTION', pref: 'transactionNotifications' },
  TRANSACTION_COMPLETED: { category: 'TRANSACTION', pref: 'transactionNotifications' },
  NEW_MESSAGE: { category: 'CHAT', pref: 'chatNotifications' },
  PRODUCT_REMOVED: { category: 'PRODUCT' },
  PRODUCT_RESTORED: { category: 'PRODUCT' },
  NEW_LISTING_MATCH: { category: 'RECOMMENDATION', pref: 'recommendationNotifications' },
  REVIEW_RECEIVED: { category: 'REVIEW', pref: 'reviewNotifications' },
  REPORT_UPDATE: { category: 'REPORT' },
  ACCOUNT_SUSPENDED: { category: 'ACCOUNT' },
  ACCOUNT_REACTIVATED: { category: 'ACCOUNT' },
};

export const PREFERENCE_KEYS = ['transactionNotifications', 'chatNotifications', 'recommendationNotifications', 'reviewNotifications'];
const DEFAULT_PREFS = Object.fromEntries(PREFERENCE_KEYS.map((k) => [k, true]));

export const serializeNotification = (n) => ({
  id: n.id,
  type: n.type,
  category: n.category,
  title: n.title,
  message: n.message,
  relatedEntityType: n.relatedEntityType,
  relatedEntityId: n.relatedEntityId,
  isRead: n.isRead,
  readAt: n.readAt,
  createdAt: n.createdAt,
});

// ─── Preferences ───────────────────────────────────────────────────────────
export const getPreferences = async (userId) => {
  const p = await prisma.notificationPreference.findUnique({ where: { userId } });
  return { ...DEFAULT_PREFS, ...(p ? Object.fromEntries(PREFERENCE_KEYS.map((k) => [k, p[k]])) : {}) };
};

export const updatePreferences = async (userId, patch) => {
  const data = Object.fromEntries(Object.entries(patch).filter(([k]) => PREFERENCE_KEYS.includes(k)));
  await prisma.notificationPreference.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  return getPreferences(userId);
};

const wants = async (userId, type) => {
  const pref = NOTIFICATION_TYPES[type]?.pref;
  if (!pref) return true; // essential
  const p = await prisma.notificationPreference.findUnique({ where: { userId }, select: { [pref]: true } });
  return p ? p[pref] : true;
};

export const unreadCount = (userId) => prisma.notification.count({ where: { userId, isRead: false } });

const push = async (userId, n) => {
  emitToUser(userId, 'notification_new', { notification: serializeNotification(n), unreadCount: await unreadCount(userId) });
};
const pushCount = async (userId) => emitToUser(userId, 'notifications_updated', { unreadCount: await unreadCount(userId) });

// ─── Creating ──────────────────────────────────────────────────────────────
/**
 * Persist + push one notification. Returns the row, or null when the
 * recipient's preferences turned this optional type off.
 */
export const notify = async ({ userId, type, title, message, entityType = null, entityId = null }) => {
  const meta = NOTIFICATION_TYPES[type];
  if (!meta) throw new Error(`Unknown notification type ${type}`);
  if (!userId || !(await wants(userId, type))) return null;
  const n = await prisma.notification.create({
    data: {
      userId,
      type,
      category: meta.category,
      title: title.slice(0, 120),
      message: message.slice(0, 500),
      relatedEntityType: entityType,
      relatedEntityId: entityId ? String(entityId) : null,
    },
  });
  await push(userId, n);
  return n;
};

/** Fire-and-forget wrapper for listeners: never throws. */
export const safeNotify = (spec) =>
  notify(spec).catch((err) => {
    console.error(`[notifications] ${spec.type} for ${spec.userId} failed:`, err.message);
    return null;
  });

/**
 * Chat: ONE unread notification per conversation (later messages update it
 * instead of flooding the list). Muted conversations never notify.
 */
export const notifyNewMessage = async ({ recipientId, conversationId, senderName, preview, productTitle }) => {
  const part = await prisma.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId: recipientId } },
    select: { isMuted: true },
  });
  if (!part || part.isMuted || !(await wants(recipientId, 'NEW_MESSAGE'))) return null;
  const title = `New message from ${senderName}`.slice(0, 120);
  const text = `${productTitle ? `About “${productTitle}”: ` : ''}${preview}`.slice(0, 500);
  const existing = await prisma.notification.findFirst({
    where: { userId: recipientId, type: 'NEW_MESSAGE', relatedEntityId: conversationId, isRead: false },
  });
  const n = existing
    ? await prisma.notification.update({ where: { id: existing.id }, data: { title, message: text, createdAt: new Date() } })
    : await prisma.notification.create({
        data: {
          userId: recipientId,
          type: 'NEW_MESSAGE',
          category: 'CHAT',
          title,
          message: text,
          relatedEntityType: 'CONVERSATION',
          relatedEntityId: conversationId,
        },
      });
  await push(recipientId, n);
  return n;
};

/** Reading a conversation also clears its chat notification. */
export const markConversationNotificationsRead = async (userId, conversationId) => {
  const { count } = await prisma.notification.updateMany({
    where: { userId, type: 'NEW_MESSAGE', relatedEntityId: conversationId, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });
  if (count) await pushCount(userId);
  return count;
};

// ─── Reading / managing (always scoped to the authenticated user) ─────────
export const listNotifications = async (userId, { status = 'ALL', category, skip, limit }) => {
  const where = {
    userId,
    ...(status === 'UNREAD' ? { isRead: false } : status === 'READ' ? { isRead: true } : {}),
    ...(category ? { category } : {}),
  };
  const [items, total, unread] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip, take: limit }),
    prisma.notification.count({ where }),
    unreadCount(userId),
  ]);
  return { items, total, unread };
};

const ownOr404 = async (userId, id) => {
  // Another student's notification id gives the same 404 as a missing one (nothing is revealed).
  const n = await prisma.notification.findFirst({ where: { id, userId } });
  if (!n) throw ApiError.notFound('Notification not found.', 'NOTIFICATION_NOT_FOUND');
  return n;
};

export const markRead = async (userId, id) => {
  const n = await ownOr404(userId, id);
  const updated = n.isRead ? n : await prisma.notification.update({ where: { id }, data: { isRead: true, readAt: new Date() } });
  await pushCount(userId);
  return updated;
};

export const markAllRead = async (userId) => {
  const { count } = await prisma.notification.updateMany({ where: { userId, isRead: false }, data: { isRead: true, readAt: new Date() } });
  await pushCount(userId);
  return count;
};

export const deleteNotification = async (userId, id) => {
  await ownOr404(userId, id);
  await prisma.notification.delete({ where: { id } });
  await pushCount(userId);
};
