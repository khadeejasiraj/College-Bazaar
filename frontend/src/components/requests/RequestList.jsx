import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Inbox, Send } from 'lucide-react';
import Tabs from '../common/Tabs';
import Alert from '../common/Alert';
import Button from '../common/Button';
import EmptyState from '../common/EmptyState';
import Pagination from '../common/Pagination';
import RequestCard, { RequestCardSkeleton } from './RequestCard';
import { useRequestActions } from './useRequestActions';
import { requestService } from '../../services/requestService';
import { getErrorMessage } from '../../services/api';

const TYPES = ['ALL', 'PURCHASE', 'EXCHANGE', 'DONATION'];
const TYPE_TABS = { ALL: 'All Requests', PURCHASE: 'Purchase Requests', EXCHANGE: 'Exchange Requests', DONATION: 'Donation Requests' };
const STATUSES = [
  ['ALL', 'Any status'], ['OPEN', 'Open (pending + accepted)'], ['PENDING', 'Pending'], ['ACCEPTED', 'Accepted'],
  ['COMPLETED', 'Completed'], ['REJECTED', 'Rejected'], ['CANCELLED', 'Cancelled'],
];

/** Shared list for Incoming Requests (seller) and My Requests (requester). */
export default function RequestList({ perspective }) {
  const [params, setParams] = useSearchParams();
  const type = TYPES.includes(params.get('type')) ? params.get('type') : 'ALL';
  const status = STATUSES.some(([s]) => s === params.get('status')) ? params.get('status') : 'ALL';
  const productId = params.get('productId') || undefined;
  const page = Number(params.get('page')) || 1;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const reqId = useRef(0);

  const load = useCallback(() => {
    const id = ++reqId.current;
    setError(null);
    const fn = perspective === 'incoming' ? requestService.incoming : requestService.mine;
    fn({ type, status, productId, page, limit: 10 })
      .then((d) => id === reqId.current && setData(d))
      .catch((e) => id === reqId.current && setError(getErrorMessage(e)));
  }, [perspective, type, status, productId, page]);
  useEffect(() => { setData(null); load(); }, [load]);

  const { act, dialog } = useRequestActions({ onDone: load });
  const set = (k, v) => setParams((prev) => { const n = new URLSearchParams(prev); v && v !== 'ALL' ? n.set(k, v) : n.delete(k); n.delete('page'); return n; });
  const counts = data?.data.typeCounts;
  const incoming = perspective === 'incoming';

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Tabs label="Request type" value={type} onChange={(t) => set('type', t)} tabs={TYPES.map((t) => ({ value: t, label: TYPE_TABS[t], count: counts?.[t] }))} />
        <select value={status} onChange={(e) => set('status', e.target.value)} aria-label="Filter by status" className="field-input h-10 w-full text-sm md:w-56">
          {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      {productId && (
        <Alert tone="info" className="mb-4" action={<Button size="sm" variant="outline" onClick={() => set('productId', null)}>Show all</Button>}>Showing requests for one listing.</Alert>
      )}
      {error ? (
        <Alert tone="error" action={<Button size="sm" variant="outline" onClick={load}>Retry</Button>}>{error}</Alert>
      ) : !data ? (
        <div className="grid gap-4 xl:grid-cols-2">{[0, 1, 2, 3].map((i) => <RequestCardSkeleton key={i} />)}</div>
      ) : data.data.requests.length === 0 ? (
        <EmptyState icon={incoming ? Inbox : Send}
          title={incoming ? 'No requests here yet' : 'You haven’t sent any requests here'}
          description={incoming ? 'When students request your products, the requests appear here for you to accept or reject.' : 'Find something you like in the marketplace and send a purchase, exchange or donation request.'}
          action={incoming ? <Button to="/my-listings" variant="outline">View my listings</Button> : <Button to="/marketplace/browse">Browse products</Button>} />
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">{data.data.requests.map((r) => <RequestCard key={r.id} request={r} perspective={perspective} onAction={act} />)}</div>
          <Pagination meta={data.meta} onPage={(p) => { setParams((prev) => { const n = new URLSearchParams(prev); n.set('page', String(p)); return n; }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
        </>
      )}
      {dialog}
    </div>
  );
}
