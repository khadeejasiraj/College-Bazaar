// Module 3 — Product Discovery & Search.
// Every query runs in PostgreSQL through Prisma (parameterised; no string-built SQL),
// with server-side filtering, sorting and pagination.
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { OPEN_REQUEST_STATUSES, PRODUCT_AGE_BUCKETS, SEARCH_STOPWORDS } from '../config/constants.js';
import { productInclude } from './product.service.js';

/**
 * Base visibility rule for the marketplace: ACTIVE listings whose seller is an
 * APPROVED student. The viewer's own listings are excluded: you cannot buy from
 * or exchange with yourself.
 */
export const marketplaceBase = (viewer) => ({
  status: 'ACTIVE',
  seller: { role: 'STUDENT', verificationStatus: 'APPROVED', accountStatus: 'ACTIVE' }, // Module 7: suspended sellers' listings are hidden
  ...(viewer?.role === 'STUDENT' ? { sellerId: { not: viewer.id } } : {}),
});

/**
 * Splits a search phrase into keywords: lower-cased, stop-words removed
 * ("used laptop" → ["laptop"]), simple plural folding ("books" → "book", which
 * still matches "books" because matching is substring-based). If every word is a
 * stop-word, the raw words are used so the search never silently becomes "match all".
 */
export const tokenize = (phrase) => {
  const words = String(phrase || '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}+#.-]+/u)
    .map((w) => w.replace(/^[.-]+|[.-]+$/g, ''))
    .filter(Boolean);
  const meaningful = words.filter((w) => !SEARCH_STOPWORDS.has(w));
  const chosen = (meaningful.length ? meaningful : words).map((w) => (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
  return [...new Set(chosen)].slice(0, 8);
};

/** Each keyword must match the title, description or category name (case-insensitive, partial). */
const keywordConditions = (search) =>
  tokenize(search).map((t) => ({
    OR: [
      { title: { contains: t, mode: 'insensitive' } },
      { description: { contains: t, mode: 'insensitive' } },
      { category: { name: { contains: t, mode: 'insensitive' } } },
    ],
  }));

const ORDER_BY = {
  newest: [{ createdAt: 'desc' }, { id: 'desc' }],
  oldest: [{ createdAt: 'asc' }, { id: 'asc' }],
  // Exchange listings have no price (NULL) so they go last in both directions.
  price_asc: [{ sellingPrice: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }, { id: 'desc' }],
  price_desc: [{ sellingPrice: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }, { id: 'desc' }],
};

/** Builds the Prisma `where` for a validated marketplace query. All filters combine with AND. */
export const buildMarketplaceWhere = (viewer, q = {}) => {
  const and = [...keywordConditions(q.search)];

  if (q.category?.length) {
    const ids = q.category.filter((c) => /^\d+$/.test(c)).map(Number);
    const slugs = q.category.filter((c) => !/^\d+$/.test(c));
    and.push({ OR: [...(ids.length ? [{ categoryId: { in: ids } }] : []), ...(slugs.length ? [{ category: { slug: { in: slugs } } }] : [])] });
  }
  if (q.condition?.length) and.push({ condition: { in: q.condition } });
  if (q.department) and.push({ seller: { departmentId: q.department } });
  if (q.productAge) {
    const b = PRODUCT_AGE_BUCKETS.find((x) => x.value === q.productAge);
    and.push({ productAgeMonths: { gte: b.min, ...(b.max !== null ? { lte: b.max } : {}) } });
  }

  // Price range applies to PAID listings. With no listing-type filter it narrows
  // results to items for sale; if other listing types are explicitly selected
  // they are kept, unaffected by the price range.
  const hasPrice = q.minPrice !== undefined || q.maxPrice !== undefined;
  const types = q.listingType?.length ? q.listingType : null;
  if (hasPrice) {
    const paid = {
      listingType: 'FOR_SALE',
      sellingPrice: { ...(q.minPrice !== undefined ? { gte: q.minPrice } : {}), ...(q.maxPrice !== undefined ? { lte: q.maxPrice } : {}) },
    };
    const others = (types || []).filter((t) => t !== 'FOR_SALE');
    and.push(others.length ? { OR: [paid, { listingType: { in: others } }] } : paid);
  } else if (types) {
    and.push({ listingType: { in: types } });
  }

  return { ...marketplaceBase(viewer), ...(and.length ? { AND: and } : {}) };
};

export const searchProducts = async (viewer, q, { skip, limit }) => {
  const where = buildMarketplaceWhere(viewer, q);
  const [items, total] = await Promise.all([
    prisma.product.findMany({ where, include: productInclude, orderBy: ORDER_BY[q.sort || 'newest'], skip, take: limit }),
    prisma.product.count({ where }),
  ]);
  return { items, total, keywords: tokenize(q.search) };
};

/** Categories with the number of products currently available to this viewer. */
export const listCategoriesWithCounts = async (viewer) => {
  const cats = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      _count: { select: { products: { where: marketplaceBase(viewer) } } },
    },
  });
  return cats.map(({ _count, ...c }) => ({ ...c, productCount: _count.products }));
};

export const getCategoryBySlug = async (slug) => {
  const cat = await prisma.category.findFirst({ where: { slug, isActive: true }, select: { id: true, name: true, slug: true, description: true } });
  if (!cat) throw ApiError.notFound('This category does not exist.', 'CATEGORY_NOT_FOUND');
  return cat;
};

export const recentProducts = (viewer, limit = 8) =>
  prisma.product.findMany({ where: marketplaceBase(viewer), include: productInclude, orderBy: ORDER_BY.newest, take: limit });

/**
 * Featured = real listings chosen by a documented rule (no hand-picked or fake data):
 * the most-requested active listings, taking one per category first so the
 * section shows variety, then topping up by popularity / recency.
 */
export const featuredProducts = async (viewer, limit = 8) => {
  const pool = await prisma.product.findMany({
    where: marketplaceBase(viewer),
    include: productInclude,
    orderBy: [{ requests: { _count: 'desc' } }, { createdAt: 'desc' }, { id: 'desc' }],
    take: 48,
  });
  const picked = [];
  const seen = new Set();
  for (const p of pool) {
    if (picked.length >= limit) break;
    if (!seen.has(p.categoryId)) {
      seen.add(p.categoryId);
      picked.push(p);
    }
  }
  for (const p of pool) {
    if (picked.length >= limit) break;
    if (!picked.includes(p)) picked.push(p);
  }
  return picked;
};

/**
 * Product details as seen from the marketplace. ACTIVE and closed (sold/donated/
 * exchanged) listings are visible to approved users; ARCHIVED listings and
 * listings of sellers who are no longer approved are visible only to the owner/admin.
 * Also returns the viewer's own open request on the product, if any.
 */
export const getMarketplaceProduct = async (viewer, id) => {
  const product = await prisma.product.findUnique({ where: { id }, include: productInclude });
  const isOwner = product?.sellerId === viewer.id;
  const privileged = viewer.role === 'ADMIN' || isOwner;
  if (!product || (!privileged && (product.status === 'ARCHIVED' || product.seller.verificationStatus !== 'APPROVED' || product.seller.accountStatus !== 'ACTIVE'))) {
    throw ApiError.notFound('This listing does not exist or was removed.', 'PRODUCT_NOT_FOUND');
  }
  let myRequest = null;
  let incomingOpen = 0;
  if (viewer.role === 'STUDENT') {
    if (isOwner) {
      incomingOpen = await prisma.transactionRequest.count({ where: { productId: id, status: { in: OPEN_REQUEST_STATUSES } } });
    } else {
      myRequest = await prisma.transactionRequest.findFirst({
        where: { productId: id, requesterId: viewer.id, status: { in: OPEN_REQUEST_STATUSES } },
        select: { id: true, status: true, requestType: true, createdAt: true },
      });
    }
  }
  return { product, isOwner, myRequest, incomingOpen };
};

/**
 * Basic (non-AI) similar products: other available listings in the same category,
 * ranked by same condition, then same listing type, then recency.
 * Module 6 will replace the ranking with learned recommendations.
 */
export const similarProducts = async (viewer, productId, limit = 8) => {
  const { product } = await getMarketplaceProduct(viewer, productId);
  const pool = await prisma.product.findMany({
    where: { ...marketplaceBase(viewer), categoryId: product.categoryId, id: { not: product.id } },
    include: productInclude,
    orderBy: ORDER_BY.newest,
    take: 40,
  });
  const score = (p) => (p.condition === product.condition ? 2 : 0) + (p.listingType === product.listingType ? 1 : 0);
  return pool
    .map((p, i) => ({ p, s: score(p), i }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.p);
};
