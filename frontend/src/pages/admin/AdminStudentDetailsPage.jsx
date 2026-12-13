import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft, Ban, Building2, CalendarDays, GraduationCap, ImageOff, LogIn, Mail, Phone, RotateCcw, ShieldCheck,
  UserX, Package, Handshake, Star, Flag, ArrowRight, UserCheck,
} from 'lucide-react';
import Avatar from '../../components/common/Avatar';
import Button from '../../components/common/Button';
import Alert from '../../components/common/Alert';
import Badge from '../../components/common/Badge';
import Skeleton from '../../components/common/Skeleton';
import { VerificationBadge } from '../../components/admin/VerificationBadge';
import { ListingTypeBadge, StatusBadge } from '../../components/products/ListingBadges';
import { AccountStatusBadge, AuditList, ErrorAlert, Panel, RemovedBadge, ReportStatusBadge, useAdminData } from '../../components/admin/AdminUI';
import AccountActionDialogs from '../../components/admin/AccountActionDialogs';
import { REPORT_CATEGORY_LABELS, REPORT_TARGET_LABELS } from '../../components/admin/adminLabels';
import { adminService } from '../../services/adminService';
import { assetUrl } from '../../services/api';
import {
  ACADEMIC_YEAR_LABELS, REQUEST_STATUS_LABELS, REQUEST_TYPE_LABELS, formatDate, formatDateTime, priceLabel, shortId, timeAgo,
} from '../../utils/format';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const TX_STATUSES = ['PENDING', 'ACCEPTED', 'COMPLETED', 'REJECTED', 'CANCELLED'];
const TX_TONE = { PENDING: 'amber', ACCEPTED: 'sky', COMPLETED: 'green', REJECTED: 'red', CANCELLED: 'gray' };

function Row({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
      <dt className="w-28 shrink-0 text-sm text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-sm font-medium text-ink">{value || '—'}</dd>
    </div>
  );
}

function MiniStat({ icon: Icon, label, value }) {
  return (
    <div className="rounded-xl border border-line bg-white p-3.5">
      <p className="flex items-center gap-1.5 text-xs text-muted"><Icon className="h-3.5 w-3.5" aria-hidden />{label}</p>
      <p className="mt-1 text-xl font-bold text-ink">{value}</p>
    </div>
  );
}

function RatingBreakdown({ rating }) {
  if (!rating?.count) return <p className="text-sm text-muted">No visible reviews yet.</p>;
  return (
    <div>
      <p className="text-3xl font-bold text-ink">{rating.average}<span className="text-base font-medium text-muted"> / 5</span></p>
      <p className="mb-3 text-sm text-muted">{rating.count} visible review{rating.count === 1 ? '' : 's'}</p>
      <ul className="space-y-1.5" aria-label="Rating distribution">
        {[5, 4, 3, 2, 1].map((n) => {
          const c = rating.distribution?.[n] || 0;
          return (
            <li key={n} className="flex items-center gap-2 text-xs">
              <span className="w-6 shrink-0 text-muted">{n}★</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100" aria-hidden>
                <span className="block h-full rounded-full bg-amber-400" style={{ width: `${(c / rating.count) * 100}%` }} />
              </span>
              <span className="w-6 shrink-0 text-right tabular-nums text-ink">{c}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function AdminStudentDetailsPage() {
  const { id } = useParams();
  const { data, error, reload } = useAdminData(() => adminService.student(id).then((r) => r.data), [id]);
  const [dialog, setDialog] = useState(null);
  const st = data?.student;
  useDocumentTitle(st ? `${st.fullName} · Students` : 'Student');

  const back = <Button to="/admin/students" variant="ghost" size="sm" leftIcon={ArrowLeft} className="-ml-2 mb-4">All students</Button>;

  if (error) return <div>{back}<ErrorAlert error={error} onRetry={reload} /></div>;
  if (!data) {
    return (
      <div className="space-y-5">
        {back}
        <Skeleton className="h-28 w-full" />
        <div className="grid gap-5 lg:grid-cols-3"><Skeleton className="h-72 lg:col-span-2" /><Skeleton className="h-72" /></div>
      </div>
    );
  }

  const tc = data.transactionCounts || {};
  const totalTx = Object.values(tc).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      <div>{back}</div>
      <section className="card flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <Avatar src={st.profileImage} name={st.fullName} size="lg" />
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-bold tracking-tight text-ink">{st.fullName}</h1>
            <p className="truncate text-sm text-muted">{st.email}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <VerificationBadge status={st.verificationStatus} />
              <AccountStatusBadge status={st.accountStatus} />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 sm:justify-end">
          {st.accountStatus === 'ACTIVE' && <Button variant="danger-outline" leftIcon={Ban} onClick={() => setDialog('suspend')}>Suspend account</Button>}
          {st.accountStatus === 'SUSPENDED' && (
            <>
              <Button variant="success" leftIcon={RotateCcw} onClick={() => setDialog('reactivate')}>Reactivate account</Button>
              <Button variant="danger" leftIcon={UserX} onClick={() => setDialog('deactivate')}>Deactivate permanently</Button>
            </>
          )}
        </div>
      </section>

      {st.accountStatus === 'SUSPENDED' && (
        <Alert tone="warning" title={`Suspended ${st.suspendedAt ? timeAgo(st.suspendedAt) : ''}${st.suspendedBy ? ` by ${st.suspendedBy}` : ''}`}>
          <p className="whitespace-pre-line break-words">Reason: {st.suspensionReason || '—'}</p>
          <p className="mt-1 text-xs">Permanent deactivation is only available while the account is suspended.</p>
        </Alert>
      )}
      {st.accountStatus === 'DEACTIVATED' && (
        <Alert tone="error" title={`Permanently deactivated ${st.deactivatedAt ? `on ${formatDate(st.deactivatedAt)}` : ''}`}>
          This account cannot sign in or be reactivated. Its history is kept for the record.
        </Alert>
      )}
      {st.verificationStatus === 'PENDING' && (
        <Alert tone="info" title="Awaiting verification" action={<Button size="sm" variant="outline" leftIcon={UserCheck} to="/admin/verification">Verification queue</Button>}>
          This student has not been approved yet.
        </Alert>
      )}
      {st.verificationStatus === 'REJECTED' && st.rejectionReason && (
        <Alert tone="error" title="Registration rejected">{st.rejectionReason}</Alert>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MiniStat icon={Package} label="Listings" value={st.listingCount ?? data.listings.length} />
        <MiniStat icon={Handshake} label="Completed deals" value={tc.COMPLETED || 0} />
        <MiniStat icon={Star} label="Rating" value={data.rating?.average ?? '—'} />
        <MiniStat icon={Flag} label="Reports against" value={st.reportCount ?? data.reports.length} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Panel title="Listings" description={`Most recent ${data.listings.length} listing${data.listings.length === 1 ? '' : 's'}.`}
            action={st.listingCount > 0 && <Button size="sm" variant="secondary" rightIcon={ArrowRight} to={`/admin/products?seller=${st.id}`}>All listings</Button>}
            bodyClassName="">
            {data.listings.length === 0 ? <p className="p-5 text-sm text-muted">This student has not listed anything.</p> : (
              <ul className="divide-y divide-line">
                {data.listings.map((p) => (
                  <li key={p.id}>
                    <Link to={`/admin/products/${p.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50/70">
                      <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                        {p.primaryImage ? <img src={assetUrl(p.primaryImage)} alt="" className="h-full w-full object-cover" /> : <ImageOff className="m-3.5 h-5 w-5 text-muted" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink">{p.title}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-ink">{priceLabel(p)}</span>
                          <ListingTypeBadge type={p.listingType} />
                          <StatusBadge status={p.status} />
                          {p.removedByAdmin && <RemovedBadge />}
                        </span>
                      </span>
                      <span className="hidden shrink-0 text-xs text-muted sm:block">{formatDate(p.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Transactions" bodyClassName=""
            description={totalTx ? TX_STATUSES.filter((s) => tc[s]).map((s) => `${tc[s]} ${REQUEST_STATUS_LABELS[s].toLowerCase()}`).join(' · ') : 'No requests or deals yet.'}>
            {data.transactions.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="border-b border-line bg-gray-50/70 text-xs uppercase tracking-wider text-muted">
                    <tr><th className="px-5 py-3 font-semibold">Listing</th><th className="px-5 py-3 font-semibold">Type</th><th className="px-5 py-3 font-semibold">Role</th><th className="px-5 py-3 font-semibold">With</th><th className="px-5 py-3 font-semibold">Status</th><th className="px-5 py-3 font-semibold">Date</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.transactions.map((t) => {
                      const isRequester = t.requester?.id === st.id;
                      const other = isRequester ? t.seller : t.requester;
                      return (
                        <tr key={t.id}>
                          <td className="max-w-[14rem] px-5 py-3">
                            {t.productId ? <Link to={`/admin/products/${t.productId}`} className="block truncate font-medium text-ink hover:text-brand-700">{t.productTitle}</Link> : <span className="block truncate">{t.productTitle}</span>}
                            <span className="text-xs text-muted">#{shortId(t.id)}</span>
                          </td>
                          <td className="px-5 py-3 text-muted">{REQUEST_TYPE_LABELS[t.requestType]}</td>
                          <td className="px-5 py-3 text-muted">{isRequester ? 'Requester' : 'Owner'}</td>
                          <td className="px-5 py-3">{other ? <Link to={`/admin/students/${other.id}`} className="text-ink hover:text-brand-700 hover:underline">{other.fullName}</Link> : '—'}</td>
                          <td className="px-5 py-3"><Badge tone={TX_TONE[t.status]}>{REQUEST_STATUS_LABELS[t.status]}</Badge></td>
                          <td className="whitespace-nowrap px-5 py-3 text-muted">{formatDate(t.completedAt || t.createdAt)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Reports about this student" bodyClassName="">
            {data.reports.length === 0 ? <p className="p-5 text-sm text-muted">No one has reported this student.</p> : (
              <ul className="divide-y divide-line">
                {data.reports.map((r) => (
                  <li key={r.id}>
                    <Link to={`/admin/reports/${r.id}`} className="block px-5 py-3 hover:bg-gray-50/70">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{REPORT_CATEGORY_LABELS[r.category] || r.category}</span>
                        <Badge tone="gray">{REPORT_TARGET_LABELS[r.targetType]}</Badge>
                        <ReportStatusBadge status={r.status} />
                      </span>
                      <span className="mt-1 line-clamp-2 block break-words text-sm text-muted">{r.description}</span>
                      <span className="mt-1 block text-xs text-muted">by {r.reporter?.fullName} · {timeAgo(r.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          <Panel title="Profile">
            <dl className="-my-2.5 divide-y divide-line">
              <Row icon={Mail} label="College email" value={st.email} />
              <Row icon={Phone} label="Phone" value={st.phoneNumber} />
              <Row icon={Building2} label="Department" value={st.department?.name} />
              <Row icon={GraduationCap} label="Academic year" value={ACADEMIC_YEAR_LABELS[st.academicYear]} />
              <Row icon={CalendarDays} label="Registered" value={formatDateTime(st.createdAt)} />
              <Row icon={LogIn} label="Last sign-in" value={st.lastLoginAt ? formatDateTime(st.lastLoginAt) : 'Never'} />
              {st.verifiedAt && <Row icon={ShieldCheck} label="Reviewed" value={`${formatDate(st.verifiedAt)}${st.verifiedBy ? ` by ${st.verifiedBy}` : ''}`} />}
              <Row icon={Flag} label="Reports filed" value={String(st.reportsMadeCount ?? 0)} />
            </dl>
          </Panel>
          <Panel title="Rating"><RatingBreakdown rating={data.rating} /></Panel>
          <Panel title="Moderation history"><AuditList items={data.audit} /></Panel>
        </div>
      </div>

      <AccountActionDialogs kind={dialog} student={st} onClose={() => setDialog(null)} onDone={() => { setDialog(null); reload({ silent: true }); }} />
    </div>
  );
}
