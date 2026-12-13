import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Bell, BellOff, ChevronRight, Loader2, MoreVertical, Package, Trash2, UserRound } from 'lucide-react';
import Avatar from '../common/Avatar';
import Skeleton from '../common/Skeleton';
import ConfirmDialog from '../common/ConfirmDialog';
import MessageBubble from './MessageBubble';
import MessageInput from './MessageInput';
import TypingIndicator from './TypingIndicator';
import { PresenceDot } from './ConversationCard';
import { assetUrl } from '../../services/api';
import {
  ACADEMIC_YEAR_LABELS, REQUEST_STATUS_LABELS, REQUEST_TYPE_LABELS, STATUS_LABELS,
  formatDayLabel, isSameDay, priceLabel, timeAgo,
} from '../../utils/format';

const REQUEST_TONE = {
  PENDING: 'bg-amber-50 text-amber-800 ring-amber-200',
  ACCEPTED: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  COMPLETED: 'bg-brand-50 text-brand-800 ring-brand-200',
  REJECTED: 'bg-gray-100 text-gray-700 ring-gray-200',
  CANCELLED: 'bg-gray-100 text-gray-700 ring-gray-200',
};

/** Product + Module 4 request context shown above the messages. */
function ContextBar({ conversation: c }) {
  const p = c.product;
  const req = c.request;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-gray-50/80 px-4 py-2.5">
      {p ? (
        <Link to={`/products/${p.id}`} className="group flex min-w-0 flex-1 items-center gap-3">
          {p.primaryImage ? (
            <img src={assetUrl(p.primaryImage)} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover ring-1 ring-line" />
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><Package className="h-5 w-5" aria-hidden /></span>
          )}
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-ink group-hover:text-brand-700">{p.title}</span>
            <span className="block text-xs text-muted">
              {priceLabel(p)}{p.status !== 'ACTIVE' && ` · ${STATUS_LABELS[p.status]}`}
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
        </Link>
      ) : (
        <p className="flex-1 text-sm text-muted">“{c.productTitle}” (listing removed)</p>
      )}
      {req && (
        <Link
          to={`/requests/${req.id}`}
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 hover:brightness-95 ${REQUEST_TONE[req.status]}`}
        >
          {REQUEST_TYPE_LABELS[req.requestType]} request · {REQUEST_STATUS_LABELS[req.status]}
        </Link>
      )}
    </div>
  );
}

function Menu({ conversation, onMute, onHide }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const item = 'flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-gray-50';
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="rounded-lg p-2 text-muted hover:bg-gray-100 hover:text-ink" aria-label="Conversation options" aria-expanded={open}>
        <MoreVertical className="h-5 w-5" />
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-1 w-52 overflow-hidden rounded-xl bg-white py-1 shadow-pop ring-1 ring-line" role="menu">
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onMute(!conversation.isMuted); }}>
            {conversation.isMuted ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            {conversation.isMuted ? 'Unmute conversation' : 'Mute conversation'}
          </button>
          {conversation.product && (
            <Link role="menuitem" to={`/products/${conversation.product.id}`} className={item}><Package className="h-4 w-4" /> View product</Link>
          )}
          <button type="button" role="menuitem" className={`${item} text-red-600`} onClick={() => { setOpen(false); onHide(); }}>
            <Trash2 className="h-4 w-4" /> Delete conversation
          </button>
        </div>
      )}
    </div>
  );
}

/** Main chat panel: header, context bar, message history with date separators, typing indicator, input. */
export default function ChatWindow({ userId, state, presence, onBack, onMute, onHide, onError }) {
  const { conversation: c, messages, hasMore, loading, loadingOlder, error, typing, otherLastReadAt, loadOlder, send, retry, sendTyping } = state;
  const scroller = useRef(null);
  const stickToBottom = useRef(true);
  const prevHeight = useRef(null);
  const [confirmHide, setConfirmHide] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  // Keep the view pinned to the newest message unless the user scrolled up; keep position when older pages load.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (prevHeight.current !== null) {
      el.scrollTop = el.scrollHeight - prevHeight.current;
      prevHeight.current = null;
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, typing, loading]);

  const onScroll = () => {
    const el = scroller.current;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (el.scrollTop < 60 && hasMore && !loadingOlder) {
      prevHeight.current = el.scrollHeight;
      loadOlder().catch(() => { prevHeight.current = null; });
    }
  };

  const handleSend = async (text) => {
    stickToBottom.current = true;
    const err = await send(text);
    if (err) onError(err);
  };

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="text-sm text-red-600">{error}</p>
        <button type="button" onClick={onBack} className="text-sm font-semibold text-brand-700 hover:underline">Back to conversations</button>
      </div>
    );
  }

  const other = c?.otherParticipant;
  const statusOf = (m) => {
    if (m.senderId !== userId) return undefined;
    if (m.failed) return 'failed';
    if (m.pending) return 'sending';
    return otherLastReadAt && new Date(m.createdAt) <= new Date(otherLastReadAt) ? 'seen' : 'sent';
  };

  return (
    <section className="flex h-full min-h-0 flex-col" aria-label={other ? `Chat with ${other.fullName}` : 'Chat'}>
      <header className="flex items-center gap-3 border-b border-line px-3 py-3 sm:px-4">
        <button type="button" onClick={onBack} className="rounded-lg p-2 text-ink hover:bg-gray-100 lg:hidden" aria-label="Back to conversations">
          <ArrowLeft className="h-5 w-5" />
        </button>
        {loading || !c ? (
          <div className="flex flex-1 items-center gap-3"><Skeleton className="h-10 w-10 rounded-full" /><Skeleton className="h-4 w-40" /></div>
        ) : (
          <>
            <button type="button" onClick={() => setShowProfile((s) => !s)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={showProfile} aria-label={`About ${other?.fullName}`}>
              <span className="relative">
                <Avatar src={other?.profileImage} name={other?.fullName} />
                <PresenceDot online={presence.online} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink" data-testid="chat-partner-name">{other?.fullName}</span>
                <span className="block truncate text-xs text-muted">
                  {typing ? <span className="text-brand-600">typing…</span>
                    : presence.online ? 'Online'
                    : presence.lastSeenAt ? `Last seen ${timeAgo(presence.lastSeenAt)}` : 'Offline'}
                  {c.isMuted && ' · Muted'}
                </span>
              </span>
            </button>
            <Menu conversation={c} onMute={onMute} onHide={() => setConfirmHide(true)} />
          </>
        )}
      </header>
      {showProfile && other && (
        <div className="flex items-center gap-3 border-b border-line bg-white px-4 py-3 text-sm">
          <UserRound className="h-4 w-4 text-brand-600" aria-hidden />
          <p className="text-muted">
            <span className="font-semibold text-ink">{other.fullName}</span>
            {other.department && ` · ${other.department}`}
            {other.academicYear && ` · ${ACADEMIC_YEAR_LABELS[other.academicYear]}`}
            {' · '}Verified student
          </p>
          <Link to={`/users/${other.id}`} className="ml-auto shrink-0 text-xs font-semibold text-brand-700 hover:text-brand-800">Profile &amp; reviews</Link>
        </div>
      )}
      {c && <ContextBar conversation={c} />}

      <div ref={scroller} onScroll={onScroll} className="min-h-0 flex-1 space-y-1.5 overflow-y-auto bg-[#f7f6fb] px-3 py-4 sm:px-5" data-testid="message-list" aria-live="polite">
        {loading && (
          <div className="space-y-3">
            <Skeleton className="h-10 w-2/3" /><Skeleton className="ml-auto h-10 w-1/2" /><Skeleton className="h-10 w-3/5" />
          </div>
        )}
        {!loading && hasMore && (
          <div className="flex justify-center py-1">
            {loadingOlder ? <Loader2 className="h-4 w-4 animate-spin text-muted" aria-label="Loading older messages" />
              : <button type="button" onClick={() => { prevHeight.current = scroller.current.scrollHeight; loadOlder(); }} className="text-xs font-semibold text-brand-700 hover:underline">Load older messages</button>}
          </div>
        )}
        {!loading && !messages.length && (
          <div className="mx-auto mt-10 max-w-xs text-center text-sm text-muted">
            <p className="font-semibold text-ink">Start the conversation</p>
            <p className="mt-1">Ask about the item, agree on a price or plan the handover. Keep payments in person — College Bazaar never asks for money online.</p>
          </div>
        )}
        {messages.map((m, i) => {
          const showDate = i === 0 || !isSameDay(messages[i - 1].createdAt, m.createdAt);
          return (
            <Fragment key={m.id}>
              {showDate && (
                <div className="flex justify-center py-2" role="separator">
                  <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-muted shadow-sm ring-1 ring-line">{formatDayLabel(m.createdAt)}</span>
                </div>
              )}
              <MessageBubble message={m} mine={m.senderId === userId} status={statusOf(m)} onRetry={() => retry(m).then((e) => e && onError(e))} />
            </Fragment>
          );
        })}
        {typing && <TypingIndicator name={other?.fullName} />}
      </div>

      {c && (
        <MessageInput
          onSend={handleSend}
          onTyping={sendTyping}
          disabled={!c.canSend}
          disabledReason="This student's account is no longer active, so you can't send new messages."
        />
      )}
      <ConfirmDialog
        open={confirmHide}
        title="Delete this conversation?"
        message="It will be removed from your list. The other student keeps their copy, and it comes back if they send a new message."
        confirmLabel="Delete"
        tone="danger"
        onConfirm={() => { setConfirmHide(false); onHide(); }}
        onCancel={() => setConfirmHide(false)}
      />
    </section>
  );
}
