// Module 5 — Real-time communication (buyer–seller chat).
//
// Rules
//  • Only APPROVED students chat (enforced by the routes/socket middleware AND
//    re-checked here against the database for both participants on every send).
//  • Membership is always checked against ConversationParticipant rows; ids sent
//    by the client are never trusted. The sender is always the authenticated user.
//  • A message is written to PostgreSQL first; only after the commit is it
//    acknowledged and pushed over Socket.IO. Offline users load it later via REST.
//  • Sending is idempotent per (sender, clientMessageId), so a retry after a
//    reconnect never creates a duplicate.
//  • One conversation per pair of students per product (partial unique index).
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { emitEvent } from './events.service.js';
import { markConversationNotificationsRead } from './notification.service.js';
import { ApiError } from '../utils/ApiError.js';
import { serializeProductSummary } from '../utils/serializers.js';
import { assertCanSendMessage } from './messageRateLimit.js';
import { emitToUsers, emitToUser, isOnline, getLastSeen } from '../sockets/hub.js';

const isUniqueViolation = (err) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

export const pairKey = (a, b) => [a, b].sort().join(':');

const isActiveStudent = (u) =>
  Boolean(u && u.role === 'STUDENT' && u.verificationStatus === 'APPROVED' && (u.accountStatus ?? 'ACTIVE') === 'ACTIVE');

const productInclude = { category: true, images: { orderBy: { position: 'asc' } } };
const conversationInclude = {
  product: { include: productInclude },
  transactionRequest: { select: { id: true, requestType: true, status: true, requesterId: true, sellerId: true, productTitle: true } },
  participants: { include: { user: { include: { department: true } } } },
};

const notFound = () => ApiError.notFound('This conversation does not exist.', 'CONVERSATION_NOT_FOUND');
const notParticipant = () =>
  ApiError.forbidden('You are not a participant in this conversation.', 'NOT_CONVERSATION_PARTICIPANT');

// ─── Serializers ───────────────────────────────────────────────────────────

export const serializeMessage = (m) => ({
  id: m.id,
  conversationId: m.conversationId,
  senderId: m.senderId,
  content: m.content,
  messageType: m.messageType,
  clientMessageId: m.clientMessageId,
  readAt: m.readAt,
  createdAt: m.createdAt,
});

const serializeOther = (u) => ({
  id: u.id,
  fullName: u.fullName,
  profileImage: u.profileImage,
  department: u.department ? u.department.name : null,
  academicYear: u.academicYear,
  /** false when the account is no longer approved (cannot receive messages). */
  isActive: isActiveStudent(u),
  online: isOnline(u.id),
  lastSeenAt: getLastSeen(u.id),
});

const serializeConversation = (c, viewerId, { unreadCount = 0, lastMessage } = {}) => {
  const me = c.participants.find((p) => p.userId === viewerId);
  const other = c.participants.find((p) => p.userId !== viewerId);
  const r = c.transactionRequest;
  const last = lastMessage ?? c.messages?.[0] ?? null;
  return {
    id: c.id,
    productTitle: c.productTitle,
    product: c.product ? serializeProductSummary(c.product) : null,
    productSellerId: c.product?.sellerId ?? null,
    request: r
      ? { id: r.id, requestType: r.requestType, status: r.status, viewerRole: r.sellerId === viewerId ? 'SELLER' : 'REQUESTER' }
      : null,
    otherParticipant: other ? serializeOther(other.user) : null,
    lastMessage: last
      ? {
          id: last.id,
          content: last.content.length > 140 ? `${last.content.slice(0, 140)}…` : last.content,
          messageType: last.messageType,
          senderId: last.senderId,
          fromMe: last.senderId === viewerId,
          createdAt: last.createdAt,
          readAt: last.readAt,
        }
      : null,
    lastMessageAt: c.lastMessageAt,
    unreadCount,
    isMuted: Boolean(me?.isMuted),
    lastReadAt: me?.lastReadAt ?? null,
    /** The other participant's read position (drives "Seen" receipts). */
    otherLastReadAt: other?.lastReadAt ?? null,
    canSend: Boolean(other && isActiveStudent(other.user)),
    createdAt: c.createdAt,
  };
};

// ─── Helpers ───────────────────────────────────────────────────────────────

/** Unread TEXT messages from the other participant, per conversation. */
const unreadCounts = async (userId, conversationIds = null, { excludeMuted = false } = {}) => {
  if (conversationIds && !conversationIds.length) return new Map();
  const rows = await prisma.$queryRaw`
    SELECT m."conversationId" AS id, COUNT(*)::int AS unread
    FROM "Message" m
    JOIN "ConversationParticipant" p ON p."conversationId" = m."conversationId" AND p."userId" = ${userId}::uuid
    WHERE m."messageType" = 'TEXT'
      AND m."senderId" <> ${userId}::uuid
      AND (p."lastReadAt" IS NULL OR m."createdAt" > p."lastReadAt")
      AND p."hiddenAt" IS NULL
      ${conversationIds ? Prisma.sql`AND m."conversationId" = ANY(${conversationIds}::uuid[])` : Prisma.empty}
      ${excludeMuted ? Prisma.sql`AND p."isMuted" = false` : Prisma.empty}
    GROUP BY m."conversationId"`;
  return new Map(rows.map((r) => [r.id, r.unread]));
};

/** Loads a conversation and verifies the user is a participant (403 otherwise). */
export const assertParticipant = async (user, conversationId, include = conversationInclude) => {
  const c = await prisma.conversation.findUnique({ where: { id: conversationId }, include });
  if (!c) throw notFound();
  if (!c.participants.some((p) => p.userId === user.id)) throw notParticipant();
  return c;
};

const latestRequestBetween = (productId, a, b) =>
  prisma.transactionRequest.findFirst({
    where: {
      productId,
      OR: [
        { requesterId: a, sellerId: b },
        { requesterId: b, sellerId: a },
      ],
    },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });

// ─── Conversations ─────────────────────────────────────────────────────────

/**
 * Start (or reopen) a conversation about a product or a Module 4 request.
 * Returns { conversation, created }.
 */
export const startConversation = async (user, { productId, requestId }) => {
  let product;
  let otherId;
  let linkedRequestId = null;

  if (requestId) {
    const r = await prisma.transactionRequest.findUnique({ where: { id: requestId }, include: { product: true } });
    if (!r) throw ApiError.notFound('This request does not exist.', 'REQUEST_NOT_FOUND');
    if (r.requesterId !== user.id && r.sellerId !== user.id) {
      throw ApiError.forbidden('You are not part of this request.', 'NOT_REQUEST_PARTICIPANT');
    }
    product = r.product;
    otherId = r.requesterId === user.id ? r.sellerId : r.requesterId;
    linkedRequestId = r.id;
  } else {
    product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw ApiError.notFound('This product does not exist.', 'PRODUCT_NOT_FOUND');
    if (product.sellerId === user.id) {
      throw ApiError.badRequest('You cannot message yourself about your own listing.', 'OWN_PRODUCT');
    }
    otherId = product.sellerId;
  }

  const key = pairKey(user.id, otherId);
  const existing = await prisma.conversation.findFirst({ where: { participantKey: key, productId: product.id } });

  if (!existing) {
    // New conversations about a product need an available listing (requests can always open one).
    if (!requestId && product.status !== 'ACTIVE') {
      throw ApiError.conflict('This product is no longer available.', 'PRODUCT_UNAVAILABLE');
    }
    const other = await prisma.user.findUnique({ where: { id: otherId } });
    if (!isActiveStudent(other)) {
      throw ApiError.conflict('This student can no longer receive messages.', 'USER_UNAVAILABLE');
    }
  }
  linkedRequestId ??= (await latestRequestBetween(product.id, user.id, otherId))?.id ?? null;

  let conversation;
  let created = false;
  if (existing) {
    conversation = await prisma.$transaction(async (tx) => {
      await tx.conversationParticipant.updateMany({
        where: { conversationId: existing.id, userId: user.id },
        data: { hiddenAt: null },
      });
      return tx.conversation.update({
        where: { id: existing.id },
        data: linkedRequestId && linkedRequestId !== existing.transactionRequestId ? { transactionRequestId: linkedRequestId } : {},
        include: conversationInclude,
      });
    });
  } else {
    try {
      conversation = await prisma.conversation.create({
        data: {
          productId: product.id,
          productTitle: product.title,
          transactionRequestId: linkedRequestId,
          participantKey: key,
          startedById: user.id,
          participants: { create: [{ userId: user.id }, { userId: otherId }] },
        },
        include: conversationInclude,
      });
      created = true;
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      // Two clicks raced: the other one created it first — reuse it.
      conversation = await prisma.conversation.findFirst({
        where: { participantKey: key, productId: product.id },
        include: conversationInclude,
      });
    }
  }
  return { conversation: await withLastMessage(conversation, user.id), created };
};

const withLastMessage = async (c, viewerId) => {
  const [last, counts] = await Promise.all([
    prisma.message.findFirst({ where: { conversationId: c.id }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
    unreadCounts(viewerId, [c.id]),
  ]);
  return serializeConversation(c, viewerId, { lastMessage: last, unreadCount: counts.get(c.id) || 0 });
};

export const listConversations = async (user, { search, page, limit, skip }) => {
  const where = {
    participants: { some: { userId: user.id, hiddenAt: null } },
    // A conversation the other student opened but never wrote in stays private to them.
    OR: [{ lastMessageAt: { not: null } }, { startedById: user.id }],
  };
  if (search) {
    where.AND = [
      {
        OR: [
          { productTitle: { contains: search, mode: 'insensitive' } },
          { participants: { some: { userId: { not: user.id }, user: { fullName: { contains: search, mode: 'insensitive' } } } } },
        ],
      },
    ];
  }
  const [total, rows] = await Promise.all([
    prisma.conversation.count({ where }),
    prisma.conversation.findMany({
      where,
      include: { ...conversationInclude, messages: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 } },
      orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
      skip,
      take: limit,
    }),
  ]);
  const counts = await unreadCounts(user.id, rows.map((c) => c.id));
  return {
    items: rows.map((c) => serializeConversation(c, user.id, { unreadCount: counts.get(c.id) || 0 })),
    total,
    page,
  };
};

export const getConversation = async (user, id) => {
  const c = await assertParticipant(user, id);
  const other = c.participants.find((p) => p.userId !== user.id);
  const data = await withLastMessage(c, user.id);
  // All Module 4 requests between these two students about this product (status is managed there, not in chat).
  data.requests = c.productId
    ? (
        await prisma.transactionRequest.findMany({
          where: {
            productId: c.productId,
            OR: [
              { requesterId: user.id, sellerId: other.userId },
              { requesterId: other.userId, sellerId: user.id },
            ],
          },
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: { id: true, requestType: true, status: true, sellerId: true, createdAt: true },
        })
      ).map((r) => ({ ...r, viewerRole: r.sellerId === user.id ? 'SELLER' : 'REQUESTER', sellerId: undefined }))
    : [];
  return data;
};

// ─── Messages ──────────────────────────────────────────────────────────────

const ORDER_DESC = [{ createdAt: 'desc' }, { id: 'desc' }];
const ORDER_ASC = [{ createdAt: 'asc' }, { id: 'asc' }];

/** Cursor pagination on (createdAt, id): `before` loads older history, `after` catches up after a reconnect. */
export const listMessages = async (user, conversationId, { before, after, limit }) => {
  await assertParticipant(user, conversationId, { participants: true });
  const cursorId = before || after;
  let cursorWhere = {};
  if (cursorId) {
    const cursor = await prisma.message.findFirst({ where: { id: cursorId, conversationId } });
    if (!cursor) throw ApiError.badRequest('Unknown message cursor.', 'INVALID_CURSOR');
    cursorWhere = before
      ? { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] }
      : { OR: [{ createdAt: { gt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { gt: cursor.id } }] };
  }
  const rows = await prisma.message.findMany({
    where: { conversationId, ...cursorWhere },
    orderBy: after ? ORDER_ASC : ORDER_DESC,
    take: limit + 1,
  });
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  if (!after) page.reverse(); // always return oldest → newest
  return { messages: page.map(serializeMessage), hasMore };
};

/** Removes control characters (except newline/tab) and trims. React escapes the rest on render. */
export const cleanContent = (s) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();

export const sendMessage = async (user, conversationId, { content, clientMessageId = null }) => {
  const text = cleanContent(content);
  if (!text) throw ApiError.badRequest('Message cannot be empty.', 'VALIDATION_ERROR');
  if (text.length > 2000) throw ApiError.badRequest('Message must be at most 2000 characters.', 'VALIDATION_ERROR');

  const c = await assertParticipant(user, conversationId, { participants: { include: { user: true } } });

  // Idempotent retry: same client id from the same sender → return the stored message.
  if (clientMessageId) {
    const dup = await prisma.message.findUnique({ where: { senderId_clientMessageId: { senderId: user.id, clientMessageId } } });
    if (dup) {
      if (dup.conversationId !== conversationId) throw ApiError.conflict('Duplicate message id.', 'DUPLICATE_MESSAGE_ID');
      return { message: serializeMessage(dup), duplicate: true };
    }
  }

  const me = c.participants.find((p) => p.userId === user.id);
  const other = c.participants.find((p) => p.userId !== user.id);
  if (!isActiveStudent(me.user)) throw ApiError.forbidden('Your account cannot send messages.', 'ACCOUNT_INACTIVE');
  if (!other || !isActiveStudent(other.user)) {
    throw ApiError.forbidden('This student can no longer receive messages.', 'RECIPIENT_UNAVAILABLE');
  }
  assertCanSendMessage(user.id);

  let message;
  try {
    message = await prisma.$transaction(async (tx) => {
      const m = await tx.message.create({
        data: { conversationId, senderId: user.id, content: text, clientMessageId, messageType: 'TEXT' },
      });
      await tx.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: m.createdAt } });
      // Writing implies having read everything so far; a new message un-hides the chat for both.
      await tx.conversationParticipant.update({ where: { id: me.id }, data: { lastReadAt: m.createdAt, hiddenAt: null } });
      await tx.conversationParticipant.update({ where: { id: other.id }, data: { hiddenAt: null } });
      return m;
    });
  } catch (err) {
    if (clientMessageId && isUniqueViolation(err)) {
      const dup = await prisma.message.findUnique({ where: { senderId_clientMessageId: { senderId: user.id, clientMessageId } } });
      if (dup) return { message: serializeMessage(dup), duplicate: true };
    }
    throw err;
  }

  const payload = serializeMessage(message);
  // Pushed only after the commit. Each participant's personal room gets it, so the
  // sidebar and unread badge update even when the chat is not open.
  emitToUsers([user.id, other.userId], 'receive_message', { message: payload, conversationId });
  // Module 8: persistent notification for the recipient (respects mute + preferences).
  emitEvent('message.created', {
    recipientId: other.userId,
    conversationId,
    senderName: me.user.fullName,
    productTitle: c.productTitle,
    preview: text.length > 140 ? `${text.slice(0, 137)}…` : text,
  });
  return { message: payload, duplicate: false };
};

export const markRead = async (user, conversationId) => {
  const c = await assertParticipant(user, conversationId, { participants: true });
  const other = c.participants.find((p) => p.userId !== user.id);
  const readAt = new Date();
  const [, updated] = await prisma.$transaction([
    prisma.conversationParticipant.updateMany({ where: { conversationId, userId: user.id }, data: { lastReadAt: readAt } }),
    prisma.message.updateMany({
      where: { conversationId, senderId: other?.userId, readAt: null, createdAt: { lte: readAt } },
      data: { readAt },
    }),
  ]);
  if (other) emitToUser(other.userId, 'message_read', { conversationId, readerId: user.id, readAt });
  emitToUser(user.id, 'conversation_read', { conversationId });
  await markConversationNotificationsRead(user.id, conversationId);
  return { conversationId, readAt, markedCount: updated.count };
};

export const setMuted = async (user, conversationId, muted) => {
  await assertParticipant(user, conversationId, { participants: true });
  await prisma.conversationParticipant.updateMany({ where: { conversationId, userId: user.id }, data: { isMuted: muted } });
  return { conversationId, isMuted: muted };
};

/** "Delete" = hide from my list only. The other participant's copy and the messages are kept (moderation, Module 7). */
export const hideConversation = async (user, conversationId) => {
  await assertParticipant(user, conversationId, { participants: true });
  await prisma.conversationParticipant.updateMany({
    where: { conversationId, userId: user.id },
    data: { hiddenAt: new Date(), lastReadAt: new Date() },
  });
  return { conversationId, hidden: true };
};

export const unreadSummary = async (user) => {
  const counts = await unreadCounts(user.id, null, { excludeMuted: true });
  let messages = 0;
  for (const n of counts.values()) messages += n;
  return { unreadConversations: counts.size, unreadMessages: messages };
};

/** Ids of every student who shares a conversation with this user (for presence events). */
export const conversationPartnerIds = async (userId) => {
  const rows = await prisma.conversationParticipant.findMany({
    where: { userId: { not: userId }, conversation: { participants: { some: { userId } } } },
    select: { userId: true },
    distinct: ['userId'],
  });
  return rows.map((r) => r.userId);
};

// ─── Module 4 integration: system messages ────────────────────────────────

/**
 * Posts a SYSTEM message into the conversation between a request's two students
 * about its product — only if they already chat. Chat never changes a request's
 * status; it only reports what happened in Module 4.
 */
export const postRequestSystemMessage = async (requestId, buildText) => {
  const r = await prisma.transactionRequest.findUnique({
    where: { id: requestId },
    include: { requester: { select: { fullName: true } }, seller: { select: { fullName: true } } },
  });
  if (!r) return null;
  const c = await prisma.conversation.findFirst({ where: { participantKey: pairKey(r.requesterId, r.sellerId), productId: r.productId } });
  if (!c) return null;
  const text = buildText(r);
  const m = await prisma.$transaction(async (tx) => {
    const msg = await tx.message.create({ data: { conversationId: c.id, content: text, messageType: 'SYSTEM' } });
    await tx.conversation.update({ where: { id: c.id }, data: { lastMessageAt: msg.createdAt, transactionRequestId: r.id } });
    return msg;
  });
  emitToUsers([r.requesterId, r.sellerId], 'receive_message', { message: serializeMessage(m), conversationId: c.id });
  return m;
};
