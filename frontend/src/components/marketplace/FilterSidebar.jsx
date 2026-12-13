import { useEffect, useState } from 'react';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import Button from '../common/Button';
import { EMPTY_FILTERS, priceApplies, validatePrice } from './filters';

function Section({ title, children }) {
  return (
    <fieldset className="border-b border-line py-4 first:pt-0 last:border-0 last:pb-0">
      <legend className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-muted">{title}</legend>
      {children}
    </fieldset>
  );
}

function Check({ checked, onChange, label, count }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-sm text-ink hover:bg-gray-50">
      <input type="checkbox" checked={checked} onChange={onChange} className="h-4 w-4 shrink-0 rounded border-gray-300 accent-brand-600" />
      <span className="flex-1 truncate">{label}</span>
      {count !== undefined && <span className="text-xs text-muted">{count}</span>}
    </label>
  );
}

/**
 * Filter panel. Edits a local draft; nothing is fetched until "Apply Filters".
 * `fixedCategory` hides the category section (category pages).
 */
export default function FilterSidebar({ value, options, categories, onApply, onClear, fixedCategory = false, footerless = false, formId }) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState(null);
  useEffect(() => { setDraft(value); setError(null); }, [value]);

  const toggle = (key, v) => setDraft((d) => ({ ...d, [key]: d[key].includes(v) ? d[key].filter((x) => x !== v) : [...d[key], v] }));
  const set = (key, v) => setDraft((d) => ({ ...d, [key]: v }));
  const showPrice = priceApplies(draft);

  const apply = (e) => {
    e?.preventDefault();
    const next = showPrice ? draft : { ...draft, minPrice: '', maxPrice: '' };
    const err = validatePrice(next);
    setError(err);
    if (!err) onApply(next);
  };

  const cats = categories || options?.categories || [];
  return (
    <form id={formId} onSubmit={apply} aria-label="Product filters">
      {!fixedCategory && (
        <Section title="Category">
          <div className="-mx-1.5 space-y-0.5">
            {cats.map((c) => <Check key={c.slug} label={c.name} count={c.productCount} checked={draft.category.includes(c.slug)} onChange={() => toggle('category', c.slug)} />)}
          </div>
        </Section>
      )}
      <Section title="Condition">
        <div className="-mx-1.5 grid grid-cols-2 gap-0.5">
          {(options?.conditions || []).map((c) => <Check key={c.value} label={c.label} checked={draft.condition.includes(c.value)} onChange={() => toggle('condition', c.value)} />)}
        </div>
      </Section>
      <Section title="Listing type">
        <div className="-mx-1.5 space-y-0.5">
          {(options?.listingTypes || []).map((t) => <Check key={t.value} label={t.label} checked={draft.listingType.includes(t.value)} onChange={() => toggle('listingType', t.value)} />)}
        </div>
      </Section>
      <Section title="Price range (₹)">
        {showPrice ? (
          <>
            <div className="flex items-center gap-2">
              <input type="number" inputMode="decimal" min="0" placeholder="Min" aria-label="Minimum price" value={draft.minPrice} onChange={(e) => set('minPrice', e.target.value)} className="field-input h-9 min-w-0 text-sm" />
              <span className="text-muted">–</span>
              <input type="number" inputMode="decimal" min="0" placeholder="Max" aria-label="Maximum price" value={draft.maxPrice} onChange={(e) => set('maxPrice', e.target.value)} className="field-input h-9 min-w-0 text-sm" />
            </div>
            <p className="mt-1.5 text-xs text-muted">Applies to items for sale.</p>
          </>
        ) : (
          <p className="text-xs text-muted">Price only applies to items for sale. Select “For Sale” to filter by price.</p>
        )}
        {error && <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">{error}</p>}
      </Section>
      <Section title="Seller department">
        <select value={draft.department} onChange={(e) => set('department', e.target.value)} className="field-input h-9 text-sm" aria-label="Seller department">
          <option value="">All departments</option>
          {(options?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </Section>
      <Section title="Product age">
        <select value={draft.productAge} onChange={(e) => set('productAge', e.target.value)} className="field-input h-9 text-sm" aria-label="Product age">
          <option value="">Any age</option>
          {(options?.productAgeBuckets || []).map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
        </select>
      </Section>
      {!footerless && (
        <div className="mt-4 flex flex-col gap-2">
          <Button type="submit" leftIcon={SlidersHorizontal}>Apply Filters</Button>
          <Button variant="ghost" leftIcon={RotateCcw} onClick={() => { setDraft(EMPTY_FILTERS); setError(null); onClear(); }}>Clear All Filters</Button>
        </div>
      )}
    </form>
  );
}
