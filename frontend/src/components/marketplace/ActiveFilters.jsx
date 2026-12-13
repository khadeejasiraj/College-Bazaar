import { X } from 'lucide-react';
import { formatINR } from '../../utils/format';

/** Removable chips for every applied filter (the "active filter indicators"). */
export default function ActiveFilters({ filters, search, options, categories, onRemove, onClearAll, hideCategory = false }) {
  const label = (list, v) => list?.find((x) => String(x.value ?? x.slug ?? x.id) === String(v))?.label || list?.find((x) => String(x.slug ?? x.id) === String(v))?.name || v;
  const chips = [];
  if (search) chips.push({ key: 'search', text: `“${search}”`, remove: () => onRemove('search') });
  if (!hideCategory) for (const c of filters.category) chips.push({ key: `c-${c}`, text: label(categories || options?.categories, c), remove: () => onRemove('category', c) });
  for (const c of filters.condition) chips.push({ key: `co-${c}`, text: label(options?.conditions, c), remove: () => onRemove('condition', c) });
  for (const t of filters.listingType) chips.push({ key: `t-${t}`, text: label(options?.listingTypes, t), remove: () => onRemove('listingType', t) });
  if (filters.minPrice !== '' || filters.maxPrice !== '') {
    const text = filters.minPrice !== '' && filters.maxPrice !== '' ? `${formatINR(filters.minPrice)} – ${formatINR(filters.maxPrice)}`
      : filters.minPrice !== '' ? `From ${formatINR(filters.minPrice)}` : `Up to ${formatINR(filters.maxPrice)}`;
    chips.push({ key: 'price', text, remove: () => onRemove('price') });
  }
  if (filters.department) {
    const d = options?.departments?.find((x) => String(x.id) === String(filters.department));
    chips.push({ key: 'dept', text: d ? d.name : 'Department', remove: () => onRemove('department') });
  }
  if (filters.productAge) chips.push({ key: 'age', text: label(options?.productAgeBuckets, filters.productAge), remove: () => onRemove('productAge') });
  if (!chips.length) return null;

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Active filters">
      {chips.map((c) => (
        <span key={c.key} className="inline-flex max-w-full items-center gap-1 rounded-full bg-brand-50 py-1 pl-3 pr-1.5 text-xs font-medium text-brand-800 ring-1 ring-inset ring-brand-200">
          <span className="truncate">{c.text}</span>
          <button type="button" onClick={c.remove} className="rounded-full p-0.5 hover:bg-brand-100" aria-label={`Remove filter ${c.text}`}><X className="h-3.5 w-3.5" /></button>
        </span>
      ))}
      {chips.length > 1 && <button type="button" onClick={onClearAll} className="text-xs font-semibold text-muted underline-offset-2 hover:text-ink hover:underline">Clear all</button>}
    </div>
  );
}
