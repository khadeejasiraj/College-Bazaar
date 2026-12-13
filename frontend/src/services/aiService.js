import { api } from './api';

const d = (r) => r.data;
/** Module 6. The browser only talks to Node; Node calls the internal Flask AI service. */
export const aiService = {
  predictPrice: (body) => api.post('/ai/predict-price', body).then(d),
  modelInfo: () => api.get('/ai/model-info').then(d),
  recommendations: (limit = 8) => api.get('/ai/recommendations', { params: { limit } }).then(d),
  popular: (limit = 8) => api.get('/ai/popular-products', { params: { limit } }).then(d),
};
