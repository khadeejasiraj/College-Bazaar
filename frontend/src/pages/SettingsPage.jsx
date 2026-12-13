import { ShieldCheck, Mail, CalendarDays, UserRound } from 'lucide-react';
import PageHeader from '../components/common/PageHeader';
import ChangePasswordForm from '../components/auth/ChangePasswordForm';
import NotificationPreferences from '../components/notifications/NotificationPreferences';
import Badge from '../components/common/Badge';
import { useAuth } from '../context/AuthContext';
import { VERIFICATION_LABELS, formatDate } from '../utils/format';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function SettingsPage({ admin = false }) {
  useDocumentTitle('Settings');
  const { user } = useAuth();
  return (
    <div className={admin ? '' : 'mx-auto max-w-3xl'}>
      {!admin && <PageHeader title="Settings" description="Manage your password, notifications and account security." />}
      <div className="space-y-6">
        <section className="card p-6">
          <h2 className="text-base font-semibold text-ink">Change password</h2>
          <p className="mt-0.5 text-sm text-muted">After changing your password, you'll stay signed in here and all other devices will be signed out.</p>
          <div className="mt-5 max-w-md"><ChangePasswordForm /></div>
        </section>
        {!admin && <NotificationPreferences />}
        {!admin && (
          <section className="card p-6">
            <h2 className="text-base font-semibold text-ink">Account</h2>
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div className="flex items-center gap-3"><Mail className="h-4 w-4 text-muted" /><div><dt className="text-xs text-muted">Email</dt><dd className="font-medium text-ink">{user.email}</dd></div></div>
              <div className="flex items-center gap-3"><UserRound className="h-4 w-4 text-muted" /><div><dt className="text-xs text-muted">Role</dt><dd className="font-medium text-ink">Student</dd></div></div>
              <div className="flex items-center gap-3"><ShieldCheck className="h-4 w-4 text-muted" /><div><dt className="text-xs text-muted">Verification</dt><dd><Badge tone="green">{VERIFICATION_LABELS[user.verificationStatus]}</Badge></dd></div></div>
              <div className="flex items-center gap-3"><CalendarDays className="h-4 w-4 text-muted" /><div><dt className="text-xs text-muted">Registered</dt><dd className="font-medium text-ink">{formatDate(user.createdAt)}</dd></div></div>
            </dl>
          </section>
        )}
      </div>
    </div>
  );
}
