import { useCallback, useEffect, useRef, useState } from 'react';
import { chatService } from '../services/chatService';
import { emitWithAck, getSocket } from '../services/socket';
import { getErrorMessage } from '../services/api';

/** Merge messages by id (and replace optimistic copies by clientMessageId), ordered by time then id. */
export const mergeMessages = (current, incoming) => {
  const byId = new Map();
  for (const m of current) byId.set(m.id, m);
  for (const m of incoming) {
    if (m.clientMessageId) {
      for (const [k, v] of byId) if (v.pending && v.clientMessageId === m.clientMessageId) byId.delete(k);
    }
    byId.set(m.id, { ...byId.get(m.id), ...m, pending: false, failed: false });
  }
  return [...byId.values()].sort((a, b) => {
    const t = new Date(a.createdAt) - new Date(b.createdAt);
    if (t) return t;
    if (a.pending !== b.pending) return a.pending ? 1 : -1;
    return a.id < b.id ? -1 : 1;
  });
};

const newClientId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);

/**
 * State + real-time wiring for one open conversation:
 * history (with older-page loading), optimistic sending with idempotent retry,
 * read receipts, typing indicator, and catch-up after a reconnect.
 */
export function useConversation(conversationId, userId, { onActivity } = {}) {
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState(null);
  const [typing, setTyping] = useState(false);
  const [otherLastReadAt, setOtherLastReadAt] = useState(null);
  const messagesRef = useRef([]);
  messagesRef.current = messages;
  const typingTimer = useRef(null);
  const activityRef = useRef(onActivity);
  activityRef.current = onActivity;

  const markRead = useCallback(() => {
    if (document.visibilityState !== 'visible') return;
    emitWithAck('mark_read', { conversationId }).then((r) => {
      if (!r?.ok) chatService.markRead(conversationId).catch(() => {});
      activityRef.current?.();
    });
  }, [conversationId]);

  // Initial load.
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    setMessages([]);
    setConversation(null);
    setTyping(false);
    Promise.all([chatService.get(conversationId), chatService.messages(conversationId, { limit: 30 })])
      .then(([c, m]) => {
        if (!alive) return;
        setConversation(c.data.conversation);
        setOtherLastReadAt(c.data.conversation.otherLastReadAt);
        setMessages(mergeMessages([], m.data.messages));
        setHasMore(m.data.hasMore);
        markRead();
      })
      .catch((err) => alive && setError(getErrorMessage(err, 'Could not open this conversation.')))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [conversationId, markRead]);

  // Socket wiring: join the room (re-join after every reconnect) and listen for events.
  useEffect(() => {
    const s = getSocket();
    const join = () => {
      emitWithAck('join_conversation', { conversationId });
      // Catch up on anything sent while we were disconnected.
      const last = [...messagesRef.current].reverse().find((m) => !m.pending);
      if (last) {
        chatService.messages(conversationId, { after: last.id, limit: 100 })
          .then((r) => { if (r.data.messages.length) { setMessages((cur) => mergeMessages(cur, r.data.messages)); markRead(); } })
          .catch(() => {});
      }
    };
    const onMessage = ({ message, conversationId: cid }) => {
      if (cid !== conversationId) return;
      setMessages((cur) => mergeMessages(cur, [message]));
      if (message.senderId !== userId) {
        setTyping(false);
        markRead();
      }
    };
    const onRead = ({ conversationId: cid, readerId, readAt }) => {
      if (cid === conversationId && readerId !== userId) setOtherLastReadAt(readAt);
    };
    const onTypingStart = ({ conversationId: cid, userId: uid }) => {
      if (cid !== conversationId || uid === userId) return;
      setTyping(true);
      clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setTyping(false), 6000);
    };
    const onTypingStop = ({ conversationId: cid, userId: uid }) => {
      if (cid === conversationId && uid !== userId) setTyping(false);
    };
    const onRequest = () => chatService.get(conversationId).then((r) => setConversation(r.data.conversation)).catch(() => {});
    const onVisible = () => { if (document.visibilityState === 'visible') markRead(); };

    if (s.connected) emitWithAck('join_conversation', { conversationId });
    s.on('connect', join);
    s.on('receive_message', onMessage);
    s.on('message_read', onRead);
    s.on('typing_start', onTypingStart);
    s.on('typing_stop', onTypingStop);
    s.on('request_updated', onRequest);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      if (s.connected) s.emit('leave_conversation', { conversationId });
      s.off('connect', join);
      s.off('receive_message', onMessage);
      s.off('message_read', onRead);
      s.off('typing_start', onTypingStart);
      s.off('typing_stop', onTypingStop);
      s.off('request_updated', onRequest);
      document.removeEventListener('visibilitychange', onVisible);
      clearTimeout(typingTimer.current);
    };
  }, [conversationId, userId, markRead]);

  const loadOlder = useCallback(async () => {
    const first = messagesRef.current.find((m) => !m.pending);
    if (!first || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const r = await chatService.messages(conversationId, { before: first.id, limit: 30 });
      setMessages((cur) => mergeMessages(cur, r.data.messages));
      setHasMore(r.data.hasMore);
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, loadingOlder]);

  /** Optimistic send over Socket.IO; falls back to REST with the SAME clientMessageId (never duplicates). */
  const deliver = useCallback(async (content, clientMessageId) => {
    let res = await emitWithAck('send_message', { conversationId, content, clientMessageId });
    if (!res?.ok && ['OFFLINE', 'TIMEOUT'].includes(res?.error?.code)) {
      try {
        const r = await chatService.send(conversationId, content, clientMessageId);
        res = { ok: true, message: r.data.message };
      } catch (err) {
        res = { ok: false, error: { message: getErrorMessage(err, 'Message not sent.') } };
      }
    }
    if (res?.ok) {
      setMessages((cur) => mergeMessages(cur, [res.message]));
      activityRef.current?.();
      return null;
    }
    setMessages((cur) => cur.map((m) => (m.clientMessageId === clientMessageId && m.pending ? { ...m, failed: true } : m)));
    return res?.error?.message || 'Message not sent.';
  }, [conversationId]);

  const send = useCallback((content) => {
    const clientMessageId = newClientId();
    const optimistic = {
      id: `local-${clientMessageId}`,
      clientMessageId,
      conversationId,
      senderId: userId,
      content,
      messageType: 'TEXT',
      createdAt: new Date().toISOString(),
      pending: true,
    };
    setMessages((cur) => [...cur, optimistic]);
    return deliver(content, clientMessageId);
  }, [conversationId, userId, deliver]);

  const retry = useCallback((m) => {
    setMessages((cur) => cur.map((x) => (x.id === m.id ? { ...x, failed: false } : x)));
    return deliver(m.content, m.clientMessageId);
  }, [deliver]);

  const sendTyping = useCallback((on) => {
    const s = getSocket();
    if (s.connected) s.emit(on ? 'typing_start' : 'typing_stop', { conversationId }, () => {});
  }, [conversationId]);

  return { conversation, setConversation, messages, hasMore, loading, loadingOlder, error, typing, otherLastReadAt, loadOlder, send, retry, sendTyping };
}
