import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { House, Store, LayoutGrid, Search, PlusCircle, Package, Inbox, Send, History, UserRound, Settings, MessageCircle, Sparkles, Bell, Star, Flag } from 'lucide-react';
import AppShell from './AppShell';
import HeaderSearch from './HeaderSearch';
import { useAuth } from '../../context/AuthContext';
import { requestService } from '../../services/requestService';
import { ACADEMIC_YEAR_LABELS } from '../../utils/format';
import { ChatProvider, useChat } from '../../context/ChatContext';
import { NotificationProvider, useNotifications } from '../../context/NotificationContext';
import NotificationBell from '../notifications/NotificationBell';

export default function DashboardLayout() {
  const { user } = useAuth();
  return (
    <ChatProvider user={user}>
      <NotificationProvider>
        <StudentShell user={user} />
      </NotificationProvider>
    </ChatProvider>
  );
}

function StudentShell({ user }) {
  const location = useLocation();
  const { unread, requestVersion } = useChat();
  const { unreadCount } = useNotifications();
  const [pending, setPending] = useState(0);

  // Pending incoming requests badge: refreshed on navigation and live when a request changes (Socket.IO).
  useEffect(() => {
    let alive = true;
    requestService.summary().then((r) => alive && setPending(r.data.summary.incomingPending)).catch(() => {});
    return () => { alive = false; };
  }, [location.pathname, requestVersion]);

  const nav = [
    { to: '/dashboard', label: 'Home', icon: House, end: true },
    { divider: 'Marketplace' },
    { to: '/marketplace', label: 'Marketplace', icon: Store, end: true },
    { to: '/marketplace/browse', label: 'Browse Products', icon: Search },
    { to: '/marketplace/categories', label: 'Categories', icon: LayoutGrid },
    { to: '/marketplace/recommended', label: 'Recommended For You', icon: Sparkles },
    { to: '/messages', label: 'Messages', icon: MessageCircle, count: unread.unreadConversations, countLabel: 'unread conversations' },
    { divider: 'Selling' },
    { to: '/my-listings', label: 'My Listings', icon: Package },
    { to: '/products/new', label: 'Add Product', icon: PlusCircle },
    { to: '/requests/incoming', label: 'Incoming Requests', icon: Inbox, count: pending },
    { divider: 'Buying' },
    { to: '/requests/mine', label: 'My Requests', icon: Send },
    { to: '/transactions', label: 'Transaction History', icon: History },
    { to: '/reviews', label: 'My Reviews', icon: Star },
    { divider: 'Account' },
    { to: '/notifications', label: 'Notifications', icon: Bell, count: unreadCount, countLabel: 'unread notifications' },
    { to: '/reports', label: 'My Reports', icon: Flag },
    { to: '/profile', label: 'My Profile', icon: UserRound },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];
  return (
    <AppShell nav={nav} home="/dashboard" headerContent={<HeaderSearch />} headerActions={<NotificationBell />}
      roleLabel={user?.academicYear ? `${ACADEMIC_YEAR_LABELS[user.academicYear]} · Student` : 'Student'} />
  );
}
