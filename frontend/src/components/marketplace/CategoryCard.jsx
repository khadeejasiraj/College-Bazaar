import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { categoryVisual } from './categoryIcons';

export default function CategoryCard({ category, showDescription = false }) {
  const { icon: Icon, tone } = categoryVisual(category.slug);
  const n = category.productCount;
  return (
    <Link to={`/marketplace/categories/${category.slug}`} className="card group flex h-full items-center gap-4 p-4 transition-all hover:-translate-y-0.5 hover:shadow-pop">
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${tone} transition-transform group-hover:scale-105`}><Icon className="h-6 w-6" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-ink">{category.name}</span>
        {showDescription && category.description && <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{category.description}</span>}
        {n !== undefined && <span className="mt-0.5 block text-xs font-medium text-muted">{n === 0 ? 'No items yet' : `${n} item${n === 1 ? '' : 's'} available`}</span>}
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand-600" />
    </Link>
  );
}
