import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Package, PlusCircle } from 'lucide-react';
import PageHeader from '../components/common/PageHeader';
import Tabs from '../components/common/Tabs';
import EmptyState from '../components/common/EmptyState';
import Pagination from '../components/common/Pagination';
import Alert from '../components/common/Alert';
import Button from '../components/common/Button';
import ProductCard, { ProductCardSkeleton, ProductGrid } from '../components/products/ProductCard';
import OwnerActions from '../components/products/OwnerActions';
import { useProductActions } from '../components/products/useProductActions';
import { productService } from '../services/productService';
import { getErrorMessage } from '../services/api';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const FILTERS = ['ALL', 'ACTIVE', 'SOLD', 'DONATED', 'EXCHANGED', 'ARCHIVED'];
const LABELS = { ALL: 'All', ACTIVE: 'Active', SOLD: 'Sold', DONATED: 'Donated', EXCHANGED: 'Exchanged', ARCHIVED: 'Archived' };
const EMPTY = {
  ALL: ['No listings yet', 'Add your first product and it will appear here.'],
  ACTIVE: ['No active listings', 'Listings that are visible to other students appear here.'],
  SOLD: ['Nothing sold yet', 'Listings you mark as sold will appear here.'],
  DONATED: ['Nothing donated yet', 'Items you give away through a completed donation request appear here.'],
  EXCHANGED: ['No exchanges yet', 'Items swapped through a completed exchange request appear here.'],
  ARCHIVED: ['No archived listings', 'Archived listings are hidden from others and appear here.'],
};

export default function MyListingsPage() {
  useDocumentTitle('My Listings');
  const [params, setParams] = useSearchParams();
  const status = FILTERS.includes(params.get('status')) ? params.get('status') : 'ALL';
  const page = Number(params.get('page')) || 1;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const reqId = useRef(0);
  const load = useCallback(() => {
    const id = ++reqId.current; // ignore responses from superseded requests
    setError(null);
    productService.myListings({ status, page, limit: 12 })
      .then((d) => id === reqId.current && setData(d))
      .catch((e) => id === reqId.current && setError(getErrorMessage(e)));
  }, [status, page]);

  useEffect(() => { setData(null); load(); }, [load]);

  const { request, dialog } = useProductActions({ onUpdated: load, onDeleted: load });
  const counts = data?.data.statusCounts;

  return (
    <div>
      <PageHeader title="My Listings" description="Manage everything you've posted." actions={<Button to="/products/new" leftIcon={PlusCircle}>Add Product</Button>} />
      <div className="mb-6">
        <Tabs label="Filter by status" value={status} onChange={(s) => setParams(s === 'ALL' ? {} : { status: s })}
          tabs={FILTERS.map((f) => ({ value: f, label: LABELS[f], count: counts?.[f] }))} />
      </div>
      {error ? (
        <Alert tone="error" action={<Button size="sm" variant="outline" onClick={load}>Retry</Button>}>{error}</Alert>
      ) : !data ? (
        <ProductGrid>{[0, 1, 2, 3].map((i) => <ProductCardSkeleton key={i} />)}</ProductGrid>
      ) : data.data.products.length === 0 ? (
        <EmptyState icon={Package} title={EMPTY[status][0]} description={EMPTY[status][1]}
          action={status === 'ALL' ? <Button to="/products/new" leftIcon={PlusCircle}>Add Product</Button> : <Button variant="outline" onClick={() => setParams({})}>Show all listings</Button>} />
      ) : (
        <>
          <ProductGrid>
            {data.data.products.map((p) => (
              <div key={p.id} className="flex flex-col">
                <ProductCard product={p} showStatus showSeller={false}
                  actions={
                    <OwnerActions product={p} request={request} compact />
                  } />
              </div>
            ))}
          </ProductGrid>
          <Pagination meta={data.meta} onPage={(pg) => setParams({ ...(status !== 'ALL' && { status }), page: String(pg) })} />
        </>
      )}
      {dialog}
    </div>
  );
}
