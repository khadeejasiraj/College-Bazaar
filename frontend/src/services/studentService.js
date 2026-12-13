import { api } from './api';

export const studentService = {
  getProfile: () => api.get('/students/profile').then((r) => r.data),
  updateProfile: (formData) => api.put('/students/profile', formData).then((r) => r.data),
};
