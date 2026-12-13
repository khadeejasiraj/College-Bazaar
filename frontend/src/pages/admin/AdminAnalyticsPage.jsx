import { useSearchParams } from 'react-router-dom';
import {
  Boxes, CircleDot, Handshake, ShoppingCart, Repeat, Gift, HeartHandshake, UserPlus, Flag, Star,
} from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import Tabs from '../../components/common/Tabs';
import Skeleton from '../../components/common/Skeleton';
import { ErrorAlert, StatCard, useAdminData } from '../../components/admin/AdminUI';
import { ChartCard, RankedBars, TimeColumnChart } from '../../components/admin/charts';
import { adminService } from '../../services/adminService';
import { formatDate } from '../../utils/format';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const RANGES = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'all', label: 'All time' },
];
const BUCKET_WORD = { day: 'day', week: 'week', month: 'month' };

export default function AdminAnalyticsPage() {
  useDocumentTitle('Analytics');
  const [params, setParams] = useSearchParams();
  const range = RANGES.some((r) => r.value === params.get('range')) ? params.get('range') : '30d';
  const { data: res, error, reload } = useAdminData(() => adminService.analytics(range), [range]);
  const a = res?.data;
  const s = a?.summary;
  const rangeLabel = RANGES.find((r) => r.value === range).label.toLowerCase();

  const cards = [
    ['total-listings', 'Listings created', s?.totalListings, Boxes, 'bg-indigo-50 text-indigo-700'],
    ['active-listings', 'Active listings now', s?.activeListings, CircleDot, 'bg-emerald-50 text-emerald-600', 'Current, not limited to the range'],
    ['completed-transactions', 'Completed transactions', s?.completedTransactions, Handshake, 'bg-sky-50 text-sky-700'],
    ['new-students', 'New student registrations', s?.newStudents, UserPlus, 'bg-brand-50 text-brand-700'],
    ['purchase-requests', 'Purchase requests', s?.purchaseRequests, ShoppingCart, 'bg-brand-50 text-brand-700'],
    ['exchange-requests', 'Exchange requests', s?.exchangeRequests, Repeat, 'bg-sky-50 text-sky-700'],
    ['donation-requests', 'Donation requests', s?.donationRequests, Gift, 'bg-emerald-50 text-emerald-600'],
    ['donation-listings', 'Free donation listings', s?.donationListings, HeartHandshake, 'bg-emerald-50 text-emerald-600'],
    ['reports-submitted', 'Reports submitted', s?.reportsSubmitted, Flag, 'bg-red-50 text-red-600'],
    ['reviews', 'Reviews (visible)', s?.reviews, Star, 'bg-amber-50 text-amber-600',
      s ? (s.averageRating === null ? 'No ratings yet' : `Average rating ${s.averageRating} / 5`) : undefined],
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Analytics" description="Live figures computed from marketplace records. Time buckets use the campus time zone." />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={range} label="Date range" onChange={(v) => setParams(v === '30d' ? {} : { range: v })} tabs={RANGES} />
        {a && (
          <p className="text-xs text-muted">
            {a.since ? `Since ${formatDate(a.since)}` : 'Since the first record'} · grouped by {BUCKET_WORD[a.bucket]} · {a.timezone}
          </p>
        )}
      </div>

      {error ? <ErrorAlert error={error} onRetry={reload} /> : (
        <>
          <section aria-label="Summary">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {cards.map(([key, label, value, icon, tone, hint]) => (
                <StatCard key={key} testId={`stat-${key}`} label={label} value={value} icon={icon} tone={tone} hint={hint} />
              ))}
            </div>
          </section>

          {!a ? (
            <div className="grid gap-6 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-72 w-full rounded-2xl" />)}</div>
          ) : (
            <>
              <div className="grid gap-6 lg:grid-cols-2">
                <ChartCard title="Listings created" description={`New listings per ${a.bucket}, ${rangeLabel}.`}>
                  <TimeColumnChart title="Listings created" data={a.series.listings} unit={a.bucket} valueLabel="Listings" />
                </ChartCard>
                <ChartCard title="Completed transactions" description={`Deals completed per ${a.bucket}, ${rangeLabel}.`}>
                  <TimeColumnChart title="Completed transactions" data={a.series.transactions} unit={a.bucket} valueLabel="Completed" />
                </ChartCard>
                <ChartCard title="Student registrations" description={`New student accounts per ${a.bucket}, ${rangeLabel}.`}>
                  <TimeColumnChart title="Student registrations" data={a.series.registrations} unit={a.bucket} valueLabel="Registrations" />
                </ChartCard>
                <ChartCard title="Requests sent" description={`Purchase, exchange and donation requests per ${a.bucket}, ${rangeLabel}.`}>
                  <TimeColumnChart title="Requests sent" data={a.series.requests} unit={a.bucket} valueLabel="Requests" />
                </ChartCard>
              </div>
              <div className="grid gap-6 lg:grid-cols-2">
                <ChartCard title="Most popular categories" description={`Listings created and requests received, ${rangeLabel}.`}>
                  <RankedBars title="Most popular categories" rows={a.categories}
                    series={[{ key: 'listings', label: 'Listings' }, { key: 'requests', label: 'Requests' }]} />
                </ChartCard>
                <ChartCard title="Most active departments" description={`Listings by and requests from each department's students, ${rangeLabel}.`}>
                  <RankedBars title="Most active departments" rows={a.departments}
                    series={[{ key: 'listings', label: 'Listings' }, { key: 'requests', label: 'Requests' }]}
                    extra={{ key: 'students', label: 'Verified students' }} />
                </ChartCard>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
