import { Sparkles, TrendingUp } from 'lucide-react';
import ProductCard from '../products/ProductCard';

/** Product card + why it is shown. `kind` is 'personalized' (AI) or 'popular' (not personalised). */
export default function RecommendedProductCard({ product, kind = 'personalized' }) {
  const reason = kind === 'personalized'
    ? product.recommendation?.reasons?.[0] || 'Related to your recent activity'
    : 'Popular on your campus right now';
  const Icon = kind === 'personalized' ? Sparkles : TrendingUp;
  return (
    <div data-testid={kind === 'personalized' ? 'recommended-card' : 'popular-card'} className="h-full">
      <ProductCard
        product={product}
        actions={
          <p className={`flex items-center gap-1.5 truncate text-xs font-medium ${kind === 'personalized' ? 'text-brand-700' : 'text-amber-700'}`}>
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden /> <span className="truncate">{reason}</span>
          </p>
        }
      />
    </div>
  );
}
