// Module 4 — Buying, Selling & Exchange (request-based; no online payments).
//
// Concurrency strategy
//  • Every state change runs inside a database transaction that first takes a
//    row lock (SELECT … FOR UPDATE) on the request, so checks and writes see a
//    stable state.
//  • Creating a request takes a share lock on the product, so it cannot slip in
//    while the product is being closed by a completing transaction.
//  • Closing a product is a conditional UPDATE … WHERE status = 'ACTIVE'; if two
//    deals race, only one update matches and the other transaction rolls back.
//  • Partial unique indexes in PostgreSQL back this up (one open request per
//    requester+product, one ACCEPTED and one COMPLETED request per product).
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { LISTING_TO_REQUEST_TYPE, OPEN_REQUEST_STATUSES, REQUEST_TO_CLOSED_STATUS } from '../config/constants.js';
import { emitEvent } from './events.service.js';

const productSummaryInclude = { category: true, images: { orderBy: { position: 'asc' } } };
const partyInclude = { department: true };

export const requestListInclude = {
  product: { include: productSummaryInclude },
  requester: { include: partyInclude },
  seller: { include: partyInclude },
  exchangeOffer: { include: { offeredProduct: { include: productSummaryInclude } } },
  confirmations: true,
};
export const requestDetailInclude = {
  ...requestListInclude,
  history: { orderBy: { createdAt: 'asc' }, include: { changedBy: { select: { id: true, fullName: true } } } },
};

const TYPE_LABEL = { PURCHASE: 'purchase', EXCHANGE: 'exchange', DONATION: 'donation' };
const LISTING_LABEL = { FOR_SALE: 'for sale', FOR_EXCHANGE: 'for exchange', FREE_DONATION: 'a free donation' };

const isUniqueViolation = (err) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

const lockRequest = (tx, id) => tx.$queryRaw`SELECT id FROM "TransactionRequest" WHERE id = ${id}::uuid FOR UPDATE`;
const lockProductShared = (tx, id) => tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${id}::uuid FOR SHARE`;

const notFound = () => ApiError.notFound('This request does not exist.', 'REQUEST_NOT_FOUND');
const badTransition = (r, action) =>
  ApiError.conflict(`A ${r.status.toLowerCase()} request cannot be ${action}.`, 'INVALID_STATUS_TRANSITION');

const eventPayload = (r, actorId) => ({
  requestId: r.id,
  actorId,
  requesterId: r.requesterId,
  sellerId: r.sellerId,
  productId: r.productId,
  type: r.requestType,
});

/** Conditional status update + history row. Throws if the row is no longer in an allowed state. */
const transition = async (tx, r, to, actorId, data = {}, note = null) => {
  const res = await tx.transactionRequest.updateMany({ where: { id: r.id, status: r.status }, data: { status: to, ...data } });
  if (res.count !== 1) throw ApiError.conflict('This request was just updated. Please refresh and try again.', 'REQUEST_STATE_CHANGED');
  await tx.transactionStatusHistory.create({ data: { requestId: r.id, previousStatus: r.status, newStatus: to, changedById: actorId, note } });
};

/**
 * Cancels every OPEN request that involves any of `productIds` (as the requested
 * product or as the product offered in an exchange). Used when a product leaves
 * the marketplace, keeping request status consistent with product status.
 * Returns the cancelled requests (for events).
 */
export const cancelOpenRequestsForProducts = async (tx, productIds, { exceptId = null, reason, actorId = null } = {}) => {
  if (!productIds.length) return [];
  return cancelOpenRequestsWhere(
    tx,
    {
      ...(exceptId ? { id: { not: exceptId } } : {}),
      OR: [{ productId: { in: productIds } }, { exchangeOffer: { offeredProductId: { in: productIds } } }],
    },
    { reason, actorId },
  );
};

/** Module 7: cancels every open request in which `userId` takes part (account suspended/deactivated). */
export const cancelOpenRequestsForUser = (tx, userId, { reason, actorId = null } = {}) =>
  cancelOpenRequestsWhere(tx, { OR: [{ requesterId: userId }, { sellerId: userId }] }, { reason, actorId });

const cancelOpenRequestsWhere = async (tx, filter, { reason, actorId = null }) => {
  const open = await tx.transactionRequest.findMany({ where: { status: { in: OPEN_REQUEST_STATUSES }, ...filter } });
  if (!open.length) return [];
  const now = new Date();
  await tx.transactionRequest.updateMany({
    where: { id: { in: open.map((r) => r.id) }, status: { in: OPEN_REQUEST_STATUSES } },
    data: { status: 'CANCELLED', cancelledAt: now, cancelReason: reason, cancelledById: actorId },
  });
  await tx.transactionStatusHistory.createMany({
    data: open.map((r) => ({ requestId: r.id, previousStatus: r.status, newStatus: 'CANCELLED', changedById: actorId, note: reason })),
  });
  return open;
};

const loadForParticipant = async (db, user, id, include = requestDetailInclude) => {
  const r = await db.transactionRequest.findUnique({ where: { id }, include });
  if (!r) throw notFound();
  if (r.requesterId !== user.id && r.sellerId !== user.id) {
    throw ApiError.forbidden('Only the buyer/requester and the seller can view this request.', 'NOT_REQUEST_PARTICIPANT');
  }
  return r;
};

export const getRequest = (user, id) => loadForParticipant(prisma, user, id);

// ─── Create ────────────────────────────────────────────────────────────────

/**
 * Creates a PURCHASE / EXCHANGE / DONATION request. The requester comes from the
 * verified JWT; the seller comes from the product row; never from the client.
 */
export const createRequest = async (user, type, { productId, offeredProductId, message }) => {
  let created;
  try {
    created = await prisma.$transaction(async (tx) => {
      await lockProductShared(tx, productId);
      const product = await tx.product.findUnique({ where: { id: productId }, include: { seller: true } });
      if (!product || (product.status === 'ARCHIVED' && product.sellerId !== user.id)) {
        throw ApiError.notFound('This listing does not exist or was removed.', 'PRODUCT_NOT_FOUND');
      }
      if (product.sellerId === user.id) {
        throw ApiError.forbidden(
          type === 'EXCHANGE' ? 'You cannot exchange a product with yourself.' : 'You cannot request your own product.',
          'OWN_PRODUCT',
        );
      }
      if (product.status !== 'ACTIVE' || product.seller.verificationStatus !== 'APPROVED' || product.seller.accountStatus !== 'ACTIVE') {
        throw ApiError.conflict('This product is no longer available.', 'PRODUCT_UNAVAILABLE');
      }
      const expected = LISTING_TO_REQUEST_TYPE[product.listingType];
      if (expected !== type) {
        throw ApiError.badRequest(
          `This product is ${LISTING_LABEL[product.listingType]}, so you can only send a ${TYPE_LABEL[expected]} request.`,
          'WRONG_REQUEST_TYPE',
        );
      }

      let offered = null;
      if (type === 'EXCHANGE') {
        if (offeredProductId === productId) throw ApiError.badRequest('You cannot offer the same product you are requesting.', 'INVALID_OFFER');
        await lockProductShared(tx, offeredProductId);
        offered = await tx.product.findUnique({ where: { id: offeredProductId } });
        if (!offered || offered.sellerId !== user.id) {
          throw ApiError.forbidden('You can only offer one of your own products.', 'NOT_YOUR_PRODUCT');
        }
        if (offered.status !== 'ACTIVE') {
          throw ApiError.conflict('The product you offer must be an active listing.', 'OFFERED_PRODUCT_UNAVAILABLE');
        }
      }

      const existing = await tx.transactionRequest.findFirst({
        where: { productId, requesterId: user.id, status: { in: OPEN_REQUEST_STATUSES } },
        select: { id: true },
      });
      if (existing) throw ApiError.conflict('You already have an open request for this product.', 'DUPLICATE_REQUEST');

      return tx.transactionRequest.create({
        data: {
          requestType: type,
          productId,
          requesterId: user.id,
          sellerId: product.sellerId,
          message: message || null,
          productTitle: product.title,
          agreedPrice: type === 'PURCHASE' ? product.sellingPrice : null,
          ...(offered ? { exchangeOffer: { create: { offeredProductId: offered.id, offeredProductTitle: offered.title } } } : {}),
          history: { create: { previousStatus: null, newStatus: 'PENDING', changedById: user.id } },
        },
        include: requestDetailInclude,
      });
    });
  } catch (err) {
    // Two identical requests at the same instant: the partial unique index rejects the second.
    if (isUniqueViolation(err)) throw ApiError.conflict('You already have an open request for this product.', 'DUPLICATE_REQUEST');
    throw err;
  }
  emitEvent('request.created', eventPayload(created, user.id));
  return created;
};

// ─── Seller responses ──────────────────────────────────────────────────────

export const acceptRequest = async (user, id, responseMessage) => {
  try {
    await prisma.$transaction(async (tx) => {
      await lockRequest(tx, id);
      const r = await loadForParticipant(tx, user, id, { product: true, exchangeOffer: { include: { offeredProduct: true } } });
      if (r.sellerId !== user.id) throw ApiError.forbidden('Only the seller can accept this request.', 'ONLY_SELLER');
      if (r.status !== 'PENDING') throw badTransition(r, 'accepted');
      if (r.product.status !== 'ACTIVE') throw ApiError.conflict('This product is no longer available.', 'PRODUCT_UNAVAILABLE');
      if (r.requestType === 'EXCHANGE') {
        const o = r.exchangeOffer?.offeredProduct;
        if (!o || o.status !== 'ACTIVE' || o.sellerId !== r.requesterId) {
          throw ApiError.conflict('The product offered in exchange is no longer available.', 'OFFERED_PRODUCT_UNAVAILABLE');
        }
      }
      await transition(tx, r, 'ACCEPTED', user.id, { acceptedAt: new Date(), responseMessage: responseMessage || null });
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw ApiError.conflict(
        'You have already accepted another request for this product. Complete or cancel that one first.',
        'ANOTHER_REQUEST_ACCEPTED',
      );
    }
    throw err;
  }
  const r = await getRequest(user, id);
  emitEvent('request.accepted', eventPayload(r, user.id));
  return r;
};

export const rejectRequest = async (user, id, responseMessage) => {
  await prisma.$transaction(async (tx) => {
    await lockRequest(tx, id);
    const r = await loadForParticipant(tx, user, id, {});
    if (r.sellerId !== user.id) throw ApiError.forbidden('Only the seller can reject this request.', 'ONLY_SELLER');
    if (r.status !== 'PENDING') throw badTransition(r, 'rejected');
    await transition(tx, r, 'REJECTED', user.id, { rejectedAt: new Date(), responseMessage: responseMessage || null });
  });
  const r = await getRequest(user, id);
  emitEvent('request.rejected', eventPayload(r, user.id));
  return r;
};

/**
 * Requester: may cancel while PENDING or ACCEPTED (withdraw).
 * Seller: may call off an ACCEPTED deal that fell through (a PENDING one is rejected instead).
 * Once EITHER participant has confirmed the handover, the deal can no longer be
 * cancelled (e.g. a seller cannot take payment and then relist the item);
 * it can only be completed by the other confirmation.
 */
export const cancelRequest = async (user, id, reason) => {
  await prisma.$transaction(async (tx) => {
    await lockRequest(tx, id);
    const r = await loadForParticipant(tx, user, id, { confirmations: true });
    const isRequester = r.requesterId === user.id;
    if (!isRequester && r.status === 'PENDING') {
      throw ApiError.forbidden('Only the requester can cancel a pending request. Reject it instead.', 'ONLY_REQUESTER');
    }
    if (!OPEN_REQUEST_STATUSES.includes(r.status)) throw badTransition(r, 'cancelled');
    if (r.confirmations.length) {
      throw ApiError.conflict('The handover has already been confirmed, so this deal can no longer be cancelled.', 'HANDOVER_CONFIRMED');
    }
    await transition(tx, r, 'CANCELLED', user.id, { cancelledAt: new Date(), cancelledById: user.id, cancelReason: reason || null }, reason || null);
  });
  const r = await getRequest(user, id);
  emitEvent('request.cancelled', eventPayload(r, user.id));
  return r;
};

// ─── Handover & completion ─────────────────────────────────────────────────

/**
 * A participant confirms the item was handed over. When BOTH have confirmed, the
 * request is COMPLETED and the product(s) closed, atomically:
 *   PURCHASE → product SOLD · DONATION → product DONATED · EXCHANGE → both products EXCHANGED.
 * Other open requests for the closed product(s) are cancelled in the same transaction.
 */
export const confirmHandover = async (user, id) => {
  const outcome = await prisma.$transaction(async (tx) => {
    await lockRequest(tx, id);
    const r = await loadForParticipant(tx, user, id, { confirmations: true, exchangeOffer: true });
    if (r.status === 'COMPLETED') throw ApiError.conflict('This transaction is already completed.', 'ALREADY_COMPLETED');
    if (r.status !== 'ACCEPTED') {
      throw ApiError.conflict('Handover can only be confirmed after the seller accepts the request.', 'REQUEST_NOT_ACCEPTED');
    }
    if (r.confirmations.some((c) => c.userId === user.id)) {
      throw ApiError.conflict('You have already confirmed the handover. Waiting for the other person.', 'ALREADY_CONFIRMED');
    }
    await tx.transactionConfirmation.create({ data: { requestId: id, userId: user.id } });

    const confirmedBy = new Set([...r.confirmations.map((c) => c.userId), user.id]);
    if (!(confirmedBy.has(r.requesterId) && confirmedBy.has(r.sellerId))) return { completed: false, cancelled: [] };

    // Both confirmed → close product(s). Conditional updates make double-completion impossible.
    const now = new Date();
    const closedStatus = REQUEST_TO_CLOSED_STATUS[r.requestType];
    const main = await tx.product.updateMany({
      where: { id: r.productId, sellerId: r.sellerId, status: 'ACTIVE' },
      data: { status: closedStatus, soldAt: now },
    });
    if (main.count !== 1) throw ApiError.conflict('This product is no longer available, so the transaction cannot be completed.', 'PRODUCT_UNAVAILABLE');
    const closedIds = [r.productId];
    if (r.requestType === 'EXCHANGE') {
      const offered = await tx.product.updateMany({
        where: { id: r.exchangeOffer.offeredProductId, sellerId: r.requesterId, status: 'ACTIVE' },
        data: { status: 'EXCHANGED', soldAt: now },
      });
      if (offered.count !== 1) {
        throw ApiError.conflict('The product offered in exchange is no longer available.', 'OFFERED_PRODUCT_UNAVAILABLE');
      }
      closedIds.push(r.exchangeOffer.offeredProductId);
    }
    await transition(tx, r, 'COMPLETED', user.id, { completedAt: now }, 'Both participants confirmed the handover.');
    const cancelled = await cancelOpenRequestsForProducts(tx, closedIds, {
      exceptId: r.id,
      reason: 'The product is no longer available (another transaction was completed).',
    });
    return { completed: true, cancelled };
  });

  const r = await getRequest(user, id);
  emitEvent('request.confirmed', eventPayload(r, user.id));
  if (outcome.completed) {
    emitEvent('request.completed', eventPayload(r, user.id));
    for (const c of outcome.cancelled) emitEvent('request.cancelled', eventPayload(c, null));
  }
  return { request: r, completed: outcome.completed };
};

// ─── Lists ─────────────────────────────────────────────────────────────────

const listWhere = (base, { type, status, productId }) => ({
  ...base,
  ...(type && type !== 'ALL' ? { requestType: type } : {}),
  ...(status === 'OPEN' ? { status: { in: OPEN_REQUEST_STATUSES } } : status && status !== 'ALL' ? { status } : {}),
  ...(productId ? { productId } : {}),
});

const listRequests = async (base, q, { skip, limit }) => {
  const where = listWhere(base, q);
  const [items, total, byType] = await Promise.all([
    prisma.transactionRequest.findMany({ where, include: requestListInclude, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], skip, take: limit }),
    prisma.transactionRequest.count({ where }),
    prisma.transactionRequest.groupBy({ by: ['requestType'], where: listWhere(base, { ...q, type: 'ALL' }), _count: { _all: true } }),
  ]);
  const typeCounts = { ALL: 0, PURCHASE: 0, EXCHANGE: 0, DONATION: 0 };
  for (const t of byType) {
    typeCounts[t.requestType] = t._count._all;
    typeCounts.ALL += t._count._all;
  }
  return { items, total, typeCounts };
};

export const listMyRequests = (user, q, pg) => listRequests({ requesterId: user.id }, q, pg);
export const listIncomingRequests = (user, q, pg) => listRequests({ sellerId: user.id }, q, pg);

/** Small counters for the dashboard and navigation badges. */
export const requestSummary = async (user) => {
  const [incoming, mine, completed] = await Promise.all([
    prisma.transactionRequest.groupBy({ by: ['status'], where: { sellerId: user.id }, _count: { _all: true } }),
    prisma.transactionRequest.groupBy({ by: ['status'], where: { requesterId: user.id }, _count: { _all: true } }),
    prisma.transactionRequest.count({ where: { status: 'COMPLETED', OR: [{ sellerId: user.id }, { requesterId: user.id }] } }),
  ]);
  const toMap = (rows) => Object.fromEntries(rows.map((x) => [x.status, x._count._all]));
  const inc = toMap(incoming);
  const my = toMap(mine);
  return {
    incomingPending: inc.PENDING || 0,
    incomingAccepted: inc.ACCEPTED || 0,
    myPending: my.PENDING || 0,
    myAccepted: my.ACCEPTED || 0,
    completed,
  };
};

/** Completed transactions where the user was the buyer/requester or the seller. */
export const transactionHistory = async (user, { type, role }, { skip, limit }) => {
  const parties =
    role === 'BUYER' ? { requesterId: user.id } : role === 'SELLER' ? { sellerId: user.id } : { OR: [{ requesterId: user.id }, { sellerId: user.id }] };
  const where = { status: 'COMPLETED', ...parties, ...(type && type !== 'ALL' ? { requestType: type } : {}) };
  const [items, total] = await Promise.all([
    prisma.transactionRequest.findMany({ where, include: requestListInclude, orderBy: [{ completedAt: 'desc' }, { id: 'desc' }], skip, take: limit }),
    prisma.transactionRequest.count({ where }),
  ]);
  return { items, total };
};
