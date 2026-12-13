// Module 5 — Socket.IO server.
//
// Client → server events (each takes an acknowledgement callback):
//   join_conversation {conversationId}     – membership checked in PostgreSQL before joining the room
//   leave_conversation {conversationId}
//   send_message {conversationId, content, clientMessageId}  – saved to PostgreSQL, THEN acked + pushed
//   mark_read {conversationId}             – updates lastReadAt/readAt, server emits message_read
//   typing_start / typing_stop {conversationId}  – relayed only, never stored
// Server → client events:
//   receive_message {conversationId, message}   message_read {conversationId, readerId, readAt}
//   conversation_read {conversationId}           typing_start / typing_stop {conversationId, userId}
//   user_online / user_offline {userId, lastSeenAt?}   request_updated {requestId, event}
//   session_expired                              (the client reconnects with a refreshed token)
import { Server } from 'socket.io';
import { config } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { verifyAccessToken } from '../services/token.service.js';
import { ApiError } from '../utils/ApiError.js';
import * as chat from '../services/chat.service.js';
import { registerChatListeners } from '../services/chat.listeners.js';
import { socketConversationSchema, socketSendSchema } from '../validators/chat.validators.js';
import { setIo, userRoom, conversationRoom, addConnection, removeConnection, emitToUsers } from './hub.js';

const EVENTS_PER_10S = 80; // generic per-socket flood guard (messages also have their own per-student limit)

const socketError = (code, message) => Object.assign(new Error(message), { data: { code, message } });

/** Same checks as the REST `approvedStudent` guard, against the database. */
const authenticateSocket = async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== 'string') return next(socketError('UNAUTHORIZED', 'Please log in to continue.'));
    const payload = verifyAccessToken(token);
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) return next(socketError('INVALID_TOKEN', 'Account no longer exists.'));
    if (user.passwordChangedAt && payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) {
      return next(socketError('TOKEN_REVOKED', 'Your password was changed. Please log in again.'));
    }
    if (user.role !== 'STUDENT') return next(socketError('FORBIDDEN', 'Chat is available to students only.'));
    if (user.verificationStatus !== 'APPROVED') return next(socketError('ACCOUNT_PENDING', 'Your account is not approved.'));
    if (user.accountStatus !== 'ACTIVE') return next(socketError('ACCOUNT_SUSPENDED', 'Your account has been suspended.'));
    socket.data.user = { id: user.id, fullName: user.fullName, role: user.role, verificationStatus: user.verificationStatus };
    socket.data.tokenExp = payload.exp;
    return next();
  } catch (err) {
    return next(socketError(err.code || 'UNAUTHORIZED', err instanceof ApiError ? err.message : 'Authentication failed.'));
  }
};

const toAckError = (err) => {
  if (err instanceof ApiError) return { code: err.code, message: err.message, details: err.details };
  if (err?.name === 'ZodError') {
    const details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return { code: 'VALIDATION_ERROR', message: details[0]?.message || 'Invalid data.', details };
  }
  console.error('[socket] handler error:', err);
  return { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' };
};

export const initSockets = (httpServer) => {
  const io = new Server(httpServer, {
    cors: { origin: config.corsOrigins, credentials: true },
    maxHttpBufferSize: 16 * 1024, // a 2000-character message fits easily; nothing large is accepted
    pingInterval: 25000,
    pingTimeout: 20000,
  });
  setIo(io);
  registerChatListeners();
  io.use(authenticateSocket);

  io.on('connection', async (socket) => {
    const user = socket.data.user;
    socket.join(userRoom(user.id));
    socket.data.joined = new Set();
    socket.data.typingAt = new Map();
    let eventCount = 0;
    const resetCounter = setInterval(() => { eventCount = 0; }, 10_000);

    // Access tokens are short-lived: drop the socket when it expires so the client reconnects with a fresh one.
    const msLeft = socket.data.tokenExp * 1000 - Date.now();
    const expiryTimer = setTimeout(() => {
      socket.emit('session_expired');
      socket.disconnect(true);
    }, Math.max(1000, Math.min(msLeft, 2 ** 31 - 1)));

    if (addConnection(user.id)) {
      chat.conversationPartnerIds(user.id)
        .then((ids) => emitToUsers(ids, 'user_online', { userId: user.id }))
        .catch(() => {});
    }

    /** Wraps a handler: flood guard, validation, error → ack({ ok:false, error }). */
    const on = (event, schema, handler) => {
      socket.on(event, async (raw, ack) => {
        const reply = typeof ack === 'function' ? ack : () => {};
        try {
          if (++eventCount > EVENTS_PER_10S) throw new ApiError(429, 'RATE_LIMITED', 'Too many actions. Slow down a little.');
          const data = schema.parse(raw ?? {});
          reply({ ok: true, ...(await handler(data)) });
        } catch (err) {
          reply({ ok: false, error: toAckError(err) });
        }
      });
    };

    on('join_conversation', socketConversationSchema, async ({ conversationId }) => {
      await chat.assertParticipant(user, conversationId, { participants: true });
      socket.join(conversationRoom(conversationId));
      socket.data.joined.add(conversationId);
      return {};
    });

    on('leave_conversation', socketConversationSchema, async ({ conversationId }) => {
      socket.leave(conversationRoom(conversationId));
      socket.data.joined.delete(conversationId);
      return {};
    });

    on('send_message', socketSendSchema, async ({ conversationId, content, clientMessageId }) => {
      const { message, duplicate } = await chat.sendMessage(user, conversationId, { content, clientMessageId });
      socket.to(conversationRoom(conversationId)).emit('typing_stop', { conversationId, userId: user.id });
      return { message, duplicate };
    });

    on('mark_read', socketConversationSchema, async ({ conversationId }) => chat.markRead(user, conversationId));

    // Typing indicators: only relayed to a room this socket was authorised to join. Never stored.
    for (const event of ['typing_start', 'typing_stop']) {
      on(event, socketConversationSchema, async ({ conversationId }) => {
        if (!socket.data.joined.has(conversationId)) throw ApiError.forbidden('Join the conversation first.', 'NOT_JOINED');
        const now = Date.now();
        const key = `${event}:${conversationId}`;
        if (event === 'typing_start' && now - (socket.data.typingAt.get(key) || 0) < 1500) return {}; // throttle
        socket.data.typingAt.set(key, now);
        socket.to(conversationRoom(conversationId)).emit(event, { conversationId, userId: user.id });
        return {};
      });
    }

    socket.on('disconnect', () => {
      clearTimeout(expiryTimer);
      clearInterval(resetCounter);
      for (const id of socket.data.joined) {
        socket.to(conversationRoom(id)).emit('typing_stop', { conversationId: id, userId: user.id });
      }
      if (removeConnection(user.id)) {
        chat.conversationPartnerIds(user.id)
          .then((ids) => emitToUsers(ids, 'user_offline', { userId: user.id, lastSeenAt: new Date() }))
          .catch(() => {});
      }
    });
  });

  return io;
};
