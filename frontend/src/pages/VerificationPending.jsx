import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, XCircle, RefreshCw, LogOut, MailCheck, ShieldCheck, Store } from 'lucide-react';
import Logo from '../components/common/Logo';
import Button from '../components/common/Button';
import { homePathFor, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../services/api';
import { formatDate } from '../utils/format';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

/** Shown to students whose account is PENDING or REJECTED. */
export default function VerificationPending() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [checking, setChecking] = useState(false);
  const rejected = user?.verificationStatus === 'REJECTED';
  useDocumentTitle(rejected ? 'Registration not approved' : 'Verification pending');

  const check = async () => {
    setChecking(true);
    try {
      const u = await refreshUser();
      if (u.verificationStatus === 'APPROVED') {
        toast.success('Your account has been approved. Welcome to College Bazaar!');
        navigate(homePathFor(u), { replace: true });
      } else toast.info(u.verificationStatus === 'REJECTED' ? 'Your registration was not approved.' : 'Still pending — please check back later.');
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

  const steps = [
    { icon: MailCheck, label: 'Registered with college email', done: true },
    { icon: ShieldCheck, label: 'Admin verification', done: false, current: !rejected },
    { icon: Store, label: 'Access the marketplace', done: false },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="container-page flex h-16 items-center justify-between">
        <Logo />
        <Button variant="ghost" size="sm" leftIcon={LogOut} onClick={doLogout}>Log out</Button>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="card w-full max-w-lg p-7 text-center sm:p-10">
          <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ${rejected ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'}`}>
            {rejected ? <XCircle className="h-8 w-8" /> : <Clock className="h-8 w-8" />}
          </div>
          <h1 className="mt-5 text-2xl font-bold text-ink">{rejected ? 'Registration not approved' : 'Verification pending'}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {rejected
              ? 'Sorry, an administrator could not verify your student account, so you cannot access the marketplace.'
              : <>Thanks for registering, <b className="text-ink">{user?.fullName?.split(' ')[0]}</b>! An administrator is reviewing your account. You'll get access to the marketplace as soon as it's approved.</>}
          </p>

          {rejected && (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-left text-sm">
              <p className="font-semibold text-red-800">Reason</p>
              <p className="mt-1 text-red-700">{user?.rejectionReason || 'No reason was provided.'}</p>
              <p className="mt-3 text-xs text-red-700/80">If you believe this is a mistake, please contact the College Bazaar administrator.</p>
            </div>
          )}

          {!rejected && (
            <ol className="mt-7 space-y-3 text-left">
              {steps.map((s) => (
                <li key={s.label} className={`flex items-center gap-3 rounded-xl border p-3 text-sm ${s.current ? 'border-amber-200 bg-amber-50/60' : 'border-line'}`}>
                  <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${s.done ? 'bg-emerald-100 text-emerald-700' : s.current ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-muted'}`}><s.icon className="h-4 w-4" /></span>
                  <span className={`flex-1 ${s.done || s.current ? 'font-medium text-ink' : 'text-muted'}`}>{s.label}</span>
                  <span className="text-xs font-medium text-muted">{s.done ? 'Done' : s.current ? 'In review' : 'Next'}</span>
                </li>
              ))}
            </ol>
          )}

          <dl className="mt-6 grid grid-cols-2 gap-3 rounded-xl bg-gray-50 p-4 text-left text-xs">
            <div className="min-w-0"><dt className="text-muted">Email</dt><dd className="truncate font-medium text-ink">{user?.email}</dd></div>
            <div><dt className="text-muted">Registered</dt><dd className="font-medium text-ink">{formatDate(user?.createdAt)}</dd></div>
          </dl>

          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            {!rejected && <Button leftIcon={RefreshCw} onClick={check} loading={checking}>Check status</Button>}
            <Button variant="outline" leftIcon={LogOut} onClick={doLogout}>Log out</Button>
          </div>
        </div>
      </main>
    </div>
  );
}
