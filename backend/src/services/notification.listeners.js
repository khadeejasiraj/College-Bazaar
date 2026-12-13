// Module 8 — turns domain events into persistent notifications.
// Sources: Module 4 request events (request.service.js), chat messages
// (chat.service.js → message.created), reviews (review.created) and new
// listings (product.created). Admin actions notify directly from admin.service.js.
import { prisma } from '../config/prisma.js';
import { events } from './events.service.js';
import { notifyNewMessage, safeNotify } from './notification.service.js';

const NOUN = { PURCHASE: 'purchase request', EXCHANGE: 'exchange offer', DONATION: 'donation request' };
const Cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const first = (name) => String(name || '').split(' ')[0];

const loadRequest = (id) =>
  prisma.transactionRequest.findUnique({
    where: { id },
    include: { requester: { select: { id: true, fullName: true } }, seller: { select: { id: true, fullName: true } } },
  });

const req = (r) => ({ entityType: 'REQUEST', entityId: r.id });

const HANDLERS = {
  'request.created': (r) => [
    {
      userId: r.sellerId,
      type: r.requestType === 'EXCHANGE' ? 'EXCHANGE_OFFER_RECEIVED' : 'REQUEST_RECEIVED',
      title: `New ${NOUN[r.requestType]}`,
      message:
        r.requestType === 'PURCHASE'
          ? `${r.requester.fullName} wants to buy “${r.productTitle}”.`
          : r.requestType === 'EXCHANGE'
            ? `${r.requester.fullName} offered an exchange for “${r.productTitle}”.`
            : `${r.requester.fullName} asked for your donation “${r.productTitle}”.`,
      ...req(r),
    },
  ],
  'request.accepted': (r) => [
    {
      userId: r.requesterId,
      type: 'REQUEST_ACCEPTED',
      title: `${Cap(NOUN[r.requestType])} accepted`,
      message: `${r.seller.fullName} accepted your ${NOUN[r.requestType]} for “${r.productTitle}”. Chat to arrange the handover.`,
      ...req(r),
    },
  ],
  'request.rejected': (r) => [
    {
      userId: r.requesterId,
      type: 'REQUEST_REJECTED',
      title: `${Cap(NOUN[r.requestType])} declined`,
      message: `${r.seller.fullName} declined your ${NOUN[r.requestType]} for “${r.productTitle}”.${r.responseMessage ? ` Note: ${r.responseMessage}` : ''}`,
      ...req(r),
    },
  ],
  'request.cancelled': (r) => {
    const reason = r.cancelReason ? ` Reason: ${r.cancelReason}` : '';
    const recipients = r.cancelledById
      ? [r.cancelledById === r.requesterId ? r.sellerId : r.requesterId] // the other person
      : [r.requesterId, r.sellerId]; // automatic/system cancellation: tell both
    const who = r.cancelledById ? (r.cancelledById === r.requesterId ? r.requester.fullName : r.seller.fullName) : null;
    return recipients.map((userId) => ({
      userId,
      type: 'REQUEST_CANCELLED',
      title: `${Cap(NOUN[r.requestType])} cancelled`,
      message: `${who ? `${who} cancelled` : 'Cancelled automatically:'} the ${NOUN[r.requestType]} for “${r.productTitle}”.${reason}`,
      ...req(r),
    }));
  },
  'request.confirmed': (r, p) => {
    if (r.status === 'COMPLETED') return []; // the "completed" notification covers it
    const actorIsSeller = p.actorId === r.sellerId;
    return [
      {
        userId: actorIsSeller ? r.requesterId : r.sellerId,
        type: 'HANDOVER_CONFIRMED',
        title: 'Handover confirmed by the other person',
        message: `${actorIsSeller ? r.seller.fullName : r.requester.fullName} confirmed the handover of “${r.productTitle}”. Confirm it too to complete the deal.`,
        ...req(r),
      },
    ];
  },
  'request.completed': (r) =>
    [
      [r.requesterId, r.seller.fullName],
      [r.sellerId, r.requester.fullName],
    ].map(([userId, otherName]) => ({
      userId,
      type: 'TRANSACTION_COMPLETED',
      title: 'Transaction completed',
      message: `The ${NOUN[r.requestType].replace(/ (request|offer)$/, '')} of “${r.productTitle}” is complete. You can now review ${first(otherName)}.`,
      ...req(r),
    })),
};

/** Students interested in a category: ≥ 2 recent interactions with listings in it (Module 6 signals). */
const INTEREST_WINDOW_DAYS = 30;
const LISTING_ALERT_COOLDOWN_HOURS = 12;
const MAX_LISTING_ALERTS = 50;

export const notifyInterestedStudents = async (productId) => {
  const p = await prisma.product.findUnique({ where: { id: productId }, include: { category: true, seller: true } });
  if (!p || p.status !== 'ACTIVE' || p.seller.accountStatus !== 'ACTIVE' || p.seller.verificationStatus !== 'APPROVED') return 0;
  const rows = await prisma.$queryRaw`
    SELECT pi."userId" AS id
    FROM "ProductInteraction" pi
    JOIN "Product" pr ON pr.id = pi."productId"
    JOIN "User" u ON u.id = pi."userId"
    LEFT JOIN "NotificationPreference" np ON np."userId" = pi."userId"
    WHERE pr."categoryId" = ${p.categoryId}
      AND pi."lastAt" > now() - make_interval(days => ${INTEREST_WINDOW_DAYS}::int)
      AND pi."userId" <> ${p.sellerId}::uuid
      AND u."role" = 'STUDENT' AND u."verificationStatus" = 'APPROVED' AND u."accountStatus" = 'ACTIVE'
      AND COALESCE(np."recommendationNotifications", true)
      AND NOT EXISTS (
        SELECT 1 FROM "Notification" n
        WHERE n."userId" = pi."userId" AND n."type" = 'NEW_LISTING_MATCH'
          AND n."createdAt" > now() - make_interval(hours => ${LISTING_ALERT_COOLDOWN_HOURS}::int)
      )
    GROUP BY pi."userId"
    HAVING SUM(pi."count") >= 2
    ORDER BY MAX(pi."lastAt") DESC
    LIMIT ${MAX_LISTING_ALERTS}`;
  for (const { id } of rows) {
    await safeNotify({
      userId: id,
      type: 'NEW_LISTING_MATCH',
      title: `New in ${p.category.name}`,
      message: `“${p.title}” was just listed. You recently looked at ${p.category.name.toLowerCase()} listings.`,
      entityType: 'PRODUCT',
      entityId: p.id,
    });
  }
  return rows.length;
};

let registered = false;
export const registerNotificationListeners = () => {
  if (registered) return;
  registered = true;
  for (const [name, build] of Object.entries(HANDLERS)) {
    events.on(name, async (payload) => {
      try {
        const r = await loadRequest(payload.requestId);
        if (!r) return;
        for (const spec of build(r, payload)) await safeNotify(spec);
      } catch (err) {
        console.error(`[notifications] ${name} failed:`, err.message);
      }
    });
  }
  events.on('message.created', (p) =>
    notifyNewMessage(p).catch((err) => console.error('[notifications] message failed:', err.message)),
  );
  events.on('review.created', (p) =>
    safeNotify({
      userId: p.revieweeId,
      type: 'REVIEW_RECEIVED',
      title: `New ${p.rating}-star review`,
      message: `${p.reviewerName} reviewed you for “${p.productTitle}”.`,
      entityType: 'REVIEW',
      entityId: p.reviewId,
    }),
  );
  events.on('product.created', (p) =>
    notifyInterestedStudents(p.productId).catch((err) => console.error('[notifications] listing match failed:', err.message)),
  );
};
