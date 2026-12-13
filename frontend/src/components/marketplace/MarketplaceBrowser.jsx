import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, SearchX, Store } from 'lucide-react';
import Button from '../common/Button';
import Alert from '../common/Alert';
import EmptyState from '../common/EmptyState';
import Pagination from '../common/Pagination';
import Modal from '../common/Modal';
import ProductCard, { ProductCardSkeleton, ProductGrid } from '../products/ProductCard';
import SearchBar from './SearchBar';
import SortDropdown, { DEFAULT_SORT_OPTIONS } from './SortDropdown';
import FilterSidebar from './FilterSidebar';
import ActiveFilters from './ActiveFilters';
import { EMPTY_FILTERS, countActiveFilters, readFilters, writeFilters } from './filters';
import { useOptions } from '../../hooks/useOptions';
import { marketplaceService } from '../../services/marketplaceService';
import { getErrorMessage } from '../../services/api';

const PAGE_SIZE = 12;

/**
 * The shared product browser behind Browse, Search results and Category pages.
 * State lives in the URL; every change triggers ONE server request that
 * searches, filters, sorts and paginates in PostgreSQL.
 *
 * mode: 'browse' | 'search' (requires ?q=) | 'category' (fixedCategory slug)
 */
export default function MarketplaceBrowser({ mode = 'browse', fixedCategory = null }) {
  const [params, setParams] = useSearchParams();
  const { options } = useOptions();
  const [categories, setCategories] = useState(null);
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const [drawer, setDrawer] = useState(false);
  const [reload, setReload] = useState(0);
  const reqId = useRef(0);

  const filters = useMemo(() => readFilters(params), [params]);
  const search = params.get('q') || '';
  const sort = params.get('sort') || 'newest';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const active = countActiveFilters(filters, { ignoreCategory: Boolean(fixedCategory) });

  useEffect(() => {
    marketplaceService.categories().then((r) => setCategories(r.data.categories)).catch(() => setCategories(null));
  }, []);

  useEffect(() => {
    if (mode === 'search' && !search) { setState({ loading: false, data: null, error: null }); return; }
    const id = ++reqId.current; // drop responses from superseded requests
    setState((s) => ({ ...s, loading: true, error: null }));
    const q = {
      q: search || undefined,
      category: fixedCategory || filters.category.join(',') || undefined,
      condition: filters.condition.join(',') || undefined,
      listingType: filters.listingType.join(',') || undefined,
      minPrice: filters.minPrice || undefined,
      maxPrice: filters.maxPrice || undefined,
      department: filters.department || undefined,
      productAge: filters.productAge || undefined,
      sort,
      page,
      limit: PAGE_SIZE,
    };
    (mode === 'search' ? marketplaceService.search(q) : marketplaceService.products(q))
      .then((data) => id === reqId.current && setState({ loading: false, data, error: null }))
      .catch((e) => id === reqId.current && setState({ loading: false, data: null, error: getErrorMessage(e) }));
  }, [mode, fixedCategory, filters, search, sort, page, reload]);

  const update = (mutate) => setParams((prev) => { const next = new URLSearchParams(prev); mutate(next); return next; });
  const applyFilters = (f) => { setParams((prev) => writeFilters(prev, f)); setDrawer(false); };
  const clearFilters = () => { setParams((prev) => { const next = writeFilters(prev, EMPTY_FILTERS); return next; }); setDrawer(false); };
  const onSearch = (text) => update((n) => { text ? n.set('q', text) : n.delete('q'); n.delete('page'); });
  const removeFilter = (key, value) => {
    if (key === 'search') return onSearch('');
    const f = { ...filters };
    if (key === 'price') { f.minPrice = ''; f.maxPrice = ''; }
    else if (Array.isArray(f[key])) f[key] = f[key].filter((x) => x !== value);
    else f[key] = '';
    return applyFilters(f);
  };

  const products = state.data?.data.products || [];
  const meta = state.data?.meta;
  const sidebarProps = { value: filters, options, categories, onApply: applyFilters, onClear: clearFilters, fixedCategory: Boolean(fixedCategory) };

  return (
    <div>
      <SearchBar value={search} onSearch={onSearch} loading={state.loading && Boolean(search)} className="mb-4" />

      <div className="grid gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <div className="card sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto p-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink"><SlidersHorizontal className="h-4 w-4 text-brand-600" /> Filters {active > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-[11px] text-white">{active}</span>}</h2>
            <FilterSidebar {...sidebarProps} />
          </div>
        </aside>

        <section className="min-w-0" aria-live="polite">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted" data-testid="result-count">
              {state.loading && !state.data ? 'Loading products…' : meta ? <><b className="text-ink">{meta.total}</b> {meta.total === 1 ? 'product' : 'products'} found</> : ' '}
            </p>
            <div className="flex items-center gap-2">
              <Button variant="outline" className="lg:hidden" leftIcon={SlidersHorizontal} onClick={() => setDrawer(true)}>
                Filters{active > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-[11px] text-white">{active}</span>}
              </Button>
              <SortDropdown value={sort} onChange={(v) => update((n) => { n.set('sort', v); n.delete('page'); })} options={options?.sortOptions || DEFAULT_SORT_OPTIONS} />
            </div>
          </div>
          <div className="mb-4">
            <ActiveFilters filters={filters} search={mode === 'search' ? '' : search} options={options} categories={categories} hideCategory={Boolean(fixedCategory)} onRemove={removeFilter} onClearAll={() => { clearFilters(); if (mode !== 'search') onSearch(''); }} />
          </div>

          {mode === 'search' && !search ? (
            <EmptyState icon={Store} title="What are you looking for?" description="Type a product name, subject or keyword above, e.g. “engineering mathematics” or “scientific calculator”." />
          ) : state.error ? (
            <Alert tone="error" action={<Button size="sm" variant="outline" onClick={() => setReload((x) => x + 1)}>Retry</Button>}>{state.error}</Alert>
          ) : state.loading && !state.data ? (
            <ProductGrid narrow>{Array.from({ length: 6 }, (_, i) => <ProductCardSkeleton key={i} />)}</ProductGrid>
          ) : products.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title={search ? `No results for “${search}”` : 'No products match these filters'}
              description="Try different keywords, remove a filter or check back later as students list new items."
              action={(active > 0 || search) ? <Button variant="outline" onClick={() => { clearFilters(); onSearch(''); }}>Clear search & filters</Button> : null}
            />
          ) : (
            <div className={state.loading ? 'pointer-events-none opacity-60 transition-opacity' : 'transition-opacity'}>
              <ProductGrid narrow>{products.map((p) => <ProductCard key={p.id} product={p} to={search ? `/products/${p.id}?ref=search` : undefined} />)}</ProductGrid>
              <Pagination meta={meta} onPage={(p) => { update((n) => n.set('page', String(p))); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
            </div>
          )}
        </section>
      </div>

      <Modal open={drawer} onClose={() => setDrawer(false)} title="Filters"
        footer={<>
          <Button variant="outline" onClick={clearFilters}>Clear All Filters</Button>
          <Button type="submit" form="mobile-filters" leftIcon={SlidersHorizontal}>Apply Filters</Button>
        </>}>
        <FilterSidebar {...sidebarProps} footerless formId="mobile-filters" />
      </Modal>
    </div>
  );
}
