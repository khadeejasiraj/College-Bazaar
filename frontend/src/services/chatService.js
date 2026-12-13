import { api } from './api';

const d = (r) => r.data;
/** Module 5 REST endpoints (history, lists). Real-time delivery uses Socket.IO (services/socket.js). */
export const chatService = {
  /** Start or reopen: pass { productId } (Contact Seller) or { requestId } (from a request). */
  start: (body) => api.post('/conversations', body).then(d),
  list: (params) => api.get('/conversations', { params }).then(d),
  unread: () => api.get('/conversations/unread-count').then(d),
  get: (id) => api.get(`/conversations/${id}`).then(d),
  messages: (id, params) => api.get(`/conversations/${id}/messages`, { params }).then(d),
  send: (id, content, clientMessageId) => api.post(`/conversations/${id}/messages`, { content, clientMessageId }).then(d),
  markRead: (id) => api.patch(`/conversations/${id}/read`).then(d),
  mute: (id, muted) => api.patch(`/conversations/${id}/mute`, { muted }).then(d),
  hide: (id) => api.delete(`/conversations/${id}`).then(d),
};
