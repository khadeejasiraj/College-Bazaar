export default function Tabs({ tabs, value, onChange, label = 'Filter' }) {
  return (
    <div role="tablist" aria-label={label} className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
              active ? 'bg-brand-600 text-white shadow-sm' : 'bg-white text-muted ring-1 ring-line hover:text-ink hover:ring-gray-300'
            }`}
          >
            {t.label}
            {t.count !== undefined && (
              <span className={`rounded-full px-1.5 py-px text-xs ${active ? 'bg-white/20' : 'bg-gray-100 text-ink'}`}>{t.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
