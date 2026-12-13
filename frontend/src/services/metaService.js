import { api } from './api';

let cache = null;
export const metaService = {
  options: async ({ force = false } = {}) => {
    if (cache && !force) return cache;
    const r = await api.get('/meta/options');
    cache = r.data.data;
    return cache;
  },
};
