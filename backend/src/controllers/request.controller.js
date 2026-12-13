import { sendSuccess, paginationMeta, parsePagination } from '../utils/response.js';
import { serializeRequest, serializeTransaction } from '../utils/serializers.js';
import * as requests from '../services/request.service.js';

const create = (type, message) => async (req, res) => {
  const r = await requests.createRequest(req.user, type, req.body);
  return sendSuccess(res, { status: 201, message, data: { request: serializeRequest(r, req.user.id) } });
};

export const createPurchase = create('PURCHASE', 'Purchase request sent to the seller.');
export const createExchange = create('EXCHANGE', 'Exchange request sent to the seller.');
export const createDonation = create('DONATION', 'Donation request sent to the donor.');

const list = (fn) => async (req, res) => {
  const q = req.validatedQuery;
  const pg = parsePagination(q, { defaultLimit: 10 });
  const { items, total, typeCounts } = await fn(req.user, q, pg);
  return sendSuccess(res, {
    data: { requests: items.map((r) => serializeRequest(r, req.user.id)), typeCounts },
    meta: paginationMeta(pg, total),
  });
};
export const myRequests = list(requests.listMyRequests);
export const incoming = list(requests.listIncomingRequests);

export const summary = async (req, res) => sendSuccess(res, { data: { summary: await requests.requestSummary(req.user) } });

export const getOne = async (req, res) => {
  const r = await requests.getRequest(req.user, req.params.id);
  return sendSuccess(res, { data: { request: serializeRequest(r, req.user.id) } });
};

export const accept = async (req, res) => {
  const r = await requests.acceptRequest(req.user, req.params.id, req.body.responseMessage);
  return sendSuccess(res, { message: 'Request accepted. Coordinate the handover with the requester.', data: { request: serializeRequest(r, req.user.id) } });
};

export const reject = async (req, res) => {
  const r = await requests.rejectRequest(req.user, req.params.id, req.body.responseMessage);
  return sendSuccess(res, { message: 'Request rejected.', data: { request: serializeRequest(r, req.user.id) } });
};

export const cancel = async (req, res) => {
  const r = await requests.cancelRequest(req.user, req.params.id, req.body.reason);
  return sendSuccess(res, { message: 'Request cancelled.', data: { request: serializeRequest(r, req.user.id) } });
};

export const confirmHandover = async (req, res) => {
  const { request, completed } = await requests.confirmHandover(req.user, req.params.id);
  return sendSuccess(res, {
    message: completed ? 'Handover confirmed by both of you. Transaction completed!' : 'Handover confirmed. Waiting for the other person to confirm.',
    data: { request: serializeRequest(request, req.user.id), completed },
  });
};

export const history = async (req, res) => {
  const q = req.validatedQuery;
  const pg = parsePagination(q, { defaultLimit: 10 });
  const { items, total } = await requests.transactionHistory(req.user, q, pg);
  return sendSuccess(res, { data: { transactions: items.map((r) => serializeTransaction(r, req.user.id)) }, meta: paginationMeta(pg, total) });
};
