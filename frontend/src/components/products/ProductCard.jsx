import { Link } from 'react-router-dom';
import { ImageOff, ArrowRight } from 'lucide-react';
import { assetUrl } from '../../services/api';
import { CONDITION_LABELS, formatDate, priceLabel, timeAgo } from '../../utils/format';
import Avatar from '../common/Avatar';
import { ListingTypeBadge, StatusBadge } from './ListingBadges';
import Skeleton from '../common/Skeleton';

/**
 * Reusable listing card. `actions` renders owner controls under the card;
 * `showStatus` shows the ACTIVE/SOLD/ARCHIVED badge.
 */
export default function ProductCard({ product, to, showStatus = false, showSeller = true, actions }) {
  const href = to || `/products/${product.id}`;
  const dim = product.status !== 'ACTIVE';
  const free = product.listingType === 'FREE_DONATION';
  return (
    <article className="card group flex h-full flex-col overflow-hidden transition-shadow hover:shadow-pop">
      <Link to={href} className="relative block aspect-[4/3] overflow-hidden bg-gray-100" tabIndex={-1} aria-hidden>
        {product.primaryImage ? (
          <img src={assetUrl(product.primaryImage)} alt="" loading="lazy" className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${dim ? 'opacity-70 grayscale-[35%]' : ''}`} />
        ) : (
          <div className="flex h-full items-center justify-center text-muted"><ImageOff className="h-8 w-8" /></div>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <ListingTypeBadge type={product.listingType} className="bg-white/95 shadow-sm" />
        </div>
        {(showStatus || product.status !== 'ACTIVE') && (
          <div className="absolute right-3 top-3"><StatusBadge status={product.status} className="bg-white/95 shadow-sm" /></div>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <p className={`text-lg font-bold ${free ? 'text-emerald-600' : product.listingType === 'FOR_EXCHANGE' ? 'text-sky-700' : 'text-ink'}`}>
            {priceLabel(product)}
          </p>
          <span className="mt-1 shrink-0 rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-ink">{CONDITION_LABELS[product.condition]}</span>
        </div>
        <h3 className="mt-1 line-clamp-2 min-h-[2.6em] text-[15px] font-semibold leading-snug text-ink">
          <Link to={href} className="hover:text-brand-700 focus:outline-none">{product.title}</Link>
        </h3>
        <p className="mt-1 truncate text-xs text-muted">
          {product.category?.name} · <span title={formatDate(product.createdAt)}>Posted {timeAgo(product.createdAt)}</span>
        </p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-xs text-muted">
          {showSeller && product.seller ? (
            <span className="flex min-w-0 items-center gap-1.5">
              <Avatar src={product.seller.profileImage} name={product.seller.fullName} size="xs" className="ring-0!" />
              <span className="truncate">{product.seller.fullName}</span>
            </span>
          ) : <span />}
          <Link to={href} className="inline-flex shrink-0 items-center gap-1 font-semibold text-brand-700 hover:text-brand-800">
            View details <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
      {actions && <div className="border-t border-line bg-gray-50/60 px-3 py-2.5">{actions}</div>}
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="card overflow-hidden">
      <Skeleton className="aspect-[4/3] rounded-none" />
      <div className="space-y-2.5 p-4">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="mt-3 h-3 w-3/4" />
      </div>
    </div>
  );
}

/** `narrow` is for grids that sit next to a sidebar (e.g. the marketplace filters). */
export function ProductGrid({ children, narrow = false }) {
  const cols = narrow ? 'min-[480px]:grid-cols-2 xl:grid-cols-3' : 'min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';
  return <div className={`grid grid-cols-1 gap-5 ${cols}`}>{children}</div>;
}
