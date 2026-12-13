import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, EyeOff, MessageSquareQuote, RotateCcw, Search, X } from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import Tabs from '../../components/common/Tabs';
import Button from '../../components/common/Button';
import Skeleton from '../../components/common/Skeleton';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import { ErrorAlert, OpenReportsBadge, ReasonDialog, ReviewStatusBadge, Stars, useAdminData } from '../../components/admin/AdminUI';
import { adminService } from '../../services/adminService';
import { useToast } from '../../context/ToastContext';
import { REQUEST_TYPE_LABELS, formatDate, formatDateTime, timeAgo } from '../../utils/format';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const STATUSES = ['ALL', 'VISIBLE', 'REMOVED'];
const LABEL = { ALL: 'All', VISIBLE: 'Visible', REMOVED: 'Removed' };

const StudentLink = ({ user }) =>
  user ? <Link to={`/admin/students/${user.id}`} className="font-semibold text-ink hover:text-brand-700 hover:underline">{user.fullName}</Link> : <span>—</span>;

export default function AdminReviewsPage() {
  useDocumentTitle('Reviews');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const status = STATUSES.includes(params.get('status')) ? params.get('status') : 'ALL';
  const reported = params.get('reported') === 'true';
  const search = params.get('q') || '';
  const page = Number(params.get('page')) || 1;
  const [query, setQuery] = useState(search);
  const [modal, setModal] = useState(null); // { kind: 'remove'|'restore', review }
  useEffect(() => setQuery(search), [search]);

  const { data, error, reload } = useAdminData(
    () => adminService.reviews({ status, reported: reported ? 'true' : undefined, search: search || undefined, page, limit: 15 }),
    [status, reported, search, page],
  );

  const update = (next) => {
    const m = { status, reported, q: search, page: 1, ...next };
    const out = {};
    if (m.status !== 'ALL') out.status = m.status;
    if (m.reported) out.reported = 'true';
    if (m.q) out.q = m.q;
    if (m.page > 1) out.page = String(m.page);
    setParams(out);
  };
  const filtered = Boolean(reported || search || status !== 'ALL');
  const reviews = data?.data?.reviews;

  const act = (kind) => async (reason) => {
    const fn = kind === 'remove' ? adminService.removeReview : adminService.restoreReview;
    const r = await fn(modal.review.id, reason);
    toast.success(r.message);
    setModal(null);
    reload({ silent: true });
  };

  return (
    <div>
      <PageHeader title="Reviews" description="Ratings students leave after completed deals. Remove reviews that break the rules; removed reviews no longer count towards a rating." />
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <Tabs value={status} label="Review status" onChange={(s) => update({ status: s })} tabs={STATUSES.map((s) => ({ value: s, label: LABEL[s] }))} />
          <button type="button" role="switch" aria-checked={reported} onClick={() => update({ reported: !reported })}
            className={`inline-flex h-10 items-center gap-2 rounded-xl px-3.5 text-sm font-medium ring-1 transition-colors ${reported ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-white text-muted ring-line hover:text-ink'}`}>
            <span className={`h-2 w-2 rounded-full ${reported ? 'bg-red-500' : 'bg-gray-300'}`} aria-hidden />With open reports
          </button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); update({ q: query.trim() }); }} className="relative w-full lg:w-80" role="search">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} maxLength={100} placeholder="Search comment or student…" aria-label="Search reviews" className="field-input pl-10 pr-20" />
          <Button type="submit" size="sm" variant="secondary" className="absolute right-1.5 top-1/2 -translate-y-1/2">Search</Button>
        </form>
      </div>

      {error ? <ErrorAlert error={error} onRetry={reload} /> : !data ? (
        <div className="card space-y-3 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 w-full" />)}</div>
      ) : reviews.length === 0 ? (
        <EmptyState icon={MessageSquareQuote} title={filtered ? 'No matching reviews' : 'No reviews yet'}
          description={filtered ? 'Try a different search or filter.' : 'Reviews appear here once students rate each other after completed deals.'}
          action={filtered ? <Button variant="outline" leftIcon={X} onClick={() => setParams({})}>Clear filters</Button> : null} />
      ) : (
        <>
          <ul className="card divide-y divide-line overflow-hidden" data-testid="reviews-list">
            {reviews.map((rv) => (
              <li key={rv.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Stars rating={rv.rating} />
                    <ReviewStatusBadge status={rv.status} />
                    <OpenReportsBadge count={rv.openReports} />
                  </div>
                  <p className="mt-1.5 flex flex-wrap items-center gap-1 text-sm text-muted">
                    <StudentLink user={rv.reviewer} /> <ArrowRight className="h-3.5 w-3.5" aria-label="reviewed" /> <StudentLink user={rv.reviewee} />
                  </p>
                  <p className={`mt-1.5 whitespace-pre-line break-words text-sm ${rv.status === 'REMOVED' ? 'text-muted line-through decoration-gray-300' : 'text-ink'}`}>
                    {rv.comment || <span className="italic text-muted no-underline">No written comment.</span>}
                  </p>
                  <p className="mt-1.5 text-xs text-muted">
                    {rv.transaction ? `${REQUEST_TYPE_LABELS[rv.transaction.requestType] || ''} of “${rv.transaction.productTitle}”${rv.transaction.completedAt ? ` · completed ${formatDate(rv.transaction.completedAt)}` : ''} · ` : ''}
                    <time dateTime={rv.createdAt} title={formatDateTime(rv.createdAt)}>reviewed {timeAgo(rv.createdAt)}</time>
                  </p>
                  {rv.status === 'REMOVED' && (
                    <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
                      Removed{rv.removedBy ? ` by ${rv.removedBy.fullName}` : ''}{rv.removedAt ? ` on ${formatDate(rv.removedAt)}` : ''}{rv.removedReason ? `: ${rv.removedReason}` : ''}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 gap-2">
                  {rv.openReports > 0 && <Button size="sm" variant="outline" to={`/admin/reports?status=OPEN&target=REVIEW&q=${encodeURIComponent(rv.reviewer?.fullName || '')}`}>View reports</Button>}
                  {rv.status === 'VISIBLE'
                    ? <Button size="sm" variant="danger-outline" leftIcon={EyeOff} onClick={() => setModal({ kind: 'remove', review: rv })}>Remove review</Button>
                    : <Button size="sm" variant="secondary" leftIcon={RotateCcw} onClick={() => setModal({ kind: 'restore', review: rv })}>Restore review</Button>}
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">{data.meta.total} review{data.meta.total === 1 ? '' : 's'}</p>
          <Pagination meta={data.meta} onPage={(pg) => update({ page: pg })} />
        </>
      )}

      <ReasonDialog open={modal?.kind === 'remove'} title="Remove this review?" confirmLabel="Remove review"
        placeholder="e.g. Contains abusive language" hint="Recorded in the audit log."
        onClose={() => setModal(null)} onSubmit={act('remove')}>
        <p className="text-sm text-muted">
          The review by <b className="text-ink">{modal?.review.reviewer?.fullName}</b> will be hidden and will no longer count towards {modal?.review.reviewee?.fullName}&apos;s rating. You can restore it later.
        </p>
      </ReasonDialog>
      <ReasonDialog open={modal?.kind === 'restore'} title="Restore this review?" confirmLabel="Restore review" tone="primary"
        placeholder="e.g. Reviewed again — the review follows the guidelines" hint="Recorded in the audit log."
        onClose={() => setModal(null)} onSubmit={act('restore')}>
        <p className="text-sm text-muted">The review becomes visible again and counts towards {modal?.review.reviewee?.fullName}&apos;s rating.</p>
      </ReasonDialog>
    </div>
  );
}
