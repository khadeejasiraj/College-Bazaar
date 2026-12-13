import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Boxes, Eye, ImageOff, RotateCcw, Search, ShieldAlert, Trash2, X } from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import Tabs from '../../components/common/Tabs';
import Button from '../../components/common/Button';
import Skeleton from '../../components/common/Skeleton';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import { ListingTypeBadge, StatusBadge } from '../../components/products/ListingBadges';
import { ErrorAlert, OpenReportsBadge, RemovedBadge, useAdminData } from '../../components/admin/AdminUI';
import ProductModerationDialogs from '../../components/admin/ProductModerationDialogs';
import { adminService } from '../../services/adminService';
import { assetUrl } from '../../services/api';
import { useOptions } from '../../hooks/useOptions';
import { CLOSED_STATUSES, LISTING_TYPE_LABELS, formatDate, priceLabel } from '../../utils/format';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const STATUSES = ['ALL', 'ACTIVE', 'SOLD', 'DONATED', 'EXCHANGED', 'ARCHIVED'];
const LABEL = { ALL: 'All', ACTIVE: 'Active', SOLD: 'Sold', DONATED: 'Donated', EXCHANGED: 'Exchanged', ARCHIVED: 'Archived' };
const TYPES = ['FOR_SALE', 'FOR_EXCHANGE', 'FREE_DONATION'];

function Toggle({ checked, onChange, children }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium ring-1 transition-colors ${
        checked ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-white text-muted ring-line hover:text-ink hover:ring-gray-300'
      }`}>
      <span className={`h-2 w-2 shrink-0 rounded-full ${checked ? 'bg-red-500' : 'bg-gray-300'}`} aria-hidden />
      {children}
    </button>
  );
}

export default function AdminProductsPage() {
  useDocumentTitle('Products');
  const [params, setParams] = useSearchParams();
  const { options } = useOptions();
  const status = STATUSES.includes(params.get('status')) ? params.get('status') : 'ALL';
  const page = Number(params.get('page')) || 1;
  const search = params.get('q') || '';
  const categoryId = params.get('category') || '';
  const listingType = TYPES.includes(params.get('type')) ? params.get('type') : '';
  const reported = params.get('reported') === 'true';
  const removed = params.get('removed') === 'true';
  const sellerId = /^[0-9a-f-]{36}$/i.test(params.get('seller') || '') ? params.get('seller') : '';
  const [query, setQuery] = useState(search);
  const [modal, setModal] = useState(null); // { action, product }
  useEffect(() => setQuery(search), [search]);

  const { data, error, reload } = useAdminData(
    () => adminService.products({
      status, page, limit: 15,
      search: search || undefined,
      categoryId: categoryId || undefined,
      listingType: listingType || undefined,
      reported: reported ? 'true' : undefined,
      removed: removed ? 'true' : undefined,
      sellerId: sellerId || undefined,
    }),
    [status, page, search, categoryId, listingType, reported, removed, sellerId],
  );

  const update = (next) => {
    const m = { status, q: search, category: categoryId, type: listingType, reported, removed, seller: sellerId, page: 1, ...next };
    const out = {};
    if (m.status !== 'ALL') out.status = m.status;
    if (m.q) out.q = m.q;
    if (m.category) out.category = String(m.category);
    if (m.type) out.type = m.type;
    if (m.reported) out.reported = 'true';
    if (m.removed) out.removed = 'true';
    if (m.seller) out.seller = m.seller;
    if (m.page > 1) out.page = String(m.page);
    setParams(out);
  };
  const filtered = Boolean(search || categoryId || listingType || reported || removed || sellerId || status !== 'ALL');

  const actions = (p) => (
    <div className="flex flex-wrap gap-2 sm:justify-end">
      <Button size="sm" variant="outline" leftIcon={Eye} to={`/admin/products/${p.id}`}>View</Button>
      {!CLOSED_STATUSES.includes(p.status) && !p.removedByAdmin && (
        <Button size="sm" variant="danger-outline" leftIcon={Trash2} onClick={() => setModal({ action: 'REMOVE', product: p })}>Remove listing</Button>
      )}
      {p.removedByAdmin && p.status === 'ARCHIVED' && (
        <Button size="sm" variant="secondary" leftIcon={RotateCcw} onClick={() => setModal({ action: 'RESTORE', product: p })}>Restore listing</Button>
      )}
    </div>
  );

  return (
    <div>
      <PageHeader title="Product management" description="Search, review and moderate every listing on the marketplace." />
      <div className="mb-5 space-y-3">
        <Tabs value={status} label="Listing status" onChange={(s) => update({ status: s })} tabs={STATUSES.map((s) => ({ value: s, label: LABEL[s] }))} />
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <form onSubmit={(e) => { e.preventDefault(); update({ q: query.trim() }); }} className="relative w-full lg:w-80" role="search">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} maxLength={100} placeholder="Search title or seller…" aria-label="Search listings" className="field-input pl-10 pr-20" />
            <Button type="submit" size="sm" variant="secondary" className="absolute right-1.5 top-1/2 -translate-y-1/2">Search</Button>
          </form>
          <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
            <select value={categoryId} onChange={(e) => update({ category: e.target.value })} aria-label="Category" className="field-input min-w-0 py-2 sm:w-44">
              <option value="">All categories</option>
              {options?.categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={listingType} onChange={(e) => update({ type: e.target.value })} aria-label="Listing type" className="field-input min-w-0 py-2 sm:w-40">
              <option value="">All types</option>
              {TYPES.map((t) => <option key={t} value={t}>{LISTING_TYPE_LABELS[t]}</option>)}
            </select>
            <Toggle checked={reported} onChange={(v) => update({ reported: v })}>Reported</Toggle>
            <Toggle checked={removed} onChange={(v) => update({ removed: v })}>Removed by admin</Toggle>
          </div>
        </div>
        {sellerId && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            Showing listings by one seller.
            <Button size="sm" variant="ghost" leftIcon={X} onClick={() => update({ seller: '' })}>Show all sellers</Button>
          </p>
        )}
      </div>

      {error ? <ErrorAlert error={error} onRetry={reload} /> : !data ? (
        <div className="card space-y-3 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : data.data.products.length === 0 ? (
        <EmptyState icon={Boxes} title={filtered ? 'No matching listings' : 'No listings'}
          description={filtered ? 'Try a different search or clear the filters.' : 'Listings created by students will appear here.'}
          action={filtered ? <Button variant="outline" leftIcon={X} onClick={() => setParams({})}>Clear filters</Button> : null} />
      ) : (
        <>
          <ul className="card divide-y divide-line overflow-hidden">
            {data.data.products.map((p) => (
              <li key={p.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <Link to={`/admin/products/${p.id}`} className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-gray-100" aria-label={`View ${p.title}`}>
                    {p.primaryImage ? <img src={assetUrl(p.primaryImage)} alt="" className="h-full w-full object-cover" /> : <ImageOff className="m-5 h-6 w-6 text-muted" />}
                  </Link>
                  <div className="min-w-0">
                    <Link to={`/admin/products/${p.id}`} className="block truncate font-semibold text-ink hover:text-brand-700">{p.title}</Link>
                    <p className="truncate text-xs text-muted">{p.category?.name} · by {p.seller?.fullName} · {formatDate(p.createdAt)}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-ink">{priceLabel(p)}</span>
                      <ListingTypeBadge type={p.listingType} />
                      <StatusBadge status={p.status} />
                      {p.removedByAdmin && <RemovedBadge />}
                      <OpenReportsBadge count={p.openReports} />
                    </div>
                    {p.removedByAdmin && p.moderationReason && (
                      <p className="mt-1 line-clamp-2 break-words text-xs text-red-700"><ShieldAlert className="mr-1 inline h-3.5 w-3.5" aria-hidden />{p.moderationReason}</p>
                    )}
                  </div>
                </div>
                {actions(p)}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">{data.meta.total} listing{data.meta.total === 1 ? '' : 's'}</p>
          <Pagination meta={data.meta} onPage={(pg) => update({ page: pg })} />
        </>
      )}
      <ProductModerationDialogs action={modal?.action} product={modal?.product} onClose={() => setModal(null)}
        onDone={() => { setModal(null); reload({ silent: true }); }} />
    </div>
  );
}
