import { AxiosError, AxiosHeaders, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAccessToken, getAccessToken, setAccessToken } from '../../../features/auth/tokenStore';
import type { AuthResponse, UserProfile } from '../../../features/auth/types';
import {
  beginLogoutTransition,
  endLogoutTransition,
  httpClient,
  refreshAccessTokenSingleFlight,
  registerAuthSessionCallbacks,
  resetHttpClientAuthState,
} from '../httpClient';
import { ApiError } from '../problemDetail';

const SAMPLE_USER: UserProfile = {
  id: 42,
  username: 'planner01',
  email: 'planner01@mepms.test',
  fullName: 'Production Planner',
  roles: ['PLANNER'],
  permissions: ['ORDER_READ', 'PLANNING_READ'],
};

function makeAxiosResponse<T>(
  config: InternalAxiosRequestConfig,
  status: number,
  data: T,
): AxiosResponse<T> {
  return {
    data,
    status,
    statusText: String(status),
    headers: {},
    config,
  };
}

function makeAxiosError(
  config: InternalAxiosRequestConfig,
  status: number,
  data: unknown,
): AxiosError {
  return new AxiosError(
    `Request failed with status code ${status}`,
    AxiosError.ERR_BAD_REQUEST,
    config,
    undefined,
    makeAxiosResponse(config, status, data),
  );
}

function getHeader(config: InternalAxiosRequestConfig, name: string): string | undefined {
  const headers = AxiosHeaders.from(config.headers);
  const value = headers.get(name);
  return typeof value === 'string' ? value : undefined;
}

describe('httpClient authentication & single-flight refresh interceptors', () => {
  const originalAdapter = httpClient.defaults.adapter;

  beforeEach(() => {
    resetHttpClientAuthState();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter;
    resetHttpClientAuthState();
  });

  it('attaches Bearer token on protected requests, omits it on public auth routes, and sets withCredentials and CSRF header', async () => {
    setAccessToken('initial-access-token');
    const capturedConfigs: InternalAxiosRequestConfig[] = [];

    const mockAdapter: AxiosAdapter = async (config) => {
      capturedConfigs.push(config);
      return makeAxiosResponse(config, 200, { ok: true });
    };
    httpClient.defaults.adapter = mockAdapter;

    await httpClient.get('/orders');
    await httpClient.post('/auth/login', { username: 'planner01', password: 'test-password' });
    await httpClient.post('/auth/refresh');
    await httpClient.post('/auth/logout');

    expect(capturedConfigs).toHaveLength(4);

    // Protected route carries Bearer token and withCredentials
    expect(getHeader(capturedConfigs[0], 'Authorization')).toBe('Bearer initial-access-token');
    expect(capturedConfigs[0].withCredentials).toBe(true);

    // Login route does NOT send Authorization header, does send withCredentials
    expect(getHeader(capturedConfigs[1], 'Authorization')).toBeUndefined();
    expect(capturedConfigs[1].withCredentials).toBe(true);

    // Refresh route carries withCredentials + X-Requested-With, no Authorization
    expect(capturedConfigs[2].withCredentials).toBe(true);
    expect(getHeader(capturedConfigs[2], 'X-Requested-With')).toBe('XMLHttpRequest');
    expect(getHeader(capturedConfigs[2], 'Authorization')).toBeUndefined();

    // Logout route carries withCredentials + X-Requested-With, no Authorization
    expect(capturedConfigs[3].withCredentials).toBe(true);
    expect(getHeader(capturedConfigs[3], 'X-Requested-With')).toBe('XMLHttpRequest');
    expect(getHeader(capturedConfigs[3], 'Authorization')).toBeUndefined();
  });

  it('queues concurrent 401 requests behind a single-flight refresh and retries each once with rotated token', async () => {
    setAccessToken('expired-token');

    let refreshCount = 0;
    let resolveRefresh!: (value: AxiosResponse<AuthResponse>) => void;
    const refreshDeferred = new Promise<AxiosResponse<AuthResponse>>((resolve) => {
      resolveRefresh = resolve;
    });

    const onSessionRefreshed = vi.fn();
    registerAuthSessionCallbacks({ onSessionRefreshed });

    const seenAuthHeaders: Record<string, string[]> = {
      '/orders': [],
      '/buyers': [],
      '/styles': [],
    };

    const mockAdapter: AxiosAdapter = async (config) => {
      const url = config.url ?? '';
      if (url === '/auth/refresh') {
        refreshCount += 1;
        expect(config.withCredentials).toBe(true);
        expect(getHeader(config, 'X-Requested-With')).toBe('XMLHttpRequest');
        return refreshDeferred;
      }

      const authHeader = getHeader(config, 'Authorization') ?? '';
      seenAuthHeaders[url]?.push(authHeader);

      if (authHeader === 'Bearer expired-token') {
        throw makeAxiosError(config, 401, {
          type: 'https://mepms.local/errors/unauthorized',
          title: 'Unauthorized',
          status: 401,
          detail: 'Token expired.',
        });
      }

      return makeAxiosResponse(config, 200, { endpoint: url, ok: true });
    };
    httpClient.defaults.adapter = mockAdapter;

    const request1 = httpClient.get('/orders');
    const request2 = httpClient.get('/buyers');
    const request3 = httpClient.get('/styles');

    // Allow all three 401 responses to enter the interceptor before resolving the single refresh
    await vi.waitFor(() => {
      expect(refreshCount).toBe(1);
    });

    const refreshedResponse: AuthResponse = {
      accessToken: 'fresh-rotated-access-token',
      expiresInSeconds: 900,
      user: SAMPLE_USER,
    };
    resolveRefresh(
      makeAxiosResponse({ headers: new AxiosHeaders() } as InternalAxiosRequestConfig, 200, refreshedResponse),
    );

    const [res1, res2, res3] = await Promise.all([request1, request2, request3]);

    expect(refreshCount).toBe(1);
    expect(getAccessToken()).toBe('fresh-rotated-access-token');
    expect(onSessionRefreshed).toHaveBeenCalledTimes(1);
    expect(onSessionRefreshed).toHaveBeenCalledWith(refreshedResponse);

    expect(res1.data).toEqual({ endpoint: '/orders', ok: true });
    expect(res2.data).toEqual({ endpoint: '/buyers', ok: true });
    expect(res3.data).toEqual({ endpoint: '/styles', ok: true });

    expect(seenAuthHeaders['/orders']).toEqual([
      'Bearer expired-token',
      'Bearer fresh-rotated-access-token',
    ]);
    expect(seenAuthHeaders['/buyers']).toEqual([
      'Bearer expired-token',
      'Bearer fresh-rotated-access-token',
    ]);
    expect(seenAuthHeaders['/styles']).toEqual([
      'Bearer expired-token',
      'Bearer fresh-rotated-access-token',
    ]);

    // Never persisted to browser storage
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('clears auth state and rejects queued requests with normalized ProblemDetail when refresh fails', async () => {
    setAccessToken('expired-token');
    const onSessionExpired = vi.fn();
    registerAuthSessionCallbacks({ onSessionExpired });

    let refreshAttempts = 0;

    const mockAdapter: AxiosAdapter = async (config) => {
      if (config.url === '/auth/refresh') {
        refreshAttempts += 1;
        throw makeAxiosError(config, 401, {
          type: 'https://mepms.local/errors/unauthorized',
          title: 'Unauthorized',
          status: 401,
          detail: 'Authentication failed. Credentials are invalid, expired, or revoked.',
        });
      }
      throw makeAxiosError(config, 401, {
        status: 401,
        title: 'Unauthorized',
        detail: 'Access token expired.',
      });
    };
    httpClient.defaults.adapter = mockAdapter;

    const results = await Promise.allSettled([
      httpClient.get('/orders'),
      httpClient.get('/inventory'),
    ]);

    expect(refreshAttempts).toBe(1);
    expect(getAccessToken()).toBeNull();
    expect(onSessionExpired).toHaveBeenCalledTimes(1);

    for (const result of results) {
      expect(result.status).toBe('rejected');
      if (result.status === 'rejected') {
        expect(result.reason).toBeInstanceOf(ApiError);
        expect(result.reason.status).toBe(401);
        expect(result.reason.type).toBe('https://mepms.local/errors/unauthorized');
      }
    }
  });

  it('prevents refresh loops on login, refresh, logout, and second 401 after retry', async () => {
    setAccessToken('old-token');

    let refreshCount = 0;
    let protectedCallCount = 0;

    const mockAdapter: AxiosAdapter = async (config) => {
      if (config.url === '/auth/login') {
        throw makeAxiosError(config, 401, {
          type: 'https://mepms.local/errors/unauthorized',
          title: 'Unauthorized',
          status: 401,
          detail: 'Authentication failed.',
        });
      }
      if (config.url === '/auth/refresh') {
        refreshCount += 1;
        return makeAxiosResponse(config, 200, {
          accessToken: 'still-rejected-token',
          expiresInSeconds: 900,
          user: SAMPLE_USER,
        });
      }
      if (config.url === '/protected-always-401') {
        protectedCallCount += 1;
        throw makeAxiosError(config, 401, {
          status: 401,
          title: 'Unauthorized',
          detail: 'Still unauthorized.',
        });
      }
      return makeAxiosResponse(config, 200, {});
    };
    httpClient.defaults.adapter = mockAdapter;

    // 1. Login 401 MUST NOT trigger refresh
    await expect(
      httpClient.post('/auth/login', { username: 'bad', password: 'wrong' }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(refreshCount).toBe(0);

    // 2. Protected request failing 401 -> refreshes ONCE -> retries ONCE -> second 401 stops without looping
    await expect(httpClient.get('/protected-always-401')).rejects.toBeInstanceOf(ApiError);
    expect(refreshCount).toBe(1);
    expect(protectedCallCount).toBe(2);

    // 3. Direct refresh 401 NEVER recursively refreshes
    clearAccessToken();
    let directRefreshCalls = 0;
    httpClient.defaults.adapter = async (config) => {
      directRefreshCalls += 1;
      throw makeAxiosError(config, 401, { status: 401, title: 'Unauthorized', detail: 'Revoked.' });
    };
    await expect(refreshAccessTokenSingleFlight()).rejects.toBeInstanceOf(ApiError);
    expect(directRefreshCalls).toBe(1);
  });

  it('prevents refresh/logout race from restoring a stale token after logout starts', async () => {
    setAccessToken('expired-token');

    let resolveRefresh!: (value: AxiosResponse<AuthResponse>) => void;
    const refreshDeferred = new Promise<AxiosResponse<AuthResponse>>((resolve) => {
      resolveRefresh = resolve;
    });

    const onSessionRefreshed = vi.fn();
    registerAuthSessionCallbacks({ onSessionRefreshed });

    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        return refreshDeferred;
      }
      throw makeAxiosError(config, 401, { status: 401, title: 'Unauthorized', detail: 'Expired.' });
    };

    const refreshPromise = refreshAccessTokenSingleFlight();

    // User triggers logout while refresh is still in flight
    beginLogoutTransition();

    resolveRefresh(
      makeAxiosResponse(
        { headers: new AxiosHeaders() } as InternalAxiosRequestConfig,
        200,
        {
          accessToken: 'stale-post-logout-token',
          expiresInSeconds: 900,
          user: SAMPLE_USER,
        },
      ),
    );

    await expect(refreshPromise).rejects.toBeInstanceOf(ApiError);
    endLogoutTransition();

    expect(getAccessToken()).toBeNull();
    expect(onSessionRefreshed).not.toHaveBeenCalled();
  });
});
