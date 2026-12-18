import axios from 'axios';

/**
 * Centralized Axios client for all LManage API calls.
 *
 * Auth model:
 *  - Access token: kept in a module-level variable (memory only).
 *  - Refresh token: HttpOnly cookie managed by the browser.
 *  - `withCredentials: true` ensures the cookie travels on /auth/refresh
 *    and /auth/logout without us ever touching it.
 */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

/* ------------------------- in-memory token ------------------------- */

let accessToken = null;

export const tokenStore = {
  get: () => accessToken,
  set: (token) => { accessToken = token; },
  clear: () => { accessToken = null; },
};

/* -------------------- callback hooks for the app ------------------- */

let onUnauthorized = null;
let onTokenRefreshed = null;

export const setOnUnauthorized = (fn) => { onUnauthorized = fn; };
export const setOnTokenRefreshed = (fn) => { onTokenRefreshed = fn; };

/* --------------------------- interceptors -------------------------- */

// Attach Bearer token to every request unless the call is explicitly
// marked `_skipAuth` (login, register, refresh, logout).
api.interceptors.request.use((config) => {
  if (accessToken && !config._skipAuth) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

// Single-flight refresh: if multiple requests 401 at once, only one
// POST /auth/refresh fires. The rest await the same promise.
let refreshPromise = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;

    // If we cannot retry or the error isn't a 401, give up immediately.
    const canRetry =
      original &&
      !original._retry &&
      !original._skipAuth &&
      error.response &&
      error.response.status === 401;

    if (!canRetry) {
      return Promise.reject(normalizeError(error));
    }

    original._retry = true;

    try {
      if (!refreshPromise) {
        refreshPromise = api
          .post('/auth/refresh', null, { _skipAuth: true })
          .then((r) => {
            const newToken = r.data.accessToken;
            tokenStore.set(newToken);
            if (onTokenRefreshed) onTokenRefreshed(newToken);
            return r.data;
          })
          .finally(() => { refreshPromise = null; });
      }

      const data = await refreshPromise;

      // Retry the original request once with the fresh token.
      original.headers = original.headers || {};
      original.headers.Authorization = `Bearer ${data.accessToken}`;
      return api(original);
    } catch (refreshError) {
      // Refresh failed — the session is gone. Clear state; the route
      // guard will redirect the user to /signin.
      tokenStore.clear();
      if (onUnauthorized) onUnauthorized();
      return Promise.reject(normalizeError(refreshError));
    }
  }
);

/* --------------------------- error shape --------------------------- */

/**
 * Normalizes an Axios error into something the forms can work with.
 * ASP.NET Core commonly returns one of:
 *   - ProblemDetails: { type, title, status, detail, errors: { Field: [..] } }
 *   - ValidationProblemDetails: same
 *   - Bare JSON: { message: "..." }
 */
function normalizeError(error) {
  if (!error || !error.response) return error;

  const data = error.response.data || {};
  const fieldErrors =
    data.errors && typeof data.errors === 'object' && !Array.isArray(data.errors)
      ? data.errors
      : null;

  // Prefer a specific, human-readable message.
  let message =
    (typeof data === 'string' && data) ||
    data.message ||
    data.title ||
    data.detail ||
    (fieldErrors && firstFieldError(fieldErrors)) ||
    error.message ||
    'Something went wrong. Please try again.';

  return Object.assign(new Error(message), {
    status: error.response.status,
    data,
    fieldErrors,
  });
}

function firstFieldError(fieldErrors) {
  for (const [, value] of Object.entries(fieldErrors)) {
    if (Array.isArray(value) && value.length) return value[0];
    if (typeof value === 'string' && value) return value;
  }
  return null;
}

export default api;