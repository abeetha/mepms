import axios, { AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { clearAccessToken, getAccessToken, setAccessToken } from '../../features/auth/tokenStore';
import type { AuthResponse } from '../../features/auth/types';
import { ApiError, normalizeApiError } from './problemDetail';

declare module 'axios' {
  export interface AxiosRequestConfig {
    _retry?: boolean;
    _skipAuthRefresh?: boolean;
  }
}

export interface AuthSessionCallbacks {
  onSessionRefreshed?: (auth: AuthResponse) => void;
  onSessionExpired?: () => void;
}

const CSRF_HEADER_NAME = 'X-Requested-With';
const CSRF_HEADER_VALUE = 'XMLHttpRequest';

const baseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api/v1';

export const httpClient = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let sessionCallbacks: AuthSessionCallbacks = {};
let inFlightRefreshPromise: Promise<AuthResponse> | null = null;
let authSessionEpoch = 0;
let loggingOut = false;

function normalizeRequestPath(url?: string): string {
  if (!url) {
    return '';
  }
  const withoutQuery = url.split('?')[0].split('#')[0];
  if (withoutQuery.startsWith('http://') || withoutQuery.startsWith('https://')) {
    try {
      return new URL(withoutQuery).pathname;
    } catch {
      return withoutQuery;
    }
  }
  return withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
}

function isCsrfProtectedAuthEndpoint(url?: string): boolean {
  const path = normalizeRequestPath(url);
  return path.endsWith('/auth/refresh') || path.endsWith('/auth/logout');
}

function isPublicAuthEndpoint(url?: string): boolean {
  const path = normalizeRequestPath(url);
  return (
    path.endsWith('/auth/login') ||
    path.endsWith('/auth/refresh') ||
    path.endsWith('/auth/logout')
  );
}

export function registerAuthSessionCallbacks(callbacks: AuthSessionCallbacks): () => void {
  sessionCallbacks = callbacks;
  return () => {
    if (sessionCallbacks === callbacks) {
      sessionCallbacks = {};
    }
  };
}

export function invalidateInFlightAuthSession(): number {
  authSessionEpoch += 1;
  inFlightRefreshPromise = null;
  return authSessionEpoch;
}

export function beginLogoutTransition(): number {
  loggingOut = true;
  authSessionEpoch += 1;
  inFlightRefreshPromise = null;
  clearAccessToken();
  return authSessionEpoch;
}

export function endLogoutTransition(): void {
  loggingOut = false;
}

export function getAuthSessionEpoch(): number {
  return authSessionEpoch;
}

export function resetHttpClientAuthState(): void {
  sessionCallbacks = {};
  inFlightRefreshPromise = null;
  authSessionEpoch = 0;
  loggingOut = false;
  clearAccessToken();
}

export function refreshAccessTokenSingleFlight(options?: {
  notifyCallbacks?: boolean;
}): Promise<AuthResponse> {
  const notifyCallbacks = options?.notifyCallbacks ?? true;

  if (loggingOut) {
    return Promise.reject(
      new ApiError({
        status: 401,
        title: 'Unauthorized',
        detail: 'Session is signing out.',
      }),
    );
  }

  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  const capturedEpoch = authSessionEpoch;

  const refreshPromise = httpClient
    .post<AuthResponse>('/auth/refresh', undefined, {
      withCredentials: true,
      headers: {
        [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
      },
      _skipAuthRefresh: true,
    })
    .then((response) => {
      const data = response.data;
      if (loggingOut || capturedEpoch !== authSessionEpoch) {
        throw new ApiError({
          status: 401,
          title: 'Unauthorized',
          detail: 'Session state changed during token refresh.',
        });
      }
      if (!data?.accessToken) {
        throw new ApiError({
          status: 401,
          title: 'Unauthorized',
          detail: 'Authentication refresh response did not contain an access token.',
        });
      }
      setAccessToken(data.accessToken);
      if (notifyCallbacks) {
        sessionCallbacks.onSessionRefreshed?.(data);
      }
      return data;
    })
    .catch((error: unknown) => {
      const normalized = normalizeApiError(error);
      if (!loggingOut && capturedEpoch === authSessionEpoch) {
        clearAccessToken();
        if (notifyCallbacks) {
          sessionCallbacks.onSessionExpired?.();
        }
      }
      throw normalized;
    })
    .finally(() => {
      if (inFlightRefreshPromise === refreshPromise) {
        inFlightRefreshPromise = null;
      }
    });

  inFlightRefreshPromise = refreshPromise;
  return refreshPromise;
}

// Register interceptors exactly once at module load time so React re-renders never duplicate them.
httpClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const headers = AxiosHeaders.from(config.headers);

  if (isCsrfProtectedAuthEndpoint(config.url)) {
    config.withCredentials = true;
    headers.set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE);
  }

  if (!isPublicAuthEndpoint(config.url)) {
    const token = getAccessToken();
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  config.headers = headers;
  return config;
});

httpClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error)) {
      return Promise.reject(normalizeApiError(error));
    }

    const originalRequest = error.config as InternalAxiosRequestConfig | undefined;
    const status = error.response?.status;

    const shouldAttemptRefresh =
      status === 401 &&
      originalRequest !== undefined &&
      !originalRequest._retry &&
      !originalRequest._skipAuthRefresh &&
      !isPublicAuthEndpoint(originalRequest.url) &&
      !loggingOut;

    if (!shouldAttemptRefresh) {
      return Promise.reject(normalizeApiError(error));
    }

    originalRequest._retry = true;
    const retryEpoch = authSessionEpoch;

    try {
      const refreshed = await refreshAccessTokenSingleFlight({ notifyCallbacks: true });
      if (loggingOut || retryEpoch !== authSessionEpoch) {
        return Promise.reject(
          new ApiError({
            status: 401,
            title: 'Unauthorized',
            detail: 'Session ended before request retry.',
          }),
        );
      }

      const headers = AxiosHeaders.from(originalRequest.headers);
      headers.set('Authorization', `Bearer ${refreshed.accessToken}`);
      originalRequest.headers = headers;

      return await httpClient(originalRequest);
    } catch (refreshError: unknown) {
      return Promise.reject(normalizeApiError(refreshError));
    }
  },
);
