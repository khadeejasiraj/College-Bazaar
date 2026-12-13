import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { connectSocket, disconnectSocket, getSocket } from '../services/socket';
import { chatService } from '../services/chatService';
import { useToast } from './ToastContext';

const ChatContext = createContext(null);

/**
 * Module 5: owns the student's Socket.IO connection for the whole dashboard.
 * Provides connection state, the unread badge, live presence, and a counter that
 * bumps whenever a Module 4 request changes (so request badges refresh live).
 */
export function ChatProvider({ user, children }) {
  const toast = useToast();
  const [connected, setConnected] = useState(false);
  const [unread, setUnread] = useState({ unreadConversations: 0, unreadMessages: 0 });
  const [presence, setPresence] = useState({});
  const [requestVersion, setRequestVersion] = useState(0);
  const activeConversation = useRef(null);

  const refreshUnread = useCallback(() => {
    chatService.unread().then((r) => setUnread(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    const s = connectSocket();
    const onConnect = () => { setConnected(true); refreshUnread(); };
    const onDisconnect = () => setConnected(false);
    const onMessage = ({ message, conversationId }) => {
      if (message.senderId === user.id) return;
      if (activeConversation.current !== conversationId) {
        refreshUnread();
        if (message.messageType === 'TEXT' && document.visibilityState === 'visible') {
          const preview = message.content.length > 60 ? `${message.content.slice(0, 60)}…` : message.content;
          toast.info(`New message: “${preview}”`);
        }
      }
    };
    const onRead = () => refreshUnread();
    const onOnline = ({ userId }) => setPresence((p) => ({ ...p, [userId]: { online: true } }));
    const onOffline = ({ userId, lastSeenAt }) => setPresence((p) => ({ ...p, [userId]: { online: false, lastSeenAt } }));
    const onRequest = () => setRequestVersion((v) => v + 1);

    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('receive_message', onMessage);
    s.on('conversation_read', onRead);
    s.on('user_online', onOnline);
    s.on('user_offline', onOffline);
    s.on('request_updated', onRequest);
    if (s.connected) onConnect();
    refreshUnread();
    return () => {
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
      s.off('receive_message', onMessage);
      s.off('conversation_read', onRead);
      s.off('user_online', onOnline);
      s.off('user_offline', onOffline);
      s.off('request_updated', onRequest);
      disconnectSocket();
    };
  }, [user.id, refreshUnread, toast]);

  const value = useMemo(
    () => ({
      connected,
      unread,
      refreshUnread,
      requestVersion,
      socket: getSocket,
      /** Live presence if we have seen an event, otherwise the value the API returned. */
      presenceOf: (person) => ({ online: presence[person?.id]?.online ?? Boolean(person?.online), lastSeenAt: presence[person?.id]?.lastSeenAt ?? person?.lastSeenAt }),
      setActiveConversation: (id) => { activeConversation.current = id; },
    }),
    [connected, unread, refreshUnread, requestVersion, presence],
  );
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export const useChat = () => {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used inside ChatProvider');
  return ctx;
};
/** Like useChat but returns null outside the student dashboard (e.g. admin pages). */
export const useOptionalChat = () => useContext(ChatContext);
