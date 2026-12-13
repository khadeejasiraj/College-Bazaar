import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getSocket } from '../services/socket';
import { notificationService, notificationLink } from '../services/engagementService';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const NotificationContext = createContext(null);

/**
 * Module 8: live unread count + "something changed" version for the student area.
 * Notifications are stored on the server first; Socket.IO only tells this tab
 * about them (`notification_new`, `notifications_updated`). Also reacts to
 * Module 7 suspensions pushed over the same socket.
 */
export function NotificationProvider({ children }) {
  const { refreshUser } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);
  const [version, setVersion] = useState(0);

  const refresh = useCallback(() => {
    notificationService.unreadCount().then((r) => setUnreadCount(r.data.unreadCount)).catch(() => {});
  }, []);

  useEffect(() => { refresh(); }, [refresh, location.pathname]);

  useEffect(() => {
    const s = getSocket();
    const onNew = ({ notification, unreadCount: n }) => {
      setUnreadCount(n);
      setVersion((v) => v + 1);
      // Chat already shows its own toast; don't toast about the page you are looking at.
      const link = notificationLink(notification);
      if (notification.type !== 'NEW_MESSAGE' && link !== window.location.pathname && document.visibilityState === 'visible') {
        toast.info(notification.title);
      }
    };
    const onUpdated = ({ unreadCount: n }) => { setUnreadCount(n); setVersion((v) => v + 1); };
    // Module 7: the server closes the socket of a suspended account; reload the user so the guard shows why.
    const onSuspended = () => { refreshUser().catch(() => {}); };
    const onConnectError = (err) => { if (['ACCOUNT_SUSPENDED', 'ACCOUNT_PENDING'].includes(err?.data?.code)) onSuspended(); };
    const onConnect = () => refresh(); // catch up on anything missed while offline
    s.on('notification_new', onNew);
    s.on('notifications_updated', onUpdated);
    s.on('account_suspended', onSuspended);
    s.on('connect_error', onConnectError);
    s.on('connect', onConnect);
    return () => {
      s.off('notification_new', onNew);
      s.off('notifications_updated', onUpdated);
      s.off('account_suspended', onSuspended);
      s.off('connect_error', onConnectError);
      s.off('connect', onConnect);
    };
  }, [refresh, refreshUser, toast]);

  const value = useMemo(() => ({ unreadCount, version, refresh, setUnreadCount }), [unreadCount, version, refresh]);
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export const useNotifications = () => {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider');
  return ctx;
};
