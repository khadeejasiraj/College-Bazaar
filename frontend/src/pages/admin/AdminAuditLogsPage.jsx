import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Filter, ScrollText, X } from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import Skeleton from '../../components/common/Skeleton';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import { ErrorAlert, useAdminData } from '../../components/admin/AdminUI';
import { AUDIT_ACTION_LABELS, AUDIT_TARGET_LABELS, auditTargetLink, metadataEntries } from '../../components/admin/adminLabels';
import { adminService } from '../../services/adminService';
import { formatDateTime, shortId } from '../../utils/format';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const TARGETS = ['USER', 'PRODUCT', 'REPORT', 'REVIEW', 'DOMAIN'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ACTION_TONE = (a) =>
  /REMOVED|SUSPENDED|DEACTIVATED|REJECTED/.test(a) ? 'red' : /RESTORED|REACTIVATED|APPROVED|RESOLVED/.test(a) ? 'green' : 'gray';

/** Local calendar date → ISO instant at the start (or end) of that day. */
const dayBound = (d, end) => (d ? new Date(`${d}T${end ? '23:59:59.999' : '00:00:00'}`).toISOString() : undefined);

function Target({ log }) {
  const link = auditTargetLink(log.targetType, log.targetId);
  const title = log.metadata?.title || log.metadata?.domain;
  const label = `${AUDIT_TARGET_LABELS[log.targetType] || log.targetType} ${title ? `“${title}”` : `#${shortId(String(log.targetId))}`}`;
  return link ? <Link to={link} className="break-words font-medium text-brand-700 hover:underline">{label}</Link> : <span className="break-words font-medium text-ink">{label}</span>;
}

function Meta({ log }) {
  const entries = metadataEntries(log.metadata).filter(([, , k]) => k !== 'title' && k !== 'domain');
  if (!entries.length) return null;
  return (
    <dl className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
      {entries.map(([k, v]) => (
        <div key={k} className="flex min-w-0 gap-1"><dt>{k}:</dt><dd className="break-words font-medium text-ink/80">{v}</dd></div>
      ))}
    </dl>
  );
}

export default function AdminAuditLogsPage() {
  useDocumentTitle('Audit logs');
  const [params, setParams] = useSearchParams();
  const actionType = AUDIT_ACTION_LABELS[params.get('action')] ? params.get('action') : '';
  const targetType = TARGETS.includes(params.get('target')) ? params.get('target') : '';
  const targetId = params.get('targetId') || '';
  const from = DATE_RE.test(params.get('from') || '') ? params.get('from') : '';
  const to = DATE_RE.test(params.get('to') || '') ? params.get('to') : '';
  const page = Number(params.get('page')) || 1;
  const [draft, setDraft] = useState({ from, to });
  const [dateError, setDateError] = useState(null);
  useEffect(() => setDraft({ from, to }), [from, to]);

  const { data, error, reload } = useAdminData(
    () => adminService.auditLogs({
      actionType: actionType || undefined, targetType: targetType || undefined, targetId: targetId || undefined,
      from: dayBound(from, false), to: dayBound(to, true), page, limit: 25,
    }),
    [actionType, targetType, targetId, from, to, page],
  );

  const update = (next) => {
    const m = { action: actionType, target: targetType, targetId, from, to, page: 1, ...next };
    const out = {};
    for (const k of ['action', 'target', 'targetId', 'from', 'to']) if (m[k]) out[k] = m[k];
    if (m.page > 1) out.page = String(m.page);
    setParams(out);
  };
  const applyDates = (e) => {
    e.preventDefault();
    if (draft.from && draft.to && draft.from > draft.to) return setDateError('"From" must be on or before "to".');
    setDateError(null);
    update({ from: draft.from, to: draft.to });
    return undefined;
  };
  const filtered = Boolean(actionType || targetType || targetId || from || to);
  const logs = data?.data?.logs;

  return (
    <div>
      <PageHeader title="Audit logs" description="Every administrator action, recorded in the same transaction as the change. Entries cannot be edited or deleted." />

      <div className="card mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto]">
          <div>
            <label htmlFor="audit-action" className="mb-1.5 block text-sm font-medium text-ink">Action</label>
            <select id="audit-action" value={actionType} onChange={(e) => update({ action: e.target.value })} className="field-input py-2">
              <option value="">All actions</option>
              {Object.entries(AUDIT_ACTION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="audit-target" className="mb-1.5 block text-sm font-medium text-ink">Target type</label>
            <select id="audit-target" value={targetType} onChange={(e) => update({ target: e.target.value })} className="field-input py-2">
              <option value="">All targets</option>
              {TARGETS.map((t) => <option key={t} value={t}>{AUDIT_TARGET_LABELS[t]}</option>)}
            </select>
          </div>
          <form onSubmit={applyDates} className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end lg:col-span-1">
            <div className="min-w-0">
              <label htmlFor="audit-from" className="mb-1.5 block text-sm font-medium text-ink">From</label>
              <input id="audit-from" type="date" value={draft.from} max={draft.to || undefined} onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))} className="field-input min-w-0 py-2" />
            </div>
            <div className="min-w-0">
              <label htmlFor="audit-to" className="mb-1.5 block text-sm font-medium text-ink">To</label>
              <input id="audit-to" type="date" value={draft.to} min={draft.from || undefined} onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))} className="field-input min-w-0 py-2" />
            </div>
            <Button type="submit" variant="secondary" leftIcon={Filter} className="col-span-2 sm:col-span-1">Apply dates</Button>
          </form>
        </div>
        {dateError && <p className="mt-2 text-xs font-medium text-red-600" role="alert">{dateError}</p>}
        {filtered && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-xs text-muted">
            {targetId && <Badge tone="brand">Target #{shortId(targetId)}</Badge>}
            <Button variant="ghost" size="sm" leftIcon={X} onClick={() => setParams({})}>Clear filters</Button>
          </div>
        )}
      </div>

      {error ? <ErrorAlert error={error} onRetry={reload} /> : !data ? (
        <div className="card space-y-3 p-4">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
      ) : logs.length === 0 ? (
        <EmptyState icon={ScrollText} title={filtered ? 'No matching entries' : 'No administrator actions yet'}
          description={filtered ? 'Try different filters or a wider date range.' : 'Approvals, suspensions, removals and report decisions will be recorded here.'}
          action={filtered ? <Button variant="outline" onClick={() => setParams({})}>Clear filters</Button> : null} />
      ) : (
        <>
          <div className="card overflow-hidden">
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-gray-50/70 text-xs uppercase tracking-wider text-muted">
                  <tr><th className="px-5 py-3 font-semibold">When</th><th className="px-5 py-3 font-semibold">Administrator</th><th className="px-5 py-3 font-semibold">Action</th><th className="px-5 py-3 font-semibold">Target &amp; details</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {logs.map((l) => (
                    <tr key={l.id} className="align-top">
                      <td className="whitespace-nowrap px-5 py-3 text-muted"><time dateTime={l.createdAt}>{formatDateTime(l.createdAt)}</time></td>
                      <td className="px-5 py-3"><p className="font-medium text-ink">{l.admin?.fullName || '—'}</p><p className="text-xs text-muted">{l.admin?.email}</p></td>
                      <td className="px-5 py-3"><Badge tone={ACTION_TONE(l.actionType)}>{AUDIT_ACTION_LABELS[l.actionType] || l.actionType}</Badge></td>
                      <td className="max-w-md px-5 py-3">
                        <Target log={l} />
                        {l.reason && <p className="mt-1 whitespace-pre-line break-words text-sm text-ink/90">“{l.reason}”</p>}
                        <Meta log={l} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-line md:hidden">
              {logs.map((l) => (
                <li key={l.id} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge tone={ACTION_TONE(l.actionType)}>{AUDIT_ACTION_LABELS[l.actionType] || l.actionType}</Badge>
                    <time dateTime={l.createdAt} className="text-xs text-muted">{formatDateTime(l.createdAt)}</time>
                  </div>
                  <p className="mt-2 text-sm"><Target log={l} /></p>
                  {l.reason && <p className="mt-1 whitespace-pre-line break-words text-sm text-ink/90">“{l.reason}”</p>}
                  <Meta log={l} />
                  <p className="mt-1.5 text-xs text-muted">by {l.admin?.fullName || '—'}</p>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-3 text-xs text-muted">{data.meta.total} entr{data.meta.total === 1 ? 'y' : 'ies'}</p>
          <Pagination meta={data.meta} onPage={(pg) => update({ page: pg })} />
        </>
      )}
    </div>
  );
}
