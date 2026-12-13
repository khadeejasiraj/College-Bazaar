import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Star, PenLine, MessageSquareQuote } from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import Tabs from '../../components/common/Tabs';
import Button from '../../components/common/Button';
import Alert from '../../components/common/Alert';
import Avatar from '../../components/common/Avatar';
import Skeleton from '../../components/common/Skeleton';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import ReviewCard from '../../components/reviews/ReviewCard';
import ReviewDialog from '../../components/reviews/ReviewDialog';
import ReportDialog from '../../components/reports/ReportDialog';
import { RatingSummary } from '../../components/reviews/Stars';
import { reviewService } from '../../services/engagementService';
import { assetUrl, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { REQUEST_TYPE_LABELS, formatDate } from '../../utils/format';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const TABS = ['pending', 'received', 'written'];

export default function MyReviewsPage() {
  useDocumentTitle('My Reviews');
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'pending';
  const page = Number(params.get('page')) || 1;
  const [summary, setSummary] = useState(null);
  const [pendingCount, setPendingCount] = useState(null);
  const [loaded, setData] = useState(null);
  const [error, setError] = useState(null);
  const [writing, setWriting] = useState(null);
  const [reporting, setReporting] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    reviewService.forUser(user.id, { limit: 1 }).then((r) => setSummary(r.data.summary)).catch(() => {});
    reviewService.mine({ tab: 'pending' }).then((r) => setPendingCount(r.data.pending.length)).catch(() => {});
  }, [user.id, reload]);

  const load = useCallback(() => {
    setData(null);
    setError(null);
    const req =
      tab === 'pending'
        ? reviewService.mine({ tab: 'pending' }).then((r) => ({ items: r.data.pending }))
        : tab === 'received'
          ? reviewService.forUser(user.id, { page, limit: 10 }).then((r) => ({ items: r.data.reviews, meta: r.meta }))
          : reviewService.mine({ tab: 'written', page, limit: 10 }).then((r) => ({ items: r.data.reviews, meta: r.meta }));
    req.then((d) => setData({ ...d, tab })).catch((e) => setError(getErrorMessage(e)));
  }, [tab, page, user.id]);
  useEffect(() => { load(); }, [load, reload]);

  const setTab = (t) => setParams(t === 'pending' ? {} : { tab: t });
  // Only show data loaded for the current tab (avoids rendering one tab's rows with another tab's layout).
  const data = loaded?.tab === tab ? loaded : null;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="My Reviews" description="After a deal is completed, you and the other student can rate each other. Ratings help everyone trade with confidence." />
      <section className="card mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Your rating</p>
          <div className="mt-1">{summary ? <RatingSummary summary={summary} /> : <Skeleton className="h-7 w-40" />}</div>
        </div>
        {pendingCount > 0 && <p className="text-sm text-muted"><strong className="text-ink">{pendingCount}</strong> completed deal{pendingCount === 1 ? '' : 's'} waiting for your review</p>}
      </section>

      <Tabs
        label="Reviews"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'pending', label: 'To review', ...(pendingCount !== null ? { count: pendingCount } : {}) },
          { value: 'received', label: 'About me' },
          { value: 'written', label: 'Written by me' },
        ]}
      />
      <div className="mt-4">
        {error && <Alert tone="error" action={<Button size="sm" variant="outline" onClick={load}>Retry</Button>}>{error}</Alert>}
        {!data && !error ? (
          <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
        ) : data && data.items.length === 0 ? (
          tab === 'pending' ? (
            <EmptyState icon={PenLine} title="Nothing to review" description="When a purchase, exchange or donation is completed, you can review the other student here." />
          ) : tab === 'received' ? (
            <EmptyState icon={Star} title="No reviews about you yet" description="Complete a deal and the other student can review you." />
          ) : (
            <EmptyState icon={MessageSquareQuote} title="You haven't written any reviews" description="Reviews you post appear here." />
          )
        ) : data && tab === 'pending' ? (
          <ul className="space-y-3">
            {data.items.map((t) => (
              <li key={t.transactionId} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center" data-testid="pending-review">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {t.productImage ? <img src={assetUrl(t.productImage)} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" /> : <Avatar name={t.otherParty?.fullName} />}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{t.productTitle}</p>
                    <p className="truncate text-xs text-muted">{REQUEST_TYPE_LABELS[t.requestType]} with {t.otherParty?.fullName} · completed {formatDate(t.completedAt)}</p>
                  </div>
                </div>
                <Button size="sm" leftIcon={Star} onClick={() => setWriting(t)}>Review {t.otherParty?.fullName?.split(' ')[0]}</Button>
              </li>
            ))}
          </ul>
        ) : data ? (
          <>
            <ul className="space-y-3">
              {data.items.map((r) => <ReviewCard key={r.id} review={r} as={tab} currentUserId={user.id} onReport={tab === 'received' ? (rv) => setReporting(rv) : null} />)}
            </ul>
            {data.meta && <Pagination meta={data.meta} onPage={(p) => setParams({ tab, page: String(p) })} />}
          </>
        ) : null}
      </div>

      <ReviewDialog
        open={Boolean(writing)}
        transactionId={writing?.transactionId}
        otherName={writing?.otherParty?.fullName}
        productTitle={writing?.productTitle}
        onClose={() => setWriting(null)}
        onDone={() => setReload((x) => x + 1)}
      />
      <ReportDialog open={Boolean(reporting)} target={reporting && { type: 'REVIEW', id: reporting.id, name: `${reporting.reviewer?.fullName}'s review` }} onClose={() => setReporting(null)} />
    </div>
  );
}
