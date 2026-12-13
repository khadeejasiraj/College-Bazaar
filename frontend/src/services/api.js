import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || '/api';

// The access token lives in memory only (never localStorage). The refresh
// token is an httpOnly cookie the browser sends to /api/auth automatically.
let accessToken = null;
let handlers = { onSessionExpired: null, onAccountStatusChanged: null };

export const setAccessToken = (t) => { accessToken = t; };
export const getAccessToken = () => accessToken;
export const setAuthHandlers = (h) => { handlers = { ...handlers, ...h }; };

export const api = axios.create({ baseURL, withCredentials: true, timeout: 30000 });

api.interceptors.request.use((cfg) => {
  if (accessToken) cfg.headers.Authorization = `Bearer ${accessToken}`;
  return cfg;
});

let refreshPromise = null;
export const refreshSession = () => {
  refreshPromise ??= axios
    .post(`${baseURL}/auth/refresh`, null, { withCredentials: true })
    .then((r) => {
      setAccessToken(r.data.data.accessToken);
      return r.data.data;
    })
    .finally(() => { refreshPromise = null; });
  return refreshPromise;
};

const NO_RETRY = ['/auth/login', '/auth/refresh', '/auth/register', '/admin/login', '/auth/logout'];

api.interceptors.response.use(
  (r) => r,
  async (err) => {
    const { config, response } = err;
    const code = response?.data?.error?.code;
    if (
      response?.status === 401 &&
      ['TOKEN_EXPIRED', 'INVALID_TOKEN', 'TOKEN_REVOKED', 'UNAUTHORIZED'].includes(code) &&
      config && !config._retry && !NO_RETRY.some((p) => config.url?.includes(p))
    ) {
      config._retry = true;
      try {
        await refreshSession();
        return api(config);
      } catch {
        setAccessToken(null);
        handlers.onSessionExpired?.();
      }
    }
    if (response?.status === 403 && ['ACCOUNT_PENDING', 'ACCOUNT_REJECTED', 'PASSWORD_CHANGE_REQUIRED', 'ACCOUNT_SUSPENDED', 'ACCOUNT_DEACTIVATED'].includes(code)) {
      handlers.onAccountStatusChanged?.();
    }
    return Promise.reject(err);
  },
);

export const getErrorMessage = (err, fallback = 'Something went wrong. Please try again.') => {
  if (err?.response?.data?.error?.message) return err.response.data.error.message;
  if (err?.code === 'ECONNABORTED') return 'The request timed out. Please try again.';
  if (err?.request && !err.response) return 'Cannot reach the server. Check your connection and try again.';
  return fallback;
};

export const getErrorCode = (err) => err?.response?.data?.error?.code;

export const getFieldErrors = (err) =>
  Object.fromEntries((err?.response?.data?.error?.details || []).map((d) => [d.field, d.message]));

/** Resolve image URLs: absolute (Cloudinary) URLs pass through; local /uploads paths use the API origin in production. */
export const assetUrl = (url) => {
  if (!url) return null;
  if (/^https?:\/\//.test(url)) return url;
  const apiOrigin = /^https?:\/\//.test(baseURL) ? new URL(baseURL).origin : '';
  return `${apiOrigin}${url}`;
};
