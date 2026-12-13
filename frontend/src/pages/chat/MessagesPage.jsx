import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import ChatSidebar from '../../components/chat/ChatSidebar';
import ChatWindow from '../../components/chat/ChatWindow';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useToast } from '../../context/ToastContext';
import { useConversation } from '../../hooks/useConversation';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { chatService } from '../../services/chatService';
import { getErrorMessage } from '../../services/api';

/** Module 5 — Messages: conversation list (left) + chat window (right). On phones one panel at a time. */
export default function MessagesPage() {
  useDocumentTitle('Messages');
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const chat = useChat();
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const reqId = useRef(0);

  const loadList = useCallback(async (q = search) => {
    const mine = ++reqId.current;
    try {
      const r = await chatService.list({ search: q || undefined, limit: 50 });
      if (mine === reqId.current) { setConversations(r.data.conversations); setError(null); }
    } catch (err) {
      if (mine === reqId.current) setError(getErrorMessage(err, 'Could not load conversations.'));
    } finally {
      if (mine === reqId.current) setLoading(false);
    }
  }, [search]);

  // Debounced search.
  useEffect(() => {
    const t = setTimeout(() => loadList(search), search ? 250 : 0);
    return () => clearTimeout(t);
  }, [search, loadList]);

  // Tell the chat context which conversation is open (no toasts for it).
  useEffect(() => {
    chat.setActiveConversation(id || null);
    return () => chat.setActiveConversation(null);
  }, [id, chat]);

  // Live list updates: new message → move conversation to top with the new preview/unread count.
  useEffect(() => {
    const s = chat.socket();
    const onMessage = ({ message, conversationId }) => {
      setConversations((cur) => {
        const i = cur.findIndex((c) => c.id === conversationId);
        if (i === -1) { loadList(); return cur; }
        const c = cur[i];
        const fromMe = message.senderId === user.id;
        const updated = {
          ...c,
          lastMessage: { ...message, fromMe },
          lastMessageAt: message.createdAt,
          unreadCount: fromMe || conversationId === id || message.messageType !== 'TEXT' ? c.unreadCount : c.unreadCount + 1,
        };
        return [updated, ...cur.slice(0, i), ...cur.slice(i + 1)];
      });
    };
    const onRead = ({ conversationId }) => setConversations((cur) => cur.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c)));
    const onConnect = () => loadList();
    s.on('receive_message', onMessage);
    s.on('conversation_read', onRead);
    s.on('connect', onConnect);
    return () => {
      s.off('receive_message', onMessage);
      s.off('conversation_read', onRead);
      s.off('connect', onConnect);
    };
  }, [chat, user.id, id, loadList]);

  const showList = !id;
  return (
    <div className="-mx-4 -my-6 h-[calc(100dvh-4rem)] sm:-mx-6 sm:-my-8 lg:mx-0 lg:my-0 lg:h-[calc(100dvh-8rem)]">
      <div className="flex h-full overflow-hidden bg-white lg:rounded-2xl lg:shadow-card lg:ring-1 lg:ring-line">
        <div className={`${showList ? 'flex' : 'hidden'} w-full flex-col border-line lg:flex lg:w-[340px] lg:shrink-0 lg:border-r`}>
          <ChatSidebar
            conversations={conversations}
            loading={loading}
            error={error}
            search={search}
            onSearch={setSearch}
            activeId={id}
            onOpen={(cid) => navigate(`/messages/${cid}`)}
            presenceOf={chat.presenceOf}
            connected={chat.connected}
          />
        </div>
        <div className={`${showList ? 'hidden' : 'flex'} min-w-0 flex-1 flex-col lg:flex`}>
          {id ? (
            <OpenConversation
              key={id}
              id={id}
              userId={user.id}
              onBack={() => navigate('/messages')}
              onActivity={() => { chat.refreshUnread(); setConversations((cur) => cur.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c))); }}
              onChanged={(patch) => setConversations((cur) => cur.map((c) => (c.id === id ? { ...c, ...patch } : c)))}
              onHidden={() => { setConversations((cur) => cur.filter((c) => c.id !== id)); navigate('/messages'); }}
              presenceOf={chat.presenceOf}
              toast={toast}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center bg-[#f7f6fb] p-8 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-card"><MessageCircle className="h-8 w-8" aria-hidden /></div>
              <h2 className="text-lg font-semibold text-ink">Your messages</h2>
              <p className="mt-1 max-w-sm text-sm text-muted">Pick a conversation to read it, or open a product and use “Contact Seller” to start a new one.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function OpenConversation({ id, userId, onBack, onActivity, onChanged, onHidden, presenceOf, toast }) {
  const state = useConversation(id, userId, { onActivity });
  const c = state.conversation;
  const mute = async (muted) => {
    try {
      await chatService.mute(id, muted);
      state.setConversation((cur) => ({ ...cur, isMuted: muted }));
      onChanged({ isMuted: muted });
      toast.success(muted ? 'Conversation muted.' : 'Conversation unmuted.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };
  const hide = async () => {
    try {
      await chatService.hide(id);
      toast.success('Conversation deleted from your list.');
      onHidden();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };
  return (
    <ChatWindow
      userId={userId}
      state={state}
      presence={c ? presenceOf(c.otherParticipant) : { online: false }}
      onBack={onBack}
      onMute={mute}
      onHide={hide}
      onError={(m) => toast.error(m)}
    />
  );
}
