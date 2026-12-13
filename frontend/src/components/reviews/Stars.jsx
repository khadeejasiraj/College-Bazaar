import { useId } from 'react';
import { Star } from 'lucide-react';

/** Read-only star display (value may be fractional, e.g. 4.3). */
export function StarRating({ value, size = 'h-4 w-4', className = '' }) {
  const v = Number(value) || 0;
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`} role="img" aria-label={`${v.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, v - (i - 1)));
        return (
          <span key={i} className={`relative inline-block ${size}`}>
            <Star className={`absolute inset-0 ${size} text-gray-300`} aria-hidden />
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <Star className={`${size} fill-amber-400 text-amber-400`} aria-hidden />
            </span>
          </span>
        );
      })}
    </span>
  );
}

const WORDS = { 1: 'Poor', 2: 'Fair', 3: 'Good', 4: 'Very good', 5: 'Excellent' };

/** Accessible 1–5 star picker (a radio group: arrow keys work). */
export function StarInput({ value, onChange, error }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-ink">Rating <span className="text-red-500">*</span></legend>
      <div className="flex items-center gap-3">
        <div className="flex gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((i) => (
            <label key={i} className="cursor-pointer rounded-md p-0.5 focus-within:outline-2 focus-within:outline-brand-500">
              <input type="radio" className="sr-only" name={name} value={i} checked={value === i} onChange={() => onChange(i)} aria-label={`${i} star${i > 1 ? 's' : ''}`} />
              <Star className={`h-8 w-8 transition-colors ${i <= value ? 'fill-amber-400 text-amber-400' : 'text-gray-300 hover:text-amber-300'}`} aria-hidden />
            </label>
          ))}
        </div>
        <span className="text-sm font-medium text-muted" aria-live="polite">{value ? WORDS[value] : 'Choose 1–5 stars'}</span>
      </div>
      {error && <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>}
    </fieldset>
  );
}

/** Average + count (+ optional distribution bars). */
export function RatingSummary({ summary, showDistribution = false, compact = false }) {
  if (!summary) return null;
  if (!summary.count) return <p className="text-sm text-muted" data-testid="rating-summary">No reviews yet</p>;
  return (
    <div data-testid="rating-summary">
      <div className="flex items-center gap-2">
        <span className={`${compact ? 'text-sm' : 'text-2xl'} font-bold text-ink`}>{summary.average.toFixed(1)}</span>
        <StarRating value={summary.average} size={compact ? 'h-3.5 w-3.5' : 'h-5 w-5'} />
        <span className="text-sm text-muted">({summary.count} review{summary.count === 1 ? '' : 's'})</span>
      </div>
      {showDistribution && summary.distribution && (
        <ul className="mt-3 space-y-1.5" aria-label="Rating distribution">
          {[5, 4, 3, 2, 1].map((s) => {
            const n = summary.distribution[s] || 0;
            return (
              <li key={s} className="flex items-center gap-2 text-xs text-muted">
                <span className="w-10 shrink-0">{s} star</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                  <span className="block h-full rounded-full bg-amber-400" style={{ width: `${(n / summary.count) * 100}%` }} />
                </span>
                <span className="w-6 shrink-0 text-right text-ink">{n}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
