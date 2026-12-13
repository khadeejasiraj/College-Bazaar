// Shared option lists. Departments and categories live in the database
// (seeded from these defaults) so admins can extend them later.

export const DEFAULT_DEPARTMENTS = [
  'Computer Science Engineering',
  'Electronics and Communication Engineering',
  'Electrical and Electronics Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Other',
];

export const DEFAULT_CATEGORIES = [
  { name: 'Textbooks and Notes', slug: 'textbooks-notes', description: 'Textbooks, reference books, handwritten or printed notes.' },
  { name: 'Electronics', slug: 'electronics', description: 'Calculators, laptops, phones, accessories and components.' },
  { name: 'Stationery', slug: 'stationery', description: 'Pens, drafters, notebooks, files and other supplies.' },
  { name: 'Lab Equipment', slug: 'lab-equipment', description: 'Lab coats, kits, glassware and lab manuals.' },
  { name: 'Engineering Tools', slug: 'engineering-tools', description: 'Drawing instruments, toolkits, multimeters and more.' },
  { name: 'Furniture', slug: 'furniture', description: 'Chairs, tables, shelves and hostel essentials.' },
  { name: 'Clothing', slug: 'clothing', description: 'Uniforms, jackets, ethnic wear and accessories.' },
  { name: 'Sports Equipment', slug: 'sports-equipment', description: 'Bats, rackets, balls, gym gear and more.' },
  { name: 'Other', slug: 'other', description: 'Anything that does not fit another category.' },
];

export const ACADEMIC_YEARS = [
  { value: 'FIRST_YEAR', label: 'First Year' },
  { value: 'SECOND_YEAR', label: 'Second Year' },
  { value: 'THIRD_YEAR', label: 'Third Year' },
  { value: 'FOURTH_YEAR', label: 'Fourth Year' },
];

export const PRODUCT_CONDITIONS = [
  { value: 'NEW', label: 'New', description: 'Unused, unopened or with original packaging and tags.' },
  { value: 'LIKE_NEW', label: 'Like New', description: 'Used only a few times. No visible wear or defects.' },
  { value: 'GOOD', label: 'Good', description: 'Normal signs of use such as light scratches or notes; works perfectly.' },
  { value: 'USED', label: 'Used', description: 'Clearly worn but fully usable. Mention any defects in the description.' },
];

export const LISTING_TYPES = [
  { value: 'FOR_SALE', label: 'For Sale', description: 'Sell the product for a price.' },
  { value: 'FOR_EXCHANGE', label: 'For Exchange', description: 'Swap it for another product. You may add an expected value.' },
  { value: 'FREE_DONATION', label: 'Free Donation', description: 'Give it away for free to a fellow student.' },
];

export const PRODUCT_STATUSES = ['ACTIVE', 'SOLD', 'ARCHIVED', 'DONATED', 'EXCHANGED'];
/** Statuses that mean the item has left the marketplace through a deal (terminal except manual SOLD). */
export const CLOSED_STATUSES = ['SOLD', 'DONATED', 'EXCHANGED'];

// ─── Module 3: discovery ──────────────────────────────────────────────────
export const SORT_OPTIONS = [
  { value: 'newest', label: 'Recently Added' },
  { value: 'oldest', label: 'Oldest First' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
];

/** Product-age filter buckets (months, inclusive bounds). */
export const PRODUCT_AGE_BUCKETS = [
  { value: 'UNDER_6M', label: 'Under 6 months', min: 0, max: 5 },
  { value: '6_12M', label: '6–12 months', min: 6, max: 12 },
  { value: '1_2Y', label: '1–2 years', min: 13, max: 24 },
  { value: 'OVER_2Y', label: 'Over 2 years', min: 25, max: null },
];

/**
 * Words ignored by keyword search because they describe *how* something is sold,
 * not *what* it is ("used laptop" → "laptop"). Condition is a separate filter.
 */
export const SEARCH_STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'for', 'with', 'in', 'on', 'to', 'my', 'is',
  'used', 'old', 'second', 'hand', 'secondhand', 'second-hand', 'buy', 'sell', 'cheap', 'want', 'need',
]);

// ─── Module 4: transactions ───────────────────────────────────────────────
export const LISTING_TO_REQUEST_TYPE = { FOR_SALE: 'PURCHASE', FOR_EXCHANGE: 'EXCHANGE', FREE_DONATION: 'DONATION' };
export const REQUEST_TO_CLOSED_STATUS = { PURCHASE: 'SOLD', EXCHANGE: 'EXCHANGED', DONATION: 'DONATED' };
export const OPEN_REQUEST_STATUSES = ['PENDING', 'ACCEPTED'];

export const MAX_PRICE = 1000000; // ₹10,00,000

export const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp'];
