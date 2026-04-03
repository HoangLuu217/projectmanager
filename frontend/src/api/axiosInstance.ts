import axios, { AxiosHeaders, type AxiosError, type AxiosRequestConfig } from 'axios';

export type AuthHandlers = {
  getAccessToken: () => string | null;
  setAccessToken: (token: string | null) => void;
  logout: () => void;
  refreshAccessToken: () => Promise<string | null>;
};

let authHandlers: AuthHandlers | null = null;

export const setAuthHandlers = (handlers: AuthHandlers) => {
  authHandlers = handlers;
};

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = authHandlers?.getAccessToken();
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
    if (error.response?.status === 401 && !originalRequest?._retry) {
      originalRequest._retry = true;

      try {
        if (!refreshPromise) {
          refreshPromise = authHandlers?.refreshAccessToken() ?? Promise.resolve(null);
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
