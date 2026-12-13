import { Suspense, useEffect, useState } from 'react';
import { PageLoader } from '../common/Spinner';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import Logo from '../common/Logo';
import Avatar from '../common/Avatar';
import ConfirmDialog from '../common/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

/** Authenticated layout: sidebar (drawer on mobile) + top bar + content. */
export default function AppShell({ nav, home, roleLabel, headerContent, headerActions }) {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  const doLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      toast.success('You have been logged out.');
      navigate(user?.role === 'ADMIN' ? '/admin/login' : '/login', { replace: true });
    } catch {
      toast.error('Logout failed. Please try again.');
    } finally {
      setLoggingOut(false);
      setConfirmLogout(false);
    }
  };

  const Sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5">
        <Logo to={home} />
        <button className="rounded-lg p-1.5 text-muted hover:bg-gray-100 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <X className="h-5 w-5" />
        </button>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Sidebar">
        {nav.map((item) =>
          item.divider ? (
            <p key={item.divider} className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted/80">{item.divider}</p>
          ) : (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/25' : 'text-muted hover:bg-brand-50 hover:text-brand-700'
                }`
              }
            >
              <item.icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
              <span className="flex-1 truncate">{item.label}</span>
              {item.tag && <span className="rounded-md bg-amber-100 px-1.5 py-px text-[10px] font-semibold text-amber-800 group-[.active]:bg-white/20">{item.tag}</span>}
              {item.count > 0 && <span className="min-w-5 rounded-full bg-red-500 px-1.5 py-px text-center text-[11px] font-bold text-white" aria-label={`${item.count} ${item.countLabel || "pending"}`}>{item.count > 99 ? '99+' : item.count}</span>}
            </NavLink>
          ),
        )}
      </nav>
      <div className="border-t border-line p-3">
        <button onClick={() => setConfirmLogout(true)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted transition-colors hover:bg-red-50 hover:text-red-600">
          <LogOut className="h-[18px] w-[18px]" /> Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-white lg:block">{Sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-ink/40" onClick={() => setOpen(false)} aria-hidden />
          <aside className="relative h-full w-72 max-w-[85vw] animate-pop-in bg-white shadow-pop">{Sidebar}</aside>
        </div>
      )}
      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white/85 px-4 backdrop-blur-md sm:px-6">
        <button className="-ml-1 rounded-lg p-2 text-ink hover:bg-gray-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
        <div className="lg:hidden"><Logo to={home} compact /></div>
        <div className="flex min-w-0 flex-1 justify-center px-2">{headerContent}</div>
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          {headerActions}
          <div className="hidden min-w-0 text-right sm:block">
            <p className="truncate text-sm font-semibold text-ink">{user?.fullName}</p>
            <p className="truncate text-xs text-muted">{roleLabel}</p>
          </div>
          <Avatar src={user?.profileImage} name={user?.fullName} />
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <Suspense fallback={<PageLoader />}><Outlet /></Suspense>
      </main>
      <ConfirmDialog
        open={confirmLogout}
        title="Log out?"
        message="You will need to sign in again to access your account."
        confirmLabel="Log out"
        loading={loggingOut}
        onConfirm={doLogout}
        onCancel={() => setConfirmLogout(false)}
      />
    </div>
  );
}
