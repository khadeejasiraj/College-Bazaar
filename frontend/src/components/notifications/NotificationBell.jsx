import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellOff } from 'lucide-react';
import Spinner from '../common/Spinner';
import NotificationItem from './NotificationItem';
import { useNotifications } from '../../context/NotificationContext';
import { notificationService } from '../../services/engagementService';

/** Header bell: live unread badge + the five latest notifications. */
export default function NotificationBell() {
  const { unreadCount, version, setUnreadCount } = useNotifications();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const [error, setError] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setError(false);
    notificationService.list({ limit: 5 }).then((r) => setItems(r.data.notifications)).catch(() => setError(true));
    const onDoc = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open, version]);

  const openItem = (n) => {
    setOpen(false);
    if (!n.isRead) notificationService.markRead(n.id).then(() => setUnreadCount((c) => Math.max(0, c - 1))).catch(() => {});
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-xl p-2 text-muted transition-colors hover:bg-brand-50 hover:text-brand-700"
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-expanded={open}
        data-testid="notification-bell"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[10px] font-bold leading-[18px] text-white" data-testid="notification-badge">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed inset-x-3 top-16 z-40 animate-pop-in rounded-2xl border border-line bg-white shadow-pop sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96" role="dialog" aria-label="Latest notifications">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-ink">Notifications</p>
            <Link to="/notifications" onClick={() => setOpen(false)} className="text-xs font-semibold text-brand-700 hover:text-brand-800">View all</Link>
          </div>
          <div className="max-h-[60vh] overflow-y-auto p-2">
            {error ? (
              <p className="p-4 text-center text-sm text-muted">Could not load notifications.</p>
            ) : !items ? (
              <div className="flex justify-center p-6"><Spinner /></div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center gap-2 p-6 text-center text-sm text-muted"><BellOff className="h-6 w-6" />You have no notifications yet.</div>
            ) : (
              <ul className="space-y-1">{items.map((n) => <NotificationItem key={n.id} n={n} compact onOpen={openItem} />)}</ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
