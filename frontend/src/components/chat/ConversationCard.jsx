import { BellOff } from 'lucide-react';
import Avatar from '../common/Avatar';
import { formatChatListTime } from '../../utils/format';

export function PresenceDot({ online, className = '' }) {
  return (
    <span
      className={`absolute bottom-0 right-0 block h-3 w-3 rounded-full ring-2 ring-white ${online ? 'bg-emerald-500' : 'bg-gray-300'} ${className}`}
      aria-label={online ? 'Online' : 'Offline'}
    />
  );
}

export default function ConversationCard({ conversation: c, active, online, onClick }) {
  const other = c.otherParticipant;
  const last = c.lastMessage;
  const preview = !last ? 'No messages yet — say hello!' : `${last.fromMe ? 'You: ' : ''}${last.content}`;
  const unread = c.unreadCount > 0;
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="conversation-card"
      aria-current={active ? 'true' : undefined}
      className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors ${
        active ? 'bg-brand-50 ring-1 ring-brand-200' : 'hover:bg-gray-50'
      }`}
    >
      <div className="relative">
        <Avatar src={other?.profileImage} name={other?.fullName} size="md" />
        <PresenceDot online={online} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className={`truncate text-sm ${unread ? 'font-bold text-ink' : 'font-semibold text-ink'}`}>{other?.fullName || 'Student'}</p>
          <span className={`shrink-0 text-[11px] ${unread ? 'font-semibold text-brand-600' : 'text-muted'}`}>
            {formatChatListTime(c.lastMessageAt || c.createdAt)}
          </span>
        </div>
        <p className="truncate text-xs font-medium text-brand-700">{c.productTitle}</p>
        <div className="flex items-center justify-between gap-2">
          <p className={`truncate text-xs ${unread ? 'font-semibold text-ink' : 'text-muted'}`}>{preview}</p>
          <span className="flex shrink-0 items-center gap-1">
            {c.isMuted && <BellOff className="h-3.5 w-3.5 text-muted" aria-label="Muted" />}
            {unread && (
              <span className="min-w-5 rounded-full bg-brand-600 px-1.5 py-px text-center text-[11px] font-bold text-white" aria-label={`${c.unreadCount} unread`}>
                {c.unreadCount > 99 ? '99+' : c.unreadCount}
              </span>
            )}
          </span>
        </div>
      </div>
    </button>
  );
}
