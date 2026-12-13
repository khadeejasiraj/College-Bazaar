import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, PlusCircle, Store, Flame, Clock, LayoutGrid } from 'lucide-react';
import Button from '../../components/common/Button';
import Alert from '../../components/common/Alert';
import EmptyState from '../../components/common/EmptyState';
import Skeleton from '../../components/common/Skeleton';
import SearchBar from '../../components/marketplace/SearchBar';
import CategoryCard from '../../components/marketplace/CategoryCard';
import ProductCard, { ProductCardSkeleton, ProductGrid } from '../../components/products/ProductCard';
import { marketplaceService } from '../../services/marketplaceService';
import RecommendationSection from '../../components/ai/RecommendationSection';
import { getErrorMessage } from '../../services/api';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

function SectionHeader({ icon: Icon, title, description, to, linkLabel = 'View all' }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-ink"><Icon className="h-5 w-5 text-brand-600" />{title}</h2>
        {description && <p className="text-sm text-muted">{description}</p>}
      </div>
      {to && <Link to={to} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800">{linkLabel}<ArrowRight className="h-4 w-4" /></Link>}
    </div>
  );
}

function ProductSection({ items }) {
  if (!items) return <ProductGrid>{[0, 1, 2, 3].map((i) => <ProductCardSkeleton key={i} />)}</ProductGrid>;
  return <ProductGrid>{items.map((p) => <ProductCard key={p.id} product={p} />)}</ProductGrid>;
}

/** Module 3 marketplace home: hero search, category shortcuts, featured and recent listings (all live DB data). */
export default function MarketplaceHomePage() {
  useDocumentTitle('Marketplace');
  const navigate = useNavigate();
  const [data, setData] = useState({ categories: null, featured: null, recent: null });
  const [error, setError] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    setError(null);
    Promise.all([marketplaceService.categories(), marketplaceService.featured(4), marketplaceService.recent(8)])
      .then(([c, f, r]) => setData({ categories: c.data.categories, featured: f.data.products, recent: r.data.products }))
      .catch((e) => setError(getErrorMessage(e)));
  }, [reload]);

  const total = data.categories?.reduce((n, c) => n + c.productCount, 0);
  const empty = data.recent && data.recent.length === 0;

  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-600 to-secondary px-5 py-8 text-white sm:px-10 sm:py-12">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10" aria-hidden />
        <div className="absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-white/5" aria-hidden />
        <div className="relative max-w-3xl">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
            <Store className="h-3.5 w-3.5" /> {total === undefined ? 'College Bazaar Marketplace' : `${total} item${total === 1 ? '' : 's'} available right now`}
          </p>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">Find What You Need. Sell What You Don't.</h1>
          <p className="mt-3 text-base text-brand-100">Explore affordable products listed by students in your college community.</p>
          <div className="mt-6 max-w-2xl rounded-2xl bg-white/10 p-2 ring-1 ring-white/20 backdrop-blur-sm">
            <SearchBar size="lg" onSearch={(q) => navigate(q ? `/marketplace/search?q=${encodeURIComponent(q)}` : '/marketplace/browse')} />
          </div>
          <div className="mt-5 flex flex-col gap-2 min-[420px]:flex-row">
            <Button to="/marketplace/browse" variant="white" rightIcon={ArrowRight}>Browse Products</Button>
            <Button to="/products/new" className="border border-white/40 bg-white/10 text-white hover:bg-white/20" leftIcon={PlusCircle}>Add Product</Button>
          </div>
        </div>
      </section>

      {error && <Alert tone="error" action={<Button size="sm" variant="outline" onClick={() => setReload((x) => x + 1)}>Retry</Button>}>{error}</Alert>}

      <section>
        <SectionHeader icon={LayoutGrid} title="Featured categories" description="Jump straight to what you're looking for." to="/marketplace/categories" linkLabel="All categories" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.categories ? data.categories.map((c) => <CategoryCard key={c.slug} category={c} />) : Array.from({ length: 9 }, (_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}
        </div>
      </section>

      {empty ? (
        <EmptyState icon={Store} title="The marketplace is empty for now" description="No other students have listed products yet. Be the first. List something you no longer need!" action={<Button to="/products/new" leftIcon={PlusCircle}>List a product</Button>} />
      ) : (
        <>
          <RecommendationSection limit={4} />
          <section>
            <SectionHeader icon={Flame} title="Featured products" description="Popular listings students are requesting the most." to="/marketplace/browse" />
            <ProductSection items={data.featured} />
          </section>
          <section>
            <SectionHeader icon={Clock} title="Recently listed" description="Fresh listings from your campus." to="/marketplace/browse?sort=newest" />
            <ProductSection items={data.recent} />
          </section>
        </>
      )}
    </div>
  );
}
