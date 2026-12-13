import { api } from './api';

const d = (r) => r.data;
export const adminService = {
  dashboard: () => api.get('/admin/dashboard').then(d),
  // Students (Module 1 + 7)
  students: (params) => api.get('/admin/students', { params }).then(d),
  pendingStudents: (params) => api.get('/admin/students/pending', { params }).then(d),
  student: (id) => api.get(`/admin/students/${id}`).then(d),
  approve: (id) => api.patch(`/admin/students/${id}/approve`).then(d),
  reject: (id, reason) => api.patch(`/admin/students/${id}/reject`, { reason }).then(d),
  suspend: (id, reason) => api.patch(`/admin/students/${id}/suspend`, { reason }).then(d),
  reactivate: (id, reason) => api.patch(`/admin/students/${id}/reactivate`, reason ? { reason } : {}).then(d),
  deactivate: (id, reason, confirm) => api.patch(`/admin/students/${id}/deactivate`, { reason, confirm }).then(d),
  // Products (Module 2 + 7)
  products: (params) => api.get('/admin/products', { params }).then(d),
  product: (id) => api.get(`/admin/products/${id}`).then(d),
  moderateProduct: (id, action, reason) =>
    api.patch(`/admin/products/${id}/moderate`, { action, ...(reason ? { reason } : {}) }).then(d),
  // Reports (Module 7)
  reports: (params) => api.get('/admin/reports', { params }).then(d),
  report: (id) => api.get(`/admin/reports/${id}`).then(d),
  updateReport: (id, body) => api.patch(`/admin/reports/${id}`, body).then(d),
  // Reviews (Module 8)
  reviews: (params) => api.get('/admin/reviews', { params }).then(d),
  removeReview: (id, reason) => api.patch(`/admin/reviews/${id}/remove`, { reason }).then(d),
  restoreReview: (id, reason) => api.patch(`/admin/reviews/${id}/restore`, { reason }).then(d),
  // Audit trail & analytics
  auditLogs: (params) => api.get('/admin/audit-logs', { params }).then(d),
  analytics: (range) => api.get('/admin/analytics', { params: { range } }).then(d),
  // College email domains
  domains: () => api.get('/admin/domains').then(d),
  addDomain: (domain) => api.post('/admin/domains', { domain }).then(d),
  toggleDomain: (id, isActive) => api.patch(`/admin/domains/${id}`, { isActive }).then(d),
};
