import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, Clock, Eye, EyeOff, Search, ShieldAlert, ShieldCheck, Star, UserX, XCircle, CheckCircle2, History } from 'lucide-react';
import Badge from '../common/Badge';
import Modal from '../common/Modal';
import Button from '../common/Button';
import Alert from '../common/Alert';
import Skeleton from '../common/Skeleton';
import { Textarea } from '../common/FormField';
import { getErrorMessage, getFieldErrors } from '../../services/api';
import { formatDateTime, timeAgo } from '../../utils/format';
import { ACCOUNT_STATUS_LABELS, AUDIT_ACTION_LABELS, REPORT_STATUS_LABELS, metadataEntries } from './adminLabels';

// ─── Data loading ──────────────────────────────────────────────────────────
/** Loads `fn()` whenever `deps` change; ignores stale responses. Returns { data, error, reload, setData }. */
export function useAdminData(fn, deps) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const reqId = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(fn, deps);
  const reload = useCallback(({ silent = false } = {}) => {
    const id = ++reqId.current;
    setError(null);
    if (!silent) setData(null);
    load()
      .then((r) => id === reqId.current && setData(r))
      .catch((e) => id === reqId.current && setError(getErrorMessage(e)));
  }, [load]);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, reload, setData };
}

export function ErrorAlert({ error, onRetry, className = '' }) {
  return (
    <Alert tone="error" className={className} action={onRetry && <Button size="sm" variant="outline" onClick={() => onRetry()}>Retry</Button>}>
      {error}
    </Alert>
  );
}

// ─── Badges ────────────────────────────────────────────────────────────────
const ACCOUNT = { ACTIVE: ['green', ShieldCheck], SUSPENDED: ['amber', Ban], DEACTIVATED: ['dark', UserX] };
export function AccountStatusBadge({ status }) {
  const [tone, icon] = ACCOUNT[status] || ACCOUNT.ACTIVE;
  return <Badge tone={tone} icon={icon}>{ACCOUNT_STATUS_LABELS[status] || status}</Badge>;
}

const REPORT = { PENDING: ['amber', Clock], UNDER_REVIEW: ['sky', Search], RESOLVED: ['green', CheckCircle2], REJECTED: ['gray', XCircle] };
export function ReportStatusBadge({ status }) {
  const [tone, icon] = REPORT[status] || REPORT.PENDING;
  return <Badge tone={tone} icon={icon}>{REPORT_STATUS_LABELS[status] || status}</Badge>;
}

export function ReviewStatusBadge({ status }) {
  return status === 'REMOVED' ? <Badge tone="red" icon={EyeOff}>Removed</Badge> : <Badge tone="green" icon={Eye}>Visible</Badge>;
}

export function RemovedBadge() {
  return <Badge tone="red" icon={ShieldAlert}>Removed by admin</Badge>;
}

export function OpenReportsBadge({ count }) {
  if (!count) return null;
  return <Badge tone="red" icon={ShieldAlert}>{count} open report{count === 1 ? '' : 's'}</Badge>;
}

export function Stars({ rating, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`} role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`h-3.5 w-3.5 ${i <= rating ? 'fill-amber-400 text-amber-400' : 'text-gray-300'}`} aria-hidden />
      ))}
    </span>
  );
}

// ─── Layout pieces ─────────────────────────────────────────────────────────
export function StatCard({ label, value, icon: Icon, tone, to, hint, testId }) {
  const body = (
    <>
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon className="h-6 w-6" aria-hidden /></span>
      <div className="min-w-0">
        {value === undefined ? <Skeleton className="h-7 w-12" /> : <p className="text-2xl font-bold text-ink">{value}</p>}
        <p className="truncate text-sm text-muted">{label}</p>
        {hint && <p className="truncate text-xs text-muted/90">{hint}</p>}
      </div>
    </>
  );
  const cls = 'card flex items-center gap-4 p-5';
  return to ? (
    <Link to={to} data-testid={testId} className={`${cls} transition-shadow hover:shadow-pop`}>{body}</Link>
  ) : (
    <div data-testid={testId} className={cls}>{body}</div>
  );
}

export function Panel({ title, description, action, children, className = '', bodyClassName = 'p-5' }) {
  return (
    <section className={`card min-w-0 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink">{title}</h2>
          {description && <p className="text-sm text-muted">{description}</p>}
        </div>
        {action}
      </div>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

// ─── Audit history ─────────────────────────────────────────────────────────
export function AuditList({ items, empty = 'No administrator actions yet.' }) {
  if (!items?.length) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted"><History className="h-4 w-4" aria-hidden />{empty}</p>
    );
  }
  return (
    <ol className="space-y-4">
      {items.map((a) => {
        const meta = metadataEntries(a.metadata);
        return (
          <li key={a.id} className="relative border-l-2 border-brand-100 pl-4">
            <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-brand-500" aria-hidden />
            <p className="text-sm font-semibold text-ink">{AUDIT_ACTION_LABELS[a.actionType] || a.actionType}</p>
            <p className="text-xs text-muted">
              {a.admin?.fullName || 'Administrator'} · <time dateTime={a.createdAt} title={formatDateTime(a.createdAt)}>{timeAgo(a.createdAt)}</time>
            </p>
            {a.reason && <p className="mt-1 whitespace-pre-line break-words text-sm text-ink/90">“{a.reason}”</p>}
            {meta.length > 0 && (
              <p className="mt-1 break-words text-xs text-muted">{meta.map(([k, v]) => `${k}: ${v}`).join(' · ')}</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

// ─── Reason dialog ─────────────────────────────────────────────────────────
/**
 * A confirmation modal that collects a reason. Mirrors the server rules:
 * required reasons are 5–`max` characters; optional notes are ≤ `max`.
 * `onSubmit(reason)` should throw the axios error on failure so field errors show inline.
 */
export function ReasonDialog({
  open, title, confirmLabel, tone = 'danger', required = true, min = 5, max = 500, label = 'Reason', hint, placeholder,
  onSubmit, onClose, children, extraValid = true, extraField,
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) { setReason(''); setError(null); setFormError(null); setBusy(false); }
  }, [open]);

  const submit = async (e) => {
    e?.preventDefault();
    const text = reason.trim();
    if (required && text.length < min) return setError(`${label} must be at least ${min} characters.`);
    if (text.length > max) return setError(`${label} must be at most ${max} characters.`);
    if (!extraValid) return undefined;
    setBusy(true);
    setError(null);
    setFormError(null);
    try {
      await onSubmit(text);
    } catch (err) {
      const fields = getFieldErrors(err);
      if (fields.reason) setError(fields.reason);
      else setFormError(getErrorMessage(err));
      setBusy(false);
    }
    return undefined;
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="md"
      closeDisabled={busy}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant={tone === 'danger' ? 'danger' : tone === 'success' ? 'success' : 'primary'} onClick={submit} loading={busy} disabled={!extraValid}>{confirmLabel}</Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {children}
        <Textarea
          label={label}
          required={required}
          optional={!required}
          value={reason}
          onChange={(e) => { setReason(e.target.value); if (error) setError(null); }}
          maxLength={max}
          rows={3}
          error={error}
          placeholder={placeholder}
          hint={hint ? `${hint} (${reason.length}/${max})` : undefined}
        />
        {extraField}
        {formError && <Alert tone="error">{formError}</Alert>}
      </form>
    </Modal>
  );
}
