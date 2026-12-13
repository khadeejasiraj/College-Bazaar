import { ArrowUpDown } from 'lucide-react';

export const DEFAULT_SORT_OPTIONS = [
  { value: 'newest', label: 'Recently Added' },
  { value: 'oldest', label: 'Oldest First' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
];

export default function SortDropdown({ value, onChange, options = DEFAULT_SORT_OPTIONS }) {
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Sort products</span>
      <ArrowUpDown className="pointer-events-none absolute left-3 h-4 w-4 text-muted" aria-hidden />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 cursor-pointer appearance-none rounded-xl border border-line bg-white pl-9 pr-8 text-sm font-medium text-ink shadow-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <svg className="pointer-events-none absolute right-3 h-4 w-4 text-muted" viewBox="0 0 20 20" fill="currentColor" aria-hidden><path d="M5.5 7.5 10 12l4.5-4.5" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" /></svg>
    </label>
  );
}
