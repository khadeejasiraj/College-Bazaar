import { sendSuccess, paginationMeta, parsePagination } from '../utils/response.js';
import { serializeProduct } from '../utils/serializers.js';
import * as market from '../services/marketplace.service.js';
import { recordInteraction, recordSearch, track } from '../services/ai.service.js';

const filtersEcho = (q) => ({
  search: q.search || null,
  category: q.category || [],
  condition: q.condition || [],
  listingType: q.listingType || [],
  minPrice: q.minPrice ?? null,
  maxPrice: q.maxPrice ?? null,
  department: q.department ?? null,
  productAge: q.productAge || null,
  sort: q.sort,
});

/** GET /marketplace/products and GET /marketplace/search share this handler. */
export const products = async (req, res) => {
  const q = req.validatedQuery;
  const pg = parsePagination(q, { defaultLimit: 12, maxLimit: 48 });
  const { items, total, keywords } = await market.searchProducts(req.user, q, pg);
  // Module 6: remember what students search for (normalised keywords only), first page only.
  if (q.search && req.user.role === 'STUDENT' && pg.page === 1) track(recordSearch(req.user.id, q.search));
  return sendSuccess(res, {
    data: { products: items.map(serializeProduct), filters: filtersEcho(q), keywords },
    meta: paginationMeta(pg, total),
  });
};

export const productDetails = async (req, res) => {
  const { product, isOwner, myRequest, incomingOpen } = await market.getMarketplaceProduct(req.user, req.params.id);
  // Module 6: a student viewing someone else's listing is a recommendation signal (deduplicated).
  if (req.user.role === 'STUDENT' && !isOwner) {
    track(recordInteraction(req.user.id, product.id, 'VIEW'));
    if (req.query.ref === 'search') track(recordInteraction(req.user.id, product.id, 'SEARCH_CLICK'));
  }
  const reasons = [];
  if (isOwner) reasons.push('OWN_PRODUCT');
  if (product.status !== 'ACTIVE') reasons.push('UNAVAILABLE');
  if (myRequest) reasons.push('ALREADY_REQUESTED');
  if (req.user.role !== 'STUDENT') reasons.push('NOT_A_STUDENT');
  return sendSuccess(res, {
    data: {
      product: serializeProduct(product),
      isOwner,
      canRequest: reasons.length === 0,
      cannotRequestReasons: reasons,
      myRequest,
      incomingOpenRequests: isOwner ? incomingOpen : undefined,
    },
  });
};

export const categories = async (req, res) => {
  const list = await market.listCategoriesWithCounts(req.user);
  return sendSuccess(res, { data: { categories: list } });
};

export const featured = async (req, res) => {
  const items = await market.featuredProducts(req.user, req.validatedQuery.limit || 8);
  return sendSuccess(res, { data: { products: items.map(serializeProduct) } });
};

export const recent = async (req, res) => {
  const items = await market.recentProducts(req.user, req.validatedQuery.limit || 8);
  return sendSuccess(res, { data: { products: items.map(serializeProduct) } });
};

export const similar = async (req, res) => {
  const items = await market.similarProducts(req.user, req.params.productId, req.validatedQuery.limit || 8);
  return sendSuccess(res, { data: { products: items.map(serializeProduct) } });
};
