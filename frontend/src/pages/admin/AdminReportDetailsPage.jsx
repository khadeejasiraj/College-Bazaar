import { useEffect, useId, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ImageOff, Search, CheckCircle2, XCircle, Save, Flag, ExternalLink, Lock } from 'lucide-react';
import Avatar from '../../components/common/Avatar';
import Button from '../../components/common/Button';
import Alert from '../../components/common/Alert';
import Badge from '../../components/common/Badge';
import Skeleton from '../../components/common/Skeleton';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { Textarea } from '../../components/common/FormField';
import { StatusBadge } from '../../components/products/ListingBadges';
import {
  AccountStatusBadge, AuditList, ErrorAlert, Panel, RemovedBadge, ReportStatusBadge, ReviewStatusBadge, Stars, useAdminData,
} from '../../components/admin/AdminUI';
import { REPORT_ACTION_LABELS, REPORT_CATEGORY_LABELS, REPORT_TARGET_LABELS } from '../../components/admin/adminLabels';
import { adminService } from '../../services/adminService';
import { assetUrl, getErrorMessage, getFieldErrors } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { CLOSED_STATUSES, REQUEST_STATUS_LABELS, REQUEST_TYPE_LABELS, formatDate, formatDateTime, shortId, timeAgo } from '../../utils/format';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const ACTIONS_FOR_TARGET = { PRODUCT: ['PRODUCT_REMOVED', 'USER_SUSPENDED'], USER: ['USER_SUSPENDED'], REVIEW: ['REVIEW_REMOVED', 'USER_SUSPENDED'] };
const OPEN = ['PENDING', 'UNDER_REVIEW'];

/** Why an action cannot be applied right now (mirrors the server's 409s), or null. */
function actionBlocked(action, r) {
  if (action === 'PRODUCT_REMOVED') {
    if (!r.product) return 'The listing no longer exists.';
    if (r.product.removedByAdmin) return 'Already removed.';
    if (CLOSED_STATUSES.includes(r.product.status)) return 'Completed listings cannot be removed.';
  }
  if (action === 'USER_SUSPENDED') {
    if (!r.reportedUser) return 'No student is linked to this report.';
    if (r.reportedUser.accountStatus !== 'ACTIVE') return `Account is already ${r.reportedUser.accountStatus.toLowerCase()}.`;
  }
  if (action === 'REVIEW_REMOVED') {
    if (!r.review) return 'The review no longer exists.';
    if (r.review.status === 'REMOVED') return 'Already removed.';
  }
  return null;
}

const ACTION_HELP = {
  PRODUCT_REMOVED: 'Takes the listing off the marketplace, cancels open requests and notifies the seller with the reason.',
  USER_SUSPENDED: 'Suspends the reported student: signed out of chat, listings hidden, open requests cancelled. They see the reason.',
  REVIEW_REMOVED: 'Hides the review and removes it from the student\'s rating.',
};

function TargetPanel({ report: r, reviewTransaction }) {
  if (r.targetType === 'PRODUCT') {
    return (
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-gray-100">
          {r.product?.primaryImage ? <img src={assetUrl(r.product.primaryImage)} alt="" className="h-full w-full object-cover" /> : <ImageOff className="m-8 h-8 w-8 text-muted" aria-hidden />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="break-words font-semibold text-ink">{r.product?.title || r.productTitle || 'Deleted listing'}</p>
          {r.product && <div className="mt-1.5 flex flex-wrap gap-1.5"><StatusBadge status={r.product.status} />{r.product.removedByAdmin && <RemovedBadge />}</div>}
          {r.reportedUser && (
            <p className="mt-2 text-sm text-muted">Seller: <Link className="font-medium text-ink hover:text-brand-700 hover:underline" to={`/admin/students/${r.reportedUser.id}`}>{r.reportedUser.fullName}</Link></p>
          )}
          {r.product && <Button to={`/admin/products/${r.product.id}`} size="sm" variant="outline" rightIcon={ExternalLink} className="mt-3">Open listing</Button>}
        </div>
      </div>
    );
  }
  if (r.targetType === 'REVIEW') {
    return (
      <div className="space-y-3">
        {r.review ? (
          <div className="rounded-xl border border-line bg-gray-50/60 p-4">
            <div className="flex flex-wrap items-center gap-2"><Stars rating={r.review.rating} /><ReviewStatusBadge status={r.review.status} /></div>
            <p className="mt-2 whitespace-pre-line break-words text-sm text-ink">{r.review.comment || <span className="italic text-muted">No written comment.</span>}</p>
          </div>
        ) : <p className="text-sm text-muted">The review no longer exists.</p>}
        {r.reportedUser && (
          <p className="text-sm text-muted">Written by <Link className="font-medium text-ink hover:text-brand-700 hover:underline" to={`/admin/students/${r.reportedUser.id}`}>{r.reportedUser.fullName}</Link></p>
        )}
        {reviewTransaction && (
          <div className="rounded-xl border border-line p-3.5 text-sm">
            <p className="font-medium text-ink">Transaction #{shortId(reviewTransaction.id)}: {reviewTransaction.productTitle}</p>
            <p className="mt-0.5 text-muted">
              {REQUEST_TYPE_LABELS[reviewTransaction.requestType]} · {REQUEST_STATUS_LABELS[reviewTransaction.status]}
              {reviewTransaction.completedAt ? ` ${formatDate(reviewTransaction.completedAt)}` : ''}
            </p>
            <p className="mt-0.5 text-muted">
              Between{' '}
              {[reviewTransaction.requester, reviewTransaction.seller].filter(Boolean).map((u, i) => (
                <span key={u.id}>{i > 0 && ' and '}<Link className="font-medium text-ink hover:text-brand-700 hover:underline" to={`/admin/students/${u.id}`}>{u.fullName}</Link></span>
              ))}
            </p>
          </div>
        )}
      </div>
    );
  }
  const u = r.reportedUser;
  if (!u) return <p className="text-sm text-muted">The reported student no longer exists.</p>;
  return (
    <div className="flex items-center gap-3">
      <Avatar src={u.profileImage} name={u.fullName} size="md" />
      <div className="min-w-0 flex-1">
        <Link to={`/admin/students/${u.id}`} className="block truncate font-semibold text-ink hover:text-brand-700 hover:underline">{u.fullName}</Link>
        <p className="truncate text-xs text-muted">{u.email}</p>
        <div className="mt-1.5"><AccountStatusBadge status={u.accountStatus} /></div>
      </div>
    </div>
  );
}

function NotesEditor({ report, onSaved }) {
  const toast = useToast();
  const [notes, setNotes] = useState(report.adminNotes || '');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setNotes(report.adminNotes || ''), [report.adminNotes]);
  const dirty = notes.trim() !== (report.adminNotes || '');
  const save = async (e) => {
    e.preventDefault();
    if (notes.length > 5000) return setError('Notes must be at most 5000 characters.');
    setBusy(true); setError(null);
    try {
      await adminService.updateReport(report.id, { adminNotes: notes.trim() });
      toast.success('Notes saved.');
      onSaved();
    } catch (err) {
      const f = getFieldErrors(err);
      setError(f.adminNotes || getErrorMessage(err));
    } finally {
      setBusy(false);
    }
    return undefined;
  };
  return (
    <form onSubmit={save} className="space-y-3">
      <Textarea label="Internal notes" value={notes} onChange={(e) => { setNotes(e.target.value); setError(null); }} maxLength={5000} rows={4} error={error}
        placeholder="Only administrators can see these notes." />
      <Button type="submit" variant="outline" size="sm" leftIcon={Save} loading={busy} disabled={!dirty}>Save notes</Button>
    </form>
  );
}

function CloseReportForm({ report: r, onDone }) {
  const toast = useToast();
  const uid = useId();
  const [outcome, setOutcome] = useState('RESOLVED');
  const [resolution, setResolution] = useState('');
  const [action, setAction] = useState('NONE');
  const [actionReason, setActionReason] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const allowed = ACTIONS_FOR_TARGET[r.targetType] || [];

  const validate = () => {
    const e = {};
    const text = resolution.trim();
    if (!text) e.resolutionDetails = 'Describe the outcome for the reporter before closing the report.';
    else if (text.length > 1000) e.resolutionDetails = 'Resolution details must be at most 1000 characters.';
    if (outcome === 'RESOLVED' && action !== 'NONE') {
      if (actionReason.trim().length > 500) e.actionReason = 'Action reason must be at most 500 characters.';
      const effective = actionReason.trim() || text;
      if (action === 'USER_SUSPENDED' && effective.length < 5) e.actionReason = 'The suspension reason must be at least 5 characters.';
      if (action === 'PRODUCT_REMOVED' && effective.length < 5) e.actionReason = 'The removal reason must be at least 5 characters.';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    setBusy(true); setFormError(null);
    try {
      const body = { status: outcome, resolutionDetails: resolution.trim() };
      if (outcome === 'RESOLVED' && action !== 'NONE') {
        body.action = action;
        if (actionReason.trim()) body.actionReason = actionReason.trim();
      }
      await adminService.updateReport(r.id, body);
      toast.success(outcome === 'RESOLVED' ? 'Report resolved. The reporter has been notified.' : 'Report rejected. The reporter has been notified.');
      setConfirming(false);
      onDone();
    } catch (err) {
      setConfirming(false);
      const f = getFieldErrors(err);
      if (Object.keys(f).length) setErrors(f);
      setFormError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;
    if (outcome === 'RESOLVED' && action !== 'NONE') setConfirming(true);
    else submit();
  };

  const radio = 'h-4 w-4 accent-brand-600';
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">Outcome</legend>
        <div className="grid grid-cols-2 gap-2">
          {[['RESOLVED', 'Resolve', 'Valid report', CheckCircle2], ['REJECTED', 'Reject', 'No violation found', XCircle]].map(([v, label, hint, Icon]) => (
            <label key={v} className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm ${outcome === v ? 'border-brand-500 bg-brand-50/60' : 'border-line'}`}>
              <input type="radio" name={`${uid}-outcome`} value={v} checked={outcome === v} onChange={() => setOutcome(v)} className={`${radio} mt-0.5`} />
              <span className="min-w-0"><span className="flex items-center gap-1 font-semibold text-ink"><Icon className="h-4 w-4" aria-hidden />{label}</span><span className="block text-xs text-muted">{hint}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <Textarea label="Resolution (shown to the reporter)" required value={resolution} rows={3} maxLength={1000} error={errors.resolutionDetails}
        onChange={(e) => { setResolution(e.target.value); setErrors((x) => ({ ...x, resolutionDetails: undefined })); }}
        placeholder={outcome === 'RESOLVED' ? 'e.g. We removed the listing for breaking the marketplace rules.' : 'e.g. We reviewed the listing and found no violation.'} />

      {outcome === 'RESOLVED' && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Moderation action <span className="text-xs font-normal text-muted">(optional)</span></legend>
          <div className="space-y-2">
            {['NONE', ...allowed].map((a) => {
              const blocked = a === 'NONE' ? null : actionBlocked(a, r);
              return (
                <label key={a} className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${blocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${action === a ? 'border-brand-500 bg-brand-50/60' : 'border-line'}`}>
                  <input type="radio" name={`${uid}-action`} value={a} checked={action === a} disabled={Boolean(blocked)} onChange={() => setAction(a)} className={`${radio} mt-0.5`} />
                  <span className="min-w-0">
                    <span className="block font-medium text-ink">{a === 'NONE' ? 'No action' : a === 'USER_SUSPENDED' ? 'Suspend the reported student' : a === 'PRODUCT_REMOVED' ? 'Remove the listing' : 'Remove the review'}</span>
                    <span className="block text-xs text-muted">{blocked || (a === 'NONE' ? 'Close the report without changing anything.' : ACTION_HELP[a])}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      {outcome === 'RESOLVED' && action !== 'NONE' && (
        <Textarea label="Reason for the action" optional value={actionReason} rows={2} maxLength={500} error={errors.actionReason}
          onChange={(e) => { setActionReason(e.target.value); setErrors((x) => ({ ...x, actionReason: undefined })); }}
          hint={`Shown to the affected student. Leave empty to reuse the resolution text. (${actionReason.length}/500)`} />
      )}
      {formError && <Alert tone="error">{formError}</Alert>}
      <p className="text-xs text-muted">Closing a report is final — it cannot be reopened or edited afterwards.</p>
      <Button type="submit" variant={outcome === 'RESOLVED' ? 'primary' : 'danger'} className="w-full" loading={busy && !confirming}
        leftIcon={outcome === 'RESOLVED' ? CheckCircle2 : XCircle}>
        {outcome === 'RESOLVED' ? 'Resolve report' : 'Reject report'}
      </Button>
      <ConfirmDialog open={confirming} tone="danger" loading={busy} onCancel={() => setConfirming(false)} onConfirm={submit}
        title={`${REPORT_ACTION_LABELS[action]}?`} confirmLabel="Apply action and resolve"
        message={`${ACTION_HELP[action] || ''} The report will be resolved and the reporter notified. This is recorded in the audit log.`} />
    </form>
  );
}

export default function AdminReportDetailsPage() {
  const { id } = useParams();
  const toast = useToast();
  const { data, error, reload } = useAdminData(() => adminService.report(id).then((r) => r.data), [id]);
  const [starting, setStarting] = useState(false);
  useDocumentTitle(data ? `Report #${shortId(data.report.id)}` : 'Report');

  const back = <Button to="/admin/reports" variant="ghost" size="sm" leftIcon={ArrowLeft} className="-ml-2 mb-4">All reports</Button>;
  if (error) return <div>{back}<ErrorAlert error={error} onRetry={reload} /></div>;
  if (!data) {
    return (
      <div className="space-y-5">{back}<Skeleton className="h-24 w-full" />
        <div className="grid gap-6 lg:grid-cols-3"><Skeleton className="h-80 lg:col-span-2" /><Skeleton className="h-80" /></div>
      </div>
    );
  }
  const r = data.report;
  const isOpen = OPEN.includes(r.status);
  const refresh = () => reload({ silent: true });

  const startReview = async () => {
    setStarting(true);
    try {
      await adminService.updateReport(r.id, { status: 'UNDER_REVIEW' });
      toast.success('Report marked as under review.');
      refresh();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>{back}</div>
      <section className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600"><Flag className="h-6 w-6" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Report #{shortId(r.id)}</p>
          <h1 className="break-words text-2xl font-bold tracking-tight text-ink">{REPORT_CATEGORY_LABELS[r.category] || r.category}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <ReportStatusBadge status={r.status} />
            <Badge tone="gray">{REPORT_TARGET_LABELS[r.targetType]} report</Badge>
            <span className="text-xs text-muted">Submitted {formatDateTime(r.createdAt)}</span>
          </div>
        </div>
        {r.status === 'PENDING' && <Button leftIcon={Search} loading={starting} onClick={startReview}>Start review</Button>}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Panel title={`Reported ${REPORT_TARGET_LABELS[r.targetType].toLowerCase()}`}>
            <TargetPanel report={r} reviewTransaction={data.reviewTransaction} />
          </Panel>

          <Panel title="Complaint">
            <p className="whitespace-pre-line break-words text-sm text-ink">{r.description}</p>
            <div className="mt-4 flex items-center gap-3 border-t border-line pt-4">
              <Avatar src={r.reporter?.profileImage} name={r.reporter?.fullName} />
              <div className="min-w-0">
                <p className="text-xs text-muted">Reported by</p>
                {r.reporter ? <Link to={`/admin/students/${r.reporter.id}`} className="block truncate text-sm font-semibold text-ink hover:text-brand-700 hover:underline">{r.reporter.fullName}</Link> : '—'}
                <p className="truncate text-xs text-muted">{r.reporter?.email}</p>
              </div>
            </div>
          </Panel>

          {!isOpen && (
            <Panel title="Outcome">
              <Alert tone={r.status === 'RESOLVED' ? 'success' : 'info'} title={r.status === 'RESOLVED' ? 'Resolved' : 'Rejected'}>
                <p className="whitespace-pre-line break-words">{r.resolutionDetails}</p>
              </Alert>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                <div><dt className="text-xs text-muted">Action taken</dt><dd className="font-medium text-ink">{REPORT_ACTION_LABELS[r.actionTaken || 'NONE']}</dd></div>
                <div><dt className="text-xs text-muted">Closed by</dt><dd className="font-medium text-ink">{r.resolvedBy?.fullName || '—'}</dd></div>
                <div><dt className="text-xs text-muted">Closed</dt><dd className="font-medium text-ink">{formatDateTime(r.resolvedAt)}</dd></div>
              </dl>
            </Panel>
          )}

          <Panel title="Other reports about the same target" bodyClassName="">
            {data.otherReports.length === 0 ? <p className="p-5 text-sm text-muted">This is the only report about it.</p> : (
              <ul className="divide-y divide-line">
                {data.otherReports.map((o) => (
                  <li key={o.id}>
                    <Link to={`/admin/reports/${o.id}`} className="flex flex-wrap items-center gap-2 px-5 py-3 hover:bg-gray-50/70">
                      <span className="text-sm font-medium text-ink">{REPORT_CATEGORY_LABELS[o.category] || o.category}</span>
                      <ReportStatusBadge status={o.status} />
                      <span className="w-full text-xs text-muted sm:ml-auto sm:w-auto">by {o.reporter?.fullName} · {timeAgo(o.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          {isOpen ? (
            <Panel title="Close this report" description="Record the outcome. The reporter is notified.">
              <CloseReportForm report={r} onDone={refresh} />
            </Panel>
          ) : (
            <Alert tone="info" title="This report is closed"><span className="inline-flex items-center gap-1"><Lock className="h-3.5 w-3.5" aria-hidden />Closed reports are read-only.</span></Alert>
          )}
          <Panel title="Internal notes" description="Visible to administrators only.">
            {isOpen ? <NotesEditor report={r} onSaved={refresh} /> : (
              <p className="whitespace-pre-line break-words text-sm text-ink">{r.adminNotes || <span className="text-muted">No notes were recorded.</span>}</p>
            )}
          </Panel>
          <Panel title="Timeline">
            <div className="space-y-4">
              <div className="relative border-l-2 border-brand-100 pl-4">
                <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-gray-400" aria-hidden />
                <p className="text-sm font-semibold text-ink">Report submitted</p>
                <p className="text-xs text-muted">{r.reporter?.fullName} · {formatDateTime(r.createdAt)}</p>
              </div>
              <AuditList items={data.audit} empty="No administrator has acted on this report yet." />
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
