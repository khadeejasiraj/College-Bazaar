// URL ⇄ filter-state helpers. The URL is the single source of truth, so filtered
// views are shareable, survive refresh and work with the browser Back button.

export const EMPTY_FILTERS = { category: [], condition: [], listingType: [], minPrice: '', maxPrice: '', department: '', productAge: '' };
const LIST_KEYS = ['category', 'condition', 'listingType'];
const VALUE_KEYS = ['minPrice', 'maxPrice', 'department', 'productAge'];

const list = (v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);

export const readFilters = (params) => ({
  ...Object.fromEntries(LIST_KEYS.map((k) => [k, list(params.get(k))])),
  ...Object.fromEntries(VALUE_KEYS.map((k) => [k, params.get(k) || ''])),
});

/** Writes filters into a copy of `params`; page resets to 1 whenever filters change. */
export const writeFilters = (params, filters) => {
  const next = new URLSearchParams(params);
  for (const k of LIST_KEYS) (filters[k]?.length ? next.set(k, filters[k].join(',')) : next.delete(k));
  for (const k of VALUE_KEYS) (filters[k] !== '' && filters[k] !== undefined && filters[k] !== null ? next.set(k, String(filters[k])) : next.delete(k));
  next.delete('page');
  return next;
};

export const countActiveFilters = (f, { ignoreCategory = false } = {}) =>
  (ignoreCategory ? 0 : f.category.length) + f.condition.length + f.listingType.length +
  (f.minPrice !== '' || f.maxPrice !== '' ? 1 : 0) + (f.department ? 1 : 0) + (f.productAge ? 1 : 0);

/** Price inputs only make sense when items for sale can be in the results. */
export const priceApplies = (f) => !f.listingType.length || f.listingType.includes('FOR_SALE');

export const validatePrice = (f) => {
  const min = f.minPrice === '' ? null : Number(f.minPrice);
  const max = f.maxPrice === '' ? null : Number(f.maxPrice);
  if ((min !== null && (Number.isNaN(min) || min < 0)) || (max !== null && (Number.isNaN(max) || max < 0))) return 'Prices must be positive numbers.';
  if (min !== null && max !== null && min > max) return 'Minimum price cannot be more than the maximum.';
  return null;
};
