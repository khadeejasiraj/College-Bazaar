import { api } from './api';

const d = (r) => r.data;
export const productService = {
  create: (formData) => api.post('/products', formData).then(d),
  list: (params) => api.get('/products', { params }).then(d),
  get: (id) => api.get(`/products/${id}`).then(d),
  myListings: (params) => api.get('/products/my-listings', { params }).then(d),
  update: (id, formData) => api.put(`/products/${id}`, formData).then(d),
  remove: (id) => api.delete(`/products/${id}`).then(d),
  setStatus: (id, status) => api.patch(`/products/${id}/status`, { status }).then(d),
};
