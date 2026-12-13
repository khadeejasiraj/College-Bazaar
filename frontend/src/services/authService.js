import { api } from './api';

const d = (r) => r.data;
export const authService = {
  register: (formData) => api.post('/auth/register', formData).then(d),
  login: (body) => api.post('/auth/login', body).then(d),
  adminLogin: (body) => api.post('/admin/login', body).then(d),
  logout: () => api.post('/auth/logout').then(d),
  me: () => api.get('/auth/me').then(d),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }).then(d),
  resetPassword: (body) => api.post('/auth/reset-password', body).then(d),
  changePassword: (body) => api.post('/auth/change-password', body).then(d),
};
