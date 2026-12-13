import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import Spinner from '../common/Spinner';

/**
 * Search input with a Search button, Enter-to-search and a clear (×) button.
 * Searching itself happens on the server; this only submits the text.
 */
export default function SearchBar({ value = '', onSearch, onClear, loading = false, placeholder = 'Search textbooks, calculators, lab coats…', size = 'md', className = '', autoFocus = false }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);

  const submit = (e) => {
    e.preventDefault();
    onSearch(text.trim());
  };
  const clear = () => {
    setText('');
    (onClear || onSearch)('');
  };
  const lg = size === 'lg';

  return (
    <form role="search" onSubmit={submit} className={`flex w-full gap-2 ${className}`}>
      <div className="relative min-w-0 flex-1">
        <Search className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted ${lg ? 'h-5 w-5' : 'h-4 w-4'}`} aria-hidden />
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={100}
          placeholder={placeholder}
          aria-label="Search products"
          autoFocus={autoFocus}
          className={`w-full rounded-xl border border-line bg-white pr-10 text-ink shadow-sm outline-none transition placeholder:text-muted/80 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 [&::-webkit-search-cancel-button]:hidden ${lg ? 'h-12 pl-11 text-base' : 'h-10 pl-10 text-sm'}`}
        />
        {loading ? (
          <Spinner className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-600" />
        ) : text ? (
          <button type="button" onClick={clear} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted hover:bg-gray-100 hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      <button type="submit" className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-600 font-semibold text-white shadow-sm shadow-brand-600/20 transition-colors hover:bg-brand-700 ${lg ? 'h-12 px-5 text-base' : 'h-10 px-4 text-sm'}`}>
        <Search className="h-4 w-4 sm:hidden" aria-hidden />
        <span className="max-sm:sr-only">Search</span>
      </button>
    </form>
  );
}
