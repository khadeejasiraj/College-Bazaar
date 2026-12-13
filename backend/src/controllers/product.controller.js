import { sendSuccess, paginationMeta, parsePagination } from '../utils/response.js';
import { serializeProduct } from '../utils/serializers.js';
import * as products from '../services/product.service.js';

export const create = async (req, res) => {
  const product = await products.createProduct(req.user, req.body, req.files || []);
  return sendSuccess(res, { status: 201, message: 'Your listing is live!', data: { product: serializeProduct(product) } });
};

export const list = async (req, res) => {
  const pg = parsePagination(req.query);
  const { items, total } = await products.listActiveProducts(pg);
  return sendSuccess(res, { data: { products: items.map(serializeProduct) }, meta: paginationMeta(pg, total) });
};

export const myListings = async (req, res) => {
  const q = req.validatedQuery || {};
  const pg = parsePagination(q, { defaultLimit: 12 });
  const { items, total, statusCounts } = await products.listMyProducts(req.user.id, { status: q.status, ...pg });
  return sendSuccess(res, {
    data: { products: items.map(serializeProduct), statusCounts },
    meta: paginationMeta(pg, total),
  });
};

export const getOne = async (req, res) => {
  const product = await products.getVisibleProduct(req.params.id, req.user);
  return sendSuccess(res, {
    data: { product: serializeProduct(product), isOwner: product.sellerId === req.user.id },
  });
};

export const update = async (req, res) => {
  const product = await products.updateProduct(req.user, req.params.id, req.body, req.files || []);
  return sendSuccess(res, { message: 'Listing updated.', data: { product: serializeProduct(product) } });
};

export const remove = async (req, res) => {
  await products.deleteProduct(req.user, req.params.id);
  return sendSuccess(res, { message: 'Listing deleted.' });
};

export const setStatus = async (req, res) => {
  const product = await products.changeProductStatus(req.user, req.params.id, req.body.status);
  const msg = { SOLD: 'Marked as sold.', ARCHIVED: 'Listing archived.', ACTIVE: 'Listing is active again.' }[product.status];
  return sendSuccess(res, { message: msg, data: { product: serializeProduct(product) } });
};
