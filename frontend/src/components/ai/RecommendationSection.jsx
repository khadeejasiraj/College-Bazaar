import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Compass, Sparkles, TrendingUp } from 'lucide-react';
import RecommendedProductCard from './RecommendedProductCard';
import { ProductCardSkeleton, ProductGrid } from '../products/ProductCard';
import { aiService } from '../../services/aiService';
import { getErrorCode } from '../../services/api';

function Header({ icon: Icon, title, badge, description, to }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold text-ink">
          <Icon className="h-5 w-5 text-brand-600" aria-hidden /> {title}
          {badge}
        </h2>
        <p className="text-sm text-muted">{description}</p>
      </div>
      {to && <Link to={to} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800">See all <ArrowRight className="h-4 w-4" /></Link>}
    </div>
  );
}

/**
 * Module 6 recommendations. "Recommended For You" is shown only when the AI service
 * returns personalised results from the student's own activity; otherwise we say so
 * honestly and show "Popular in Your Campus", clearly labelled as NOT personalised.
 */
export default function RecommendationSection({ limit = 4, alwaysShowPopular = false, seeAllLink = '/marketplace/recommended' }) {
  const [rec, setRec] = useState({ loading: true });
  const [popular, setPopular] = useState(null);

  useEffect(() => {
    let alive = true;
    aiService.recommendations(limit)
      .then((r) => alive && setRec({ loading: false, ...r.data }))
      .catch((e) => alive && setRec({ loading: false, personalized: false, products: [], unavailable: getErrorCode(e) === 'AI_SERVICE_UNAVAILABLE', failed: true }));
    aiService.popular(limit).then((r) => alive && setPopular(r.data.products)).catch(() => alive && setPopular([]));
    return () => { alive = false; };
  }, [limit]);

  const personalized = rec.personalized && rec.products?.length > 0;
  const showPopular = alwaysShowPopular || (!rec.loading && !personalized);

  return (
    <div className="space-y-8">
      <section aria-labelledby="recommended-heading" data-testid="recommended-section">
        <Header
          icon={Sparkles}
          title={<span id="recommended-heading">Recommended For You</span>}
          badge={personalized && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700 ring-1 ring-brand-200">Personalised · AI</span>}
          description={personalized
            ? 'Picked by our content-based model (TF-IDF similarity) from the products you viewed, searched for and requested.'
            : 'Suggestions based on your own activity in College Bazaar.'}
          to={personalized ? seeAllLink : undefined}
        />
        {rec.loading ? (
          <ProductGrid>{Array.from({ length: limit }, (_, i) => <ProductCardSkeleton key={i} />)}</ProductGrid>
        ) : personalized ? (
          <ProductGrid>{rec.products.map((p) => <RecommendedProductCard key={p.id} product={p} />)}</ProductGrid>
        ) : (
          <div className="flex items-start gap-3 rounded-2xl border border-dashed border-brand-200 bg-brand-50/50 p-5" data-testid="recommendation-empty">
            <Compass className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden />
            <div className="text-sm">
              <p className="font-semibold text-ink">
                {rec.unavailable ? 'Personalised recommendations are temporarily unavailable.' : 'Explore products to receive more personalized recommendations.'}
              </p>
              <p className="mt-0.5 text-muted">
                {rec.unavailable
                  ? 'The AI service is offline. Popular listings are shown below in the meantime.'
                  : 'View, search for and request items you like, and we will suggest similar listings here.'}
              </p>
            </div>
          </div>
        )}
      </section>

      {showPopular && (
        <section aria-labelledby="popular-heading" data-testid="popular-section">
          <Header
            icon={TrendingUp}
            title={<span id="popular-heading">Popular in Your Campus</span>}
            badge={<span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">Not personalised</span>}
            description="The most requested and most viewed listings from the last 30 days."
          />
          {popular === null ? (
            <ProductGrid>{Array.from({ length: limit }, (_, i) => <ProductCardSkeleton key={i} />)}</ProductGrid>
          ) : popular.length ? (
            <ProductGrid>{popular.map((p) => <RecommendedProductCard key={p.id} product={p} kind="popular" />)}</ProductGrid>
          ) : (
            <p className="text-sm text-muted">No listings from other students yet.</p>
          )}
        </section>
      )}
    </div>
  );
}
