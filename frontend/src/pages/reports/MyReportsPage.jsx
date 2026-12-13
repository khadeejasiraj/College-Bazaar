import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Flag, ShieldCheck } from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import Badge from '../../components/common/Badge';
import Button from '../../components/common/Button';
import Alert from '../../components/common/Alert';
import Skeleton from '../../components/common/Skeleton';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import { reportService, REPORT_CATEGORY_LABELS, REPORT_STATUS_LABELS } from '../../services/engagementService';
import { getErrorMessage } from '../../services/api';
import { formatDate } from '../../utils/format';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const TONE = { PENDING: 'amber', UNDER_REVIEW: 'sky', RESOLVED: 'green', REJECTED: 'gray' };

const targetLabel = (r) =>
  r.targetType === 'PRODUCT'
    ? <>Listing: {r.product && r.product.status === 'ACTIVE' ? <Link className="font-medium text-brand-700 hover:underline" to={`/products/${r.product.id}`}>{r.productTitle}</Link> : <span className="font-medium text-ink">{r.productTitle || 'a listing'}</span>}</>
    : r.targetType === 'USER'
      ? <>Student: <span className="font-medium text-ink">{r.reportedUser?.fullName}</span></>
      : <>A review by <span className="font-medium text-ink">{r.reportedUser?.fullName}</span></>;

/** Module 7: the student's own reports and what the administrators decided. */
export default function MyReportsPage() {
  useDocumentTitle('My Reports');
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page')) || 1;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => {
    setError(null);
    reportService.mine({ page, limit: 10 }).then(setData).catch((e) => setError(getErrorMessage(e)));
  }, [page]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="My Reports" description="Listings, students and reviews you reported, and the outcome. Only administrators see reports; the reported student is not told who reported them." />
      {error && <Alert tone="error" action={<Button size="sm" variant="outline" onClick={load}>Retry</Button>}>{error}</Alert>}
      {!data && !error ? (
        <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
      ) : data && data.data.reports.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="You haven't reported anything" description="If a listing, student or review breaks the rules, use the Report button on it." />
      ) : data ? (
        <>
          <ul className="space-y-3">
            {data.data.reports.map((r) => (
              <li key={r.id} className="card p-4 sm:p-5" data-testid="my-report">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-semibold text-ink"><Flag className="h-4 w-4 text-red-500" />{REPORT_CATEGORY_LABELS[r.category]}</p>
                    <p className="mt-0.5 text-sm text-muted">{targetLabel(r)}</p>
                  </div>
                  <Badge tone={TONE[r.status]}>{REPORT_STATUS_LABELS[r.status]}</Badge>
                </div>
                <p className="mt-3 whitespace-pre-line break-words rounded-xl bg-gray-50 p-3 text-sm text-ink">{r.description}</p>
                {r.resolutionDetails && (
                  <div className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 text-sm">
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Administrator's response</p>
                    <p className="mt-1 text-emerald-900">{r.resolutionDetails}</p>
                  </div>
                )}
                <p className="mt-3 text-xs text-muted">Submitted {formatDate(r.createdAt)}{r.resolvedAt ? ` · closed ${formatDate(r.resolvedAt)}` : ''}</p>
              </li>
            ))}
          </ul>
          <Pagination meta={data.meta} onPage={(p) => setParams({ page: String(p) })} />
        </>
      ) : null}
    </div>
  );
}
