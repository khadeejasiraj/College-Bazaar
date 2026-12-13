import { api } from './api';

const d = (r) => r.data;
/** Module 3: discovery & search. Filtering, sorting and pagination all happen on the server. */
export const marketplaceService = {
  products: (params) => api.get('/marketplace/products', { params }).then(d),
  search: (params) => api.get('/marketplace/search', { params }).then(d),
  /** `ref: 'search'` tells the server the student came from search results (Module 6 signal). */
  product: (id, params) => api.get(`/marketplace/products/${id}`, { params }).then(d),
  categories: () => api.get('/marketplace/categories').then(d),
  featured: (limit = 8) => api.get('/marketplace/featured', { params: { limit } }).then(d),
  recent: (limit = 8) => api.get('/marketplace/recent', { params: { limit } }).then(d),
  similar: (id, limit = 8) => api.get(`/marketplace/similar/${id}`, { params: { limit } }).then(d),
};
