import { api } from './api';

const d = (r) => r.data;
/** Module 4: purchase / exchange / donation requests. Buyer and seller ids are never sent; the server derives them. */
export const requestService = {
  purchase: (productId, message) => api.post('/requests/purchase', { productId, message }).then(d),
  exchange: (productId, offeredProductId, message) => api.post('/requests/exchange', { productId, offeredProductId, message }).then(d),
  donation: (productId, message) => api.post('/requests/donation', { productId, message }).then(d),
  mine: (params) => api.get('/requests/my-requests', { params }).then(d),
  incoming: (params) => api.get('/requests/incoming', { params }).then(d),
  summary: () => api.get('/requests/summary').then(d),
  get: (id) => api.get(`/requests/${id}`).then(d),
  accept: (id, responseMessage) => api.patch(`/requests/${id}/accept`, { responseMessage }).then(d),
  reject: (id, responseMessage) => api.patch(`/requests/${id}/reject`, { responseMessage }).then(d),
  cancel: (id, reason) => api.patch(`/requests/${id}/cancel`, { reason }).then(d),
  confirmHandover: (id) => api.post(`/requests/${id}/confirm-handover`).then(d),
  history: (params) => api.get('/transactions/history', { params }).then(d),
};
