import { prisma } from '../config/prisma.js';
import { config } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { CLOSED_STATUSES, OPEN_REQUEST_STATUSES } from '../config/constants.js';
import { deleteImages, uploadImages } from './storage.service.js';
import { cancelOpenRequestsForProducts } from './request.service.js';
import { emitEvent } from './events.service.js';

export const productInclude = {
  category: true,
  images: { orderBy: { position: 'asc' } },
  seller: { include: { department: true } },
};

const fieldError = (field, message) => ApiError.badRequest(message, 'INVALID_PRICE', [{ field, message }]);

/**
 * Listing-type price rules (mirrored by the frontend and by a DB CHECK constraint):
 *  FOR_SALE      → sellingPrice required and > 0; no expectedValue
 *  FOR_EXCHANGE  → no sellingPrice; optional expectedValue ≥ 0
 *  FREE_DONATION → sellingPrice must be 0 (stored as 0); no expectedValue
 */
export const resolvePricing = ({ listingType, sellingPrice, expectedValue }) => {
  const has = (v) => v !== null && v !== undefined;
  switch (listingType) {
    case 'FOR_SALE':
      if (!has(sellingPrice)) throw fieldError('sellingPrice', 'Selling price is required for items for sale.');
      if (sellingPrice <= 0) throw fieldError('sellingPrice', 'Selling price must be greater than zero.');
      if (has(expectedValue)) throw fieldError('expectedValue', 'Expected value only applies to exchange listings.');
      return { sellingPrice, expectedValue: null };
    case 'FOR_EXCHANGE':
      if (has(sellingPrice)) throw fieldError('sellingPrice', 'Exchange listings do not have a selling price.');
      return { sellingPrice: null, expectedValue: has(expectedValue) ? expectedValue : null };
    case 'FREE_DONATION':
      if (has(sellingPrice) && sellingPrice !== 0) throw fieldError('sellingPrice', 'Free donations must have a price of 0.');
      if (has(expectedValue)) throw fieldError('expectedValue', 'Expected value only applies to exchange listings.');
      return { sellingPrice: 0, expectedValue: null };
    default:
      throw ApiError.badRequest('Please select a valid listing type.', 'VALIDATION_ERROR');
  }
};

const ensureCategory = async (categoryId) => {
  const cat = await prisma.category.findFirst({ where: { id: categoryId, isActive: true } });
  if (!cat) {
    throw ApiError.badRequest('Please select a valid category.', 'INVALID_CATEGORY', [
      { field: 'categoryId', message: 'Please select a valid category.' },
    ]);
  }
};

export const createProduct = async (seller, data, files) => {
  if (!files?.length) {
    throw ApiError.badRequest('Please add at least one product image.', 'IMAGES_REQUIRED', [
      { field: 'images', message: 'Please add at least one product image.' },
    ]);
  }
  await ensureCategory(data.categoryId);
  const pricing = resolvePricing(data);

  const uploaded = await uploadImages(files, 'products');
  let product;
  try {
    product = await prisma.product.create({
      data: {
        title: data.title,
        description: data.description,
        categoryId: data.categoryId,
        condition: data.condition,
        listingType: data.listingType,
        originalPrice: data.originalPrice ?? null,
        ...pricing,
        productAgeMonths: data.productAgeMonths,
        pickupDetails: data.pickupDetails ?? null,
        sellerId: seller.id, // always from the authenticated user, never from the body
        status: 'ACTIVE',
        images: {
          create: uploaded.map((img, i) => ({
            imageUrl: img.url,
            cloudinaryPublicId: img.publicId,
            storageProvider: img.provider,
            position: i,
            isPrimary: i === 0,
          })),
        },
      },
      include: productInclude,
    });
  } catch (err) {
    await deleteImages(uploaded); // avoid orphaned uploads
    throw err;
  }
  // Module 6: link the AI price suggestion (if any) to the listing. The listing price is
  // always the seller's own; we only record whether it matched the suggestion.
  if (data.pricePredictionId) {
    const used = product.sellingPrice !== null && product.sellingPrice !== undefined;
    await prisma.$executeRaw`
      UPDATE "PricePrediction"
      SET "productId" = ${product.id}::uuid,
          "suggestionUsed" = ${used} AND "predictedPrice" = ${product.sellingPrice ?? null}::numeric
      WHERE "id" = ${data.pricePredictionId}::uuid AND "userId" = ${seller.id}::uuid AND "productId" IS NULL`.catch((e) =>
      console.error('[ai] could not link price prediction:', e.message),
    );
  }
  // Module 8: lets interested students know (notification.listeners.js, throttled + preference-checked).
  emitEvent('product.created', { productId: product.id, sellerId: seller.id });
  return product;
};

export const findProductOr404 = async (id) => {
  const product = await prisma.product.findUnique({ where: { id }, include: productInclude });
  if (!product) throw ApiError.notFound('This listing does not exist or was removed.', 'PRODUCT_NOT_FOUND');
  return product;
};

const assertOwner = (product, user) => {
  if (product.sellerId !== user.id) {
    throw ApiError.forbidden('You can only manage your own listings.', 'NOT_PRODUCT_OWNER');
  }
};

/** Who may view a listing: ACTIVE/SOLD → any approved user; ARCHIVED → owner or admin only. */
export const getVisibleProduct = async (id, user) => {
  const product = await findProductOr404(id);
  const privileged = user.role === 'ADMIN' || product.sellerId === user.id;
  if ((product.status === 'ARCHIVED' || product.seller?.accountStatus !== 'ACTIVE') && !privileged) {
    throw ApiError.notFound('This listing does not exist or was removed.', 'PRODUCT_NOT_FOUND');
  }
  return product;
};

export const updateProduct = async (user, id, patch, files = []) => {
  const product = await findProductOr404(id);
  assertOwner(product, user);
  if (CLOSED_STATUSES.includes(product.status)) {
    throw ApiError.conflict('Completed listings (sold, donated or exchanged) are kept as a record and cannot be edited.', 'PRODUCT_SOLD');
  }
  if (patch.categoryId !== undefined) await ensureCategory(patch.categoryId);

  // Pricing: if the listing type changes, previous prices are not carried over.
  const listingType = patch.listingType ?? product.listingType;
  const typeChanged = listingType !== product.listingType;
  // Changing sale ↔ exchange ↔ donation would invalidate requests students already sent.
  if (typeChanged) {
    const open = await prisma.transactionRequest.count({ where: { productId: id, status: { in: OPEN_REQUEST_STATUSES } } });
    if (open) {
      throw ApiError.conflict('This listing has open requests, so its listing type cannot be changed. Respond to the requests first.', 'OPEN_REQUESTS_EXIST');
    }
  }
  const pick = (key) => (key in patch ? patch[key] : typeChanged ? null : product[key] === null ? null : Number(product[key]));
  const pricing = resolvePricing({ listingType, sellingPrice: pick('sellingPrice'), expectedValue: pick('expectedValue') });

  // Images
  const removeIds = new Set(patch.removeImageIds || []);
  for (const rid of removeIds) {
    if (!product.images.some((img) => img.id === rid)) {
      throw ApiError.badRequest('One of the images to remove does not belong to this listing.', 'INVALID_IMAGE');
    }
  }
  const kept = product.images.filter((img) => !removeIds.has(img.id));
  const removed = product.images.filter((img) => removeIds.has(img.id));
  const total = kept.length + files.length;
  if (total < 1) throw ApiError.badRequest('A listing needs at least one image.', 'IMAGES_REQUIRED', [{ field: 'images', message: 'A listing needs at least one image.' }]);
  if (total > config.MAX_PRODUCT_IMAGES) {
    throw ApiError.badRequest(`A listing can have at most ${config.MAX_PRODUCT_IMAGES} images.`, 'TOO_MANY_IMAGES');
  }

  const uploaded = files.length ? await uploadImages(files, 'products') : [];
  const data = {};
  for (const key of ['title', 'description', 'categoryId', 'condition', 'productAgeMonths']) {
    if (patch[key] !== undefined) data[key] = patch[key];
  }
  for (const key of ['originalPrice', 'pickupDetails']) if (key in patch) data[key] = patch[key] ?? null;
  data.listingType = listingType;
  Object.assign(data, pricing);

  try {
    const updated = await prisma.$transaction(async (tx) => {
      if (removed.length) await tx.productImage.deleteMany({ where: { id: { in: removed.map((r) => r.id) }, productId: id } });
      // Re-number kept images, then append new ones; first image is primary.
      for (const [i, img] of kept.entries()) {
        await tx.productImage.update({ where: { id: img.id }, data: { position: i, isPrimary: i === 0 } });
      }
      if (uploaded.length) {
        await tx.productImage.createMany({
          data: uploaded.map((img, j) => ({
            productId: id,
            imageUrl: img.url,
            cloudinaryPublicId: img.publicId,
            storageProvider: img.provider,
            position: kept.length + j,
            isPrimary: kept.length + j === 0,
          })),
        });
      }
      return tx.product.update({ where: { id }, data, include: productInclude });
    });
    await deleteImages(removed.map((r) => ({ publicId: r.cloudinaryPublicId, provider: r.storageProvider })));
    return updated;
  } catch (err) {
    await deleteImages(uploaded);
    throw err;
  }
};

/**
 * Deletion policy: ACTIVE and ARCHIVED listings with NO transaction requests are
 * permanently deleted (DB rows + stored images). Sold/donated/exchanged listings,
 * and any listing that has ever received or been offered in a request, are kept
 * so transaction history stays intact (Module 8 reviews/analytics); archive them instead.
 */
export const deleteProduct = async (user, id) => {
  const product = await findProductOr404(id);
  assertOwner(product, user);
  if (CLOSED_STATUSES.includes(product.status)) {
    throw ApiError.conflict('Completed listings are kept for transaction history and cannot be deleted.', 'PRODUCT_SOLD');
  }
  // Module 7: evidence is kept while a moderator is involved.
  if (product.removedByAdminAt) {
    throw ApiError.conflict('This listing was removed by an administrator and is kept as a moderation record.', 'PRODUCT_UNDER_MODERATION');
  }
  const openReports = await prisma.report.count({ where: { productId: id, status: { in: ['PENDING', 'UNDER_REVIEW'] } } });
  if (openReports) {
    throw ApiError.conflict('This listing has been reported and is being reviewed, so it cannot be deleted right now. You can archive it.', 'PRODUCT_UNDER_MODERATION');
  }
  const linked = await prisma.transactionRequest.count({
    where: { OR: [{ productId: id }, { exchangeOffer: { offeredProductId: id } }] },
  });
  if (linked) {
    throw ApiError.conflict(
      'This listing is part of request history, so it cannot be deleted. Archive it instead to hide it.',
      'HAS_TRANSACTION_HISTORY',
    );
  }
  await prisma.product.delete({ where: { id } }); // images cascade in DB
  await deleteImages(product.images.map((r) => ({ publicId: r.cloudinaryPublicId, provider: r.storageProvider })));
};

/**
 * Manual seller status transitions. DONATED and EXCHANGED are set only by a
 * completed transaction (Module 4) and are final. A manual SOLD (sold outside the
 * app) can be undone, but a SOLD produced by a completed purchase cannot.
 */
const SELLER_TRANSITIONS = {
  ACTIVE: ['SOLD', 'ARCHIVED'],
  ARCHIVED: ['ACTIVE'],
  SOLD: ['ACTIVE'],
  DONATED: [],
  EXCHANGED: [],
};

const CLOSE_REASON = {
  SOLD: 'The seller marked this item as sold.',
  ARCHIVED: 'The seller archived this listing.',
};

export const changeProductStatus = async (user, id, status) => {
  const product = await findProductOr404(id);
  assertOwner(product, user);
  if (product.status === status) return product;
  if (product.removedByAdminAt) {
    throw ApiError.forbidden('An administrator removed this listing, so only an administrator can restore it.', 'PRODUCT_REMOVED_BY_ADMIN');
  }
  if (!SELLER_TRANSITIONS[product.status]?.includes(status)) {
    throw ApiError.badRequest(`A ${product.status.toLowerCase()} listing cannot be changed to ${status.toLowerCase()}.`, 'INVALID_STATUS_TRANSITION');
  }
  if (product.status === 'SOLD' && status === 'ACTIVE') {
    const completed = await prisma.transactionRequest.count({ where: { productId: id, status: 'COMPLETED' } });
    if (completed) {
      throw ApiError.conflict('This item was sold through College Bazaar, so the sale is final.', 'TRANSACTION_COMPLETED');
    }
  }
  const { updated, cancelled } = await prisma.$transaction(async (tx) => {
    // Conditional update: fails cleanly if a transaction closed the product meanwhile.
    const res = await tx.product.updateMany({
      where: { id, status: product.status },
      data: {
        status,
        soldAt: status === 'SOLD' ? new Date() : status === 'ACTIVE' ? null : product.soldAt,
        archivedAt: status === 'ARCHIVED' ? new Date() : status === 'ACTIVE' ? null : product.archivedAt,
      },
    });
    if (res.count !== 1) throw ApiError.conflict('This listing was just updated. Please refresh and try again.', 'PRODUCT_STATE_CHANGED');
    // Leaving the marketplace closes every open request involving this product.
    const closed = status === 'ACTIVE' ? [] : await cancelOpenRequestsForProducts(tx, [id], { reason: CLOSE_REASON[status], actorId: user.id });
    return { updated: await tx.product.findUnique({ where: { id }, include: productInclude }), cancelled: closed };
  });
  for (const r of cancelled) emitEvent('request.cancelled', { requestId: r.id, actorId: user.id, requesterId: r.requesterId, sellerId: r.sellerId, productId: r.productId, type: r.requestType });
  return updated;
};

export const listMyProducts = async (userId, { status, skip, limit }) => {
  const where = { sellerId: userId, ...(status && status !== 'ALL' ? { status } : {}) };
  const [items, total, counts] = await Promise.all([
    prisma.product.findMany({ where, include: productInclude, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.product.count({ where }),
    prisma.product.groupBy({ by: ['status'], where: { sellerId: userId }, _count: { _all: true } }),
  ]);
  const statusCounts = { ALL: 0, ACTIVE: 0, SOLD: 0, ARCHIVED: 0, DONATED: 0, EXCHANGED: 0 };
  for (const c of counts) {
    statusCounts[c.status] = c._count._all;
    statusCounts.ALL += c._count._all;
  }
  return { items, total, statusCounts };
};

/** Basic newest-first list of ACTIVE products (Stage 1 endpoint, kept for compatibility; Module 3 uses /marketplace). */
export const listActiveProducts = async ({ skip, limit }) => {
  const where = { status: 'ACTIVE' };
  const [items, total] = await Promise.all([
    prisma.product.findMany({ where, include: productInclude, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.product.count({ where }),
  ]);
  return { items, total };
};
