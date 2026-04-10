import axios, { AxiosHeaders, type AxiosError, type AxiosRequestConfig } from 'axios';

export type AuthHandlers = {
  getAccessToken: () => string | null;
  setAccessToken: (token: string | null) => void;
  logout: () => void;
  refreshAccessToken: () => Promise<string | null>;
};

let authHandlers: AuthHandlers | null = null;

const ACCESS_TOKEN_KEY = 'access_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const AUTH_NOTICE_KEY = 'auth_notice';

const readStoredValue = (key: string): string | null => {
  const localValue = localStorage.getItem(key);
  if (localValue) {
    return localValue;
  }
  return sessionStorage.getItem(key);
};

const getStoredAccessToken = (): string | null => readStoredValue(ACCESS_TOKEN_KEY);
const getStoredRefreshToken = (): string | null => readStoredValue(REFRESH_TOKEN_KEY);

export const setAuthHandlers = (handlers: AuthHandlers) => {
  authHandlers = handlers;
};

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
  withCredentials: true,
});

const refreshClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
  withCredentials: true,
});

const refreshWithStoredToken = async (): Promise<string | null> => {
  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) {
    return null;
  }

  try {
    const response = await refreshClient.post<{ access_token: string }>('/auth/refresh', {
      refresh_token: refreshToken,
    });
    return response.data.access_token;
  } catch {
    return null;
  }
};

api.interceptors.request.use((config) => {
  const token = authHandlers?.getAccessToken() ?? getStoredAccessToken();
  if (token) {
    const headers = AxiosHeaders.from(config.headers ?? {});
    headers.set('Authorization', `Bearer ${token}`);
    config.headers = headers;
  }
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as AxiosRequestConfig & { _retry?: boolean };

    const status = error.response?.status;
    const message = (error.response?.data as any)?.message;
    if (status === 403 && typeof message === 'string' && message.toLowerCase() === 'account is inactive') {
      sessionStorage.setItem(AUTH_NOTICE_KEY, 'ACCOUNT_INACTIVE');
      authHandlers?.logout();
      return Promise.reject(error);
    }

    if (error.response?.status === 401 && !originalRequest?._retry) {
      originalRequest._retry = true;

      try {
        if (!refreshPromise) {
          refreshPromise = (async () => {
            const tokenFromHandler = await (authHandlers?.refreshAccessToken() ?? Promise.resolve(null));
            if (tokenFromHandler) {
              return tokenFromHandler;
            }

            return refreshWithStoredToken();
          })();
        }

        const newToken = await refreshPromise;
        refreshPromise = null;

        if (!newToken) {
          authHandlers?.logout();
          return Promise.reject(error);
        }

        authHandlers?.setAccessToken(newToken);
        if (!originalRequest.headers) {
          originalRequest.headers = new AxiosHeaders();
        }
        if (originalRequest.headers instanceof AxiosHeaders) {
          originalRequest.headers.set('Authorization', `Bearer ${newToken}`);
        } else {
          originalRequest.headers = new AxiosHeaders({
            ...originalRequest.headers,
            Authorization: `Bearer ${newToken}`,
          });
        }

        return api(originalRequest);
      } catch (refreshError) {
        refreshPromise = null;
        authHandlers?.logout();
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default api;
