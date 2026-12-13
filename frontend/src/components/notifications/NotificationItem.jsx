import { Link } from 'react-router-dom';
import { Bell, Check, Handshake, MessageCircle, Package, ShieldAlert, Sparkles, Star, Flag, X } from 'lucide-react';
import { notificationLink } from '../../services/engagementService';
import { timeAgo } from '../../utils/format';

const ICONS = {
  TRANSACTION: { icon: Handshake, cls: 'bg-brand-50 text-brand-700' },
  CHAT: { icon: MessageCircle, cls: 'bg-sky-50 text-sky-700' },
  PRODUCT: { icon: Package, cls: 'bg-amber-50 text-amber-700' },
  REVIEW: { icon: Star, cls: 'bg-yellow-50 text-yellow-700' },
  RECOMMENDATION: { icon: Sparkles, cls: 'bg-indigo-50 text-indigo-700' },
  ACCOUNT: { icon: ShieldAlert, cls: 'bg-red-50 text-red-600' },
  REPORT: { icon: Flag, cls: 'bg-emerald-50 text-emerald-700' },
};

export const CATEGORY_LABELS = {
  TRANSACTION: 'Deals', CHAT: 'Messages', PRODUCT: 'Listings', REVIEW: 'Reviews', RECOMMENDATION: 'For you', ACCOUNT: 'Account', REPORT: 'Reports',
};

/** One notification row. `compact` is used in the header dropdown. */
export default function NotificationItem({ n, onOpen, onMarkRead, onDismiss, compact = false }) {
  const meta = ICONS[n.category] || { icon: Bell, cls: 'bg-gray-100 text-gray-700' };
  const link = notificationLink(n);
  const body = (
    <>
      <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.cls}`}><meta.icon className="h-[18px] w-[18px]" aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2">
          <span className={`flex-1 text-sm ${n.isRead ? 'font-medium text-ink' : 'font-semibold text-ink'}`}>{n.title}</span>
          {!n.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600" aria-label="Unread" />}
        </span>
        <span className={`mt-0.5 block break-words text-sm text-muted ${compact ? 'line-clamp-2' : ''}`}>{n.message}</span>
        <span className="mt-1 block text-xs text-muted/80">{timeAgo(n.createdAt)}</span>
      </span>
    </>
  );
  return (
    <li data-testid="notification" data-read={n.isRead} className={`group relative flex gap-2 rounded-xl ${n.isRead ? '' : 'bg-brand-50/50'} ${compact ? 'p-2.5' : 'p-3 sm:p-4'}`}>
      {link ? (
        <Link to={link} onClick={() => onOpen?.(n)} className="flex min-w-0 flex-1 gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-brand-500">{body}</Link>
      ) : (
        <button type="button" onClick={() => onOpen?.(n)} className="flex min-w-0 flex-1 gap-3 text-left">{body}</button>
      )}
      {!compact && (
        <span className="flex shrink-0 flex-col gap-1 sm:flex-row sm:items-start">
          {!n.isRead && (
            <button type="button" onClick={() => onMarkRead(n)} className="rounded-lg p-1.5 text-muted hover:bg-white hover:text-brand-700" aria-label={`Mark “${n.title}” as read`} title="Mark as read">
              <Check className="h-4 w-4" />
            </button>
          )}
          <button type="button" onClick={() => onDismiss(n)} className="rounded-lg p-1.5 text-muted hover:bg-white hover:text-red-600" aria-label={`Dismiss “${n.title}”`} title="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </span>
      )}
    </li>
  );
}
