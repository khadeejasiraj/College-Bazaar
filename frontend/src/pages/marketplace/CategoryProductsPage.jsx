import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FolderX } from 'lucide-react';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import Skeleton from '../../components/common/Skeleton';
import MarketplaceBrowser from '../../components/marketplace/MarketplaceBrowser';
import { categoryVisual } from '../../components/marketplace/categoryIcons';
import { useOptions } from '../../hooks/useOptions';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function CategoryProductsPage() {
  const { slug } = useParams();
  const { options, loading } = useOptions();
  const category = options?.categories.find((c) => c.slug === slug);
  useDocumentTitle(category?.name || 'Category');

  if (loading) return <Skeleton className="h-24 w-full rounded-2xl" />;
  if (!category) {
    return <EmptyState icon={FolderX} title="Category not found" description="This category doesn't exist." action={<Button to="/marketplace/categories">See all categories</Button>} />;
  }
  const { icon: Icon, tone } = categoryVisual(slug);
  return (
    <div>
      <Link to="/marketplace/categories" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"><ArrowLeft className="h-4 w-4" /> All categories</Link>
      <div className="mb-6 flex items-center gap-4">
        <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${tone}`}><Icon className="h-7 w-7" /></span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[1.7rem]">{category.name}</h1>
          {category.description && <p className="mt-0.5 text-sm text-muted">{category.description}</p>}
        </div>
      </div>
      <MarketplaceBrowser key={slug} mode="category" fixedCategory={slug} />
    </div>
  );
}
