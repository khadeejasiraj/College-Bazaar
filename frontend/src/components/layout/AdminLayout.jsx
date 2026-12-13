import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { LayoutDashboard, UserCheck, Users, Boxes, Flag, MessageSquareQuote, BarChart3, ScrollText, Settings } from 'lucide-react';
import AppShell from './AppShell';
import { adminService } from '../../services/adminService';

export default function AdminLayout() {
  const location = useLocation();
  const [openReports, setOpenReports] = useState(0);

  // Refresh the open-report badge on every navigation (failures keep the last value).
  useEffect(() => {
    let alive = true;
    adminService
      .dashboard()
      .then((r) => alive && setOpenReports((r.data.reports?.PENDING || 0) + (r.data.reports?.UNDER_REVIEW || 0)))
      .catch(() => {});
    return () => { alive = false; };
  }, [location.pathname]);

  const nav = useMemo(() => [
    { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/admin/verification', label: 'Verification', icon: UserCheck },
    { to: '/admin/students', label: 'Students', icon: Users },
    { to: '/admin/products', label: 'Products', icon: Boxes },
    { to: '/admin/reports', label: 'Reports', icon: Flag, count: openReports, countLabel: 'open reports' },
    { to: '/admin/reviews', label: 'Reviews', icon: MessageSquareQuote },
    { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
    { to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText },
    { divider: 'System' },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ], [openReports]);

  return <AppShell nav={nav} home="/admin" roleLabel="Administrator" />;
}
