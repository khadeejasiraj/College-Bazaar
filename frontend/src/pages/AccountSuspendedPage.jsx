import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, RefreshCw, LogOut } from 'lucide-react';
import Logo from '../components/common/Logo';
import Button from '../components/common/Button';
import { homePathFor, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../services/api';
import { formatDateTime } from '../utils/format';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

/** Module 7: the only page a suspended student can open. Every API call is refused server-side. */
export default function AccountSuspendedPage() {
  useDocumentTitle('Account suspended');
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [checking, setChecking] = useState(false);

  const check = async () => {
    setChecking(true);
    try {
      const u = await refreshUser();
      if (u.accountStatus === 'ACTIVE') {
        toast.success('Your account is active again. Welcome back!');
        navigate(homePathFor(u), { replace: true });
      } else toast.info('Your account is still suspended.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setChecking(false);
    }
  };
  const doLogout = async () => {
    await logout().catch(() => {});
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="container-page flex h-16 items-center justify-between">
        <Logo />
        <Button variant="ghost" size="sm" leftIcon={LogOut} onClick={doLogout}>Log out</Button>
      </header>
      <main className="container-page flex flex-1 items-center justify-center py-10">
        <div className="card w-full max-w-lg p-6 text-center sm:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h1 className="mt-5 text-2xl font-bold text-ink">Your account is suspended</h1>
          <p className="mt-2 text-sm text-muted">
            Hi {user?.fullName?.split(' ')[0]}, an administrator has suspended your College Bazaar account. While it is suspended you cannot
            browse, list products, send requests or chat. Your listings are hidden and your data is kept.
          </p>
          {user?.suspensionReason && (
            <div className="mt-5 rounded-xl border border-red-100 bg-red-50 p-4 text-left">
              <p className="text-xs font-semibold uppercase tracking-wide text-red-700">Reason given</p>
              <p className="mt-1 text-sm text-red-900" data-testid="suspension-reason">{user.suspensionReason}</p>
              {user.suspendedAt && <p className="mt-2 text-xs text-red-700/80">Suspended on {formatDateTime(user.suspendedAt)}</p>}
            </div>
          )}
          <p className="mt-5 text-sm text-muted">If you think this is a mistake, contact your college's College Bazaar administrator.</p>
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            <Button leftIcon={RefreshCw} loading={checking} onClick={check}>Check status</Button>
            <Button variant="outline" leftIcon={LogOut} onClick={doLogout}>Log out</Button>
          </div>
        </div>
      </main>
    </div>
  );
}
