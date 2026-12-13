import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { History } from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import Tabs from '../../components/common/Tabs';
import Alert from '../../components/common/Alert';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import Skeleton from '../../components/common/Skeleton';
import TransactionCard from '../../components/requests/TransactionCard';
import { requestService } from '../../services/requestService';
import { getErrorMessage } from '../../services/api';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const ROLES = [['ALL', 'All'], ['BUYER', 'Bought / received'], ['SELLER', 'Sold / given']];

export default function TransactionHistoryPage() {
  useDocumentTitle('Transaction History');
  const [params, setParams] = useSearchParams();
  const role = ROLES.some(([r]) => r === params.get('role')) ? params.get('role') : 'ALL';
  const page = Number(params.get('page')) || 1;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [reload, setReload] = useState(0);
  const reqId = useRef(0);

  useEffect(() => {
    const id = ++reqId.current;
    setData(null);
    setError(null);
    requestService.history({ role, page, limit: 10 })
      .then((d) => id === reqId.current && setData(d))
      .catch((e) => id === reqId.current && setError(getErrorMessage(e)));
  }, [role, page, reload]);

  return (
    <div>
      <PageHeader eyebrow="Records" title="Transaction History" description="Completed purchases, exchanges and donations. Records are kept even if a listing is later archived." />
      <div className="mb-5"><Tabs label="Role" value={role} onChange={(r) => setParams(r === 'ALL' ? {} : { role: r })} tabs={ROLES.map(([value, label]) => ({ value, label }))} /></div>
      {error ? (
        <Alert tone="error" action={<Button size="sm" variant="outline" onClick={() => setReload((x) => x + 1)}>Retry</Button>}>{error}</Alert>
      ) : !data ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
      ) : data.data.transactions.length === 0 ? (
        <EmptyState icon={History} title="No completed transactions yet" description="When both people confirm a handover, the transaction is recorded here." action={<Button to="/marketplace">Go to the marketplace</Button>} />
      ) : (
        <>
          <p className="mb-3 text-sm text-muted"><b className="text-ink">{data.meta.total}</b> completed transaction{data.meta.total === 1 ? '' : 's'}</p>
          <div className="space-y-3">{data.data.transactions.map((t) => <TransactionCard key={t.id} tx={t} />)}</div>
          <Pagination meta={data.meta} onPage={(p) => setParams(role === 'ALL' ? { page: String(p) } : { role, page: String(p) })} />
        </>
      )}
    </div>
  );
}
