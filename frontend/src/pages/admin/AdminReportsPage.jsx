import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Flag, ImageOff, MessageSquareQuote, Search, User, X } from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import Tabs from '../../components/common/Tabs';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import Skeleton from '../../components/common/Skeleton';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import { ErrorAlert, RemovedBadge, ReportStatusBadge, Stars, useAdminData } from '../../components/admin/AdminUI';
import { REPORT_ACTION_LABELS, REPORT_CATEGORY_LABELS, REPORT_TARGET_LABELS } from '../../components/admin/adminLabels';
import { adminService } from '../../services/adminService';
import { assetUrl } from '../../services/api';
import { formatDateTime, timeAgo } from '../../utils/format';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const STATUSES = ['OPEN', 'PENDING', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED', 'ALL'];
const STATUS_LABEL = { OPEN: 'Open', PENDING: 'Pending', UNDER_REVIEW: 'Under review', RESOLVED: 'Resolved', REJECTED: 'Rejected', ALL: 'All' };
const TARGETS = ['PRODUCT', 'USER', 'REVIEW'];

/** Compact description of what a report is about. */
export function ReportTarget({ report: r }) {
  if (r.targetType === 'PRODUCT') {
    return (
      <span className="flex min-w-0 items-center gap-2.5">
        <span className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-gray-100">
          {r.product?.primaryImage ? <img src={assetUrl(r.product.primaryImage)} alt="" className="h-full w-full object-cover" /> : <ImageOff className="m-2.5 h-5 w-5 text-muted" aria-hidden />}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-ink">{r.product?.title || r.productTitle || 'Deleted listing'}</span>
          <span className="block truncate text-xs text-muted">Listing{r.reportedUser ? ` by ${r.reportedUser.fullName}` : ''}</span>
        </span>
      </span>
    );
  }
  if (r.targetType === 'REVIEW') {
    return (
      <span className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600"><MessageSquareQuote className="h-5 w-5" aria-hidden /></span>
        <span className="min-w-0">
          <span className="flex items-center gap-1.5">{r.review && <Stars rating={r.review.rating} />}</span>
          <span className="block truncate text-xs text-muted">Review{r.reportedUser ? ` by ${r.reportedUser.fullName}` : ''}{r.review?.comment ? ` — “${r.review.comment}”` : ''}</span>
        </span>
      </span>
    );
  }
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><User className="h-5 w-5" aria-hidden /></span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-ink">{r.reportedUser?.fullName || 'Unknown student'}</span>
        <span className="block truncate text-xs text-muted">Student{r.reportedUser?.email ? ` · ${r.reportedUser.email}` : ''}</span>
      </span>
    </span>
  );
}

export default function AdminReportsPage() {
  useDocumentTitle('Reports');
  const [params, setParams] = useSearchParams();
  const status = STATUSES.includes(params.get('status')) ? params.get('status') : 'OPEN';
  const target = TARGETS.includes(params.get('target')) ? params.get('target') : '';
  const category = REPORT_CATEGORY_LABELS[params.get('category')] ? params.get('category') : '';
  const search = params.get('q') || '';
  const page = Number(params.get('page')) || 1;
  const [query, setQuery] = useState(search);
  useEffect(() => setQuery(search), [search]);

  const { data, error, reload } = useAdminData(
    () => adminService.reports({ status, targetType: target || undefined, category: category || undefined, search: search || undefined, page, limit: 15 }),
    [status, target, category, search, page],
  );

  const update = (next) => {
    const m = { status, target, category, q: search, page: 1, ...next };
    const out = {};
    if (m.status !== 'OPEN') out.status = m.status;
    if (m.target) out.target = m.target;
    if (m.category) out.category = m.category;
    if (m.q) out.q = m.q;
    if (m.page > 1) out.page = String(m.page);
    setParams(out);
  };

  const counts = data?.data?.counts;
  const countFor = (s) => {
    if (!counts) return undefined;
    if (s === 'OPEN') return (counts.PENDING || 0) + (counts.UNDER_REVIEW || 0);
    if (s === 'ALL') return Object.values(counts).reduce((a, b) => a + b, 0);
    return counts[s] || 0;
  };
  const filtered = Boolean(target || category || search);
  const reports = data?.data?.reports;

  return (
    <div>
      <PageHeader title="Reports" description="Complaints about listings, students and reviews. Review each one and record the outcome." />
      <div className="mb-5 space-y-3">
        <Tabs value={status} label="Report status" onChange={(s) => update({ status: s })} tabs={STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s], count: countFor(s) }))} />
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <form onSubmit={(e) => { e.preventDefault(); update({ q: query.trim() }); }} className="relative w-full lg:w-80" role="search">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} maxLength={100} placeholder="Search description, listing or name…" aria-label="Search reports" className="field-input pl-10 pr-20" />
            <Button type="submit" size="sm" variant="secondary" className="absolute right-1.5 top-1/2 -translate-y-1/2">Search</Button>
          </form>
          <div className="grid grid-cols-2 gap-3 sm:flex">
            <select value={target} onChange={(e) => update({ target: e.target.value })} aria-label="Reported item type" className="field-input min-w-0 py-2 sm:w-44">
              <option value="">All types</option>
              {TARGETS.map((t) => <option key={t} value={t}>{REPORT_TARGET_LABELS[t]}s</option>)}
            </select>
            <select value={category} onChange={(e) => update({ category: e.target.value })} aria-label="Report category" className="field-input min-w-0 py-2 sm:w-52">
              <option value="">All categories</option>
              {Object.entries(REPORT_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          {filtered && <Button variant="ghost" size="sm" leftIcon={X} onClick={() => update({ target: '', category: '', q: '' })}>Clear filters</Button>}
        </div>
      </div>

      {error ? <ErrorAlert error={error} onRetry={reload} /> : !data ? (
        <div className="card space-y-3 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 w-full" />)}</div>
      ) : reports.length === 0 ? (
        <EmptyState icon={Flag}
          title={filtered ? 'No matching reports' : status === 'OPEN' ? 'No open reports' : 'No reports here'}
          description={filtered ? 'Try a different search or clear the filters.' : status === 'OPEN' ? 'Nothing is waiting for review. New reports from students will appear here.' : undefined}
          action={filtered ? <Button variant="outline" onClick={() => update({ target: '', category: '', q: '' })}>Clear filters</Button> : null} />
      ) : (
        <>
          <ul className="card divide-y divide-line overflow-hidden" data-testid="reports-list">
            {reports.map((r) => (
              <li key={r.id}>
                <Link to={`/admin/reports/${r.id}`} className="flex items-start gap-3 p-4 transition-colors hover:bg-gray-50/70 sm:items-center">
                  <div className="grid min-w-0 flex-1 gap-3 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)_auto] md:items-center">
                    <ReportTarget report={r} />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-ink">{REPORT_CATEGORY_LABELS[r.category] || r.category}</span>
                        <Badge tone="gray">{REPORT_TARGET_LABELS[r.targetType]}</Badge>
                        {r.product?.removedByAdmin && <RemovedBadge />}
                      </p>
                      <p className="mt-0.5 line-clamp-2 break-words text-sm text-muted">{r.description}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        by {r.reporter?.fullName} · <time dateTime={r.createdAt} title={formatDateTime(r.createdAt)}>{timeAgo(r.createdAt)}</time>
                        {r.actionTaken && r.actionTaken !== 'NONE' ? ` · ${REPORT_ACTION_LABELS[r.actionTaken]}` : ''}
                      </p>
                    </div>
                    <div className="flex md:justify-end"><ReportStatusBadge status={r.status} /></div>
                  </div>
                  <ChevronRight className="mt-3 h-4 w-4 shrink-0 text-muted sm:mt-0" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">{data.meta.total} report{data.meta.total === 1 ? '' : 's'}</p>
          <Pagination meta={data.meta} onPage={(pg) => update({ page: pg })} />
        </>
      )}
    </div>
  );
}
