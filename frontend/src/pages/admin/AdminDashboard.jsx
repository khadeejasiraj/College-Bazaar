import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Clock, BadgeCheck, Users, Ban, Boxes, Flag, CheckCircle2, Handshake, UserX, ArrowRight, UserCheck,
  UserPlus, PackagePlus, ShieldCheck, Activity, ChevronRight,
} from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import Skeleton from '../../components/common/Skeleton';
import Button from '../../components/common/Button';
import Avatar from '../../components/common/Avatar';
import EmptyState from '../../components/common/EmptyState';
import StudentDetailModal from '../../components/admin/StudentDetailModal';
import { ErrorAlert, StatCard } from '../../components/admin/AdminUI';
import { adminService } from '../../services/adminService';
import { getErrorMessage } from '../../services/api';
import { ACADEMIC_YEAR_LABELS, formatDateTime, timeAgo } from '../../utils/format';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const ACTIVITY = {
  USER_REGISTERED: [UserPlus, 'bg-brand-50 text-brand-700'],
  PRODUCT_LISTED: [PackagePlus, 'bg-indigo-50 text-indigo-700'],
  TRANSACTION_COMPLETED: [Handshake, 'bg-emerald-50 text-emerald-700'],
  REPORT_SUBMITTED: [Flag, 'bg-red-50 text-red-600'],
  ADMIN_ACTION: [ShieldCheck, 'bg-gray-100 text-gray-700'],
};

const sentence = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

export default function AdminDashboard() {
  useDocumentTitle('Admin dashboard');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    setError(null);
    adminService.dashboard().then((r) => setData(r.data)).catch((e) => setError(getErrorMessage(e)));
  }, [reload]);

  const s = data?.students;
  const p = data?.products;
  const r = data?.reports;
  const open = r ? r.PENDING + r.UNDER_REVIEW : undefined;
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Administrator" title="Admin dashboard" description="Students, listings, reports and recent activity across College Bazaar." />
      {error && <ErrorAlert error={error} onRetry={() => setReload((x) => x + 1)} />}

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">Students</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard testId="stat-total-users" label="Total registered students" value={s?.TOTAL} icon={Users} tone="bg-brand-50 text-brand-700" to="/admin/students" />
          <StatCard testId="stat-verified" label="Verified students" value={s?.APPROVED} icon={BadgeCheck} tone="bg-emerald-50 text-emerald-600" to="/admin/students?status=APPROVED" />
          <StatCard testId="stat-pending" label="Unverified (pending)" value={s?.PENDING} icon={Clock} tone="bg-amber-50 text-amber-600" to="/admin/verification" />
          <StatCard testId="stat-suspended" label="Suspended accounts" value={s?.SUSPENDED} icon={Ban} tone="bg-red-50 text-red-600" to="/admin/students?account=SUSPENDED" />
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">Marketplace &amp; trust</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard testId="stat-active-listings" label="Active listings" value={p?.ACTIVE} icon={Boxes} tone="bg-indigo-50 text-indigo-700" to="/admin/products?status=ACTIVE"
            hint={p ? `${p.TOTAL} listings in total` : undefined} />
          <StatCard testId="stat-open-reports" label="Open reports" value={open} icon={Flag} tone="bg-red-50 text-red-600" to="/admin/reports"
            hint={r ? `${r.OPEN_PRODUCT} about listings` : undefined} />
          <StatCard testId="stat-resolved-reports" label="Resolved reports" value={r?.RESOLVED} icon={CheckCircle2} tone="bg-emerald-50 text-emerald-600" to="/admin/reports?status=RESOLVED" />
          <StatCard testId="stat-completed-transactions" label="Completed transactions" value={data?.transactions?.COMPLETED} icon={Handshake} tone="bg-sky-50 text-sky-700" to="/admin/analytics" />
          <StatCard testId="stat-reported-users" label="Reported students" value={data?.reportedUsers} icon={UserX} tone="bg-amber-50 text-amber-600" to="/admin/reports?status=ALL&target=USER"
            hint="Ever named in a report" />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="card min-w-0">
          <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-ink">Awaiting verification</h2>
              <p className="text-sm text-muted">Oldest registrations first.</p>
            </div>
            <Button to="/admin/verification" variant="secondary" size="sm" rightIcon={ArrowRight}>View all</Button>
          </div>
          {!data ? (
            <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : data.recentPending.length === 0 ? (
            <div className="p-5"><EmptyState icon={UserCheck} title="All caught up!" description="There are no registrations waiting for review." className="border-0" /></div>
          ) : (
            <ul className="divide-y divide-line">
              {data.recentPending.map((st) => (
                <li key={st.id} className="flex items-center gap-3 px-5 py-3.5">
                  <Avatar src={st.profileImage} name={st.fullName} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{st.fullName}</p>
                    <p className="truncate text-xs text-muted">{st.email} · {st.department?.name} · {ACADEMIC_YEAR_LABELS[st.academicYear]}</p>
                  </div>
                  <span className="hidden text-xs text-muted sm:block">{timeAgo(st.createdAt)}</span>
                  <Button size="sm" variant="outline" onClick={() => setSelected(st.id)}>Review</Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card min-w-0">
          <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-ink">Recent activity</h2>
              <p className="text-sm text-muted">Latest registrations, listings, deals, reports and admin actions.</p>
            </div>
            <Button to="/admin/audit-logs" variant="secondary" size="sm" rightIcon={ArrowRight}>Audit logs</Button>
          </div>
          {!data ? (
            <div className="space-y-3 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : data.recentActivity.length === 0 ? (
            <div className="p-5"><EmptyState icon={Activity} title="No activity yet" description="Events appear here as students use the marketplace." className="border-0" /></div>
          ) : (
            <ul className="divide-y divide-line" data-testid="recent-activity">
              {data.recentActivity.map((a, i) => {
                const [Icon, tone] = ACTIVITY[a.kind] || ACTIVITY.ADMIN_ACTION;
                const inner = (
                  <>
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon className="h-4 w-4" aria-hidden /></span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm text-ink">{sentence(a.text)}</p>
                      <p className="text-xs text-muted"><time dateTime={a.at} title={formatDateTime(a.at)}>{timeAgo(a.at)}</time></p>
                    </div>
                    {a.link && <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />}
                  </>
                );
                return (
                  <li key={`${a.kind}-${a.at}-${i}`}>
                    {a.link ? (
                      <Link to={a.link} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-gray-50/70">{inner}</Link>
                    ) : (
                      <div className="flex items-center gap-3 px-5 py-3">{inner}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
      <StudentDetailModal studentId={selected} onClose={() => setSelected(null)} onChanged={() => setReload((x) => x + 1)} />
    </div>
  );
}
