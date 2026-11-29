import { StrictMode, type ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ThemeProvider } from '../../../app/providers/ThemeProvider';
import { AppRoutes } from '../../../app/router/AppRouter';
import { NotificationProvider } from '../../../shared/components/notifications/NotificationProvider';
import { httpClient, resetHttpClientAuthState } from '../../../shared/api/httpClient';
import { resetAuthBootstrapState } from '../authBootstrap';
import { AuthProvider } from '../AuthProvider';
import { RoleGuard } from '../components/RoleGuard';
import { getAccessToken } from '../tokenStore';
import type { AuthResponse, UserProfile } from '../types';

const PLANNER_USER: UserProfile = {
  id: 12,
  username: 'planner01',
  email: 'planner01@mepms.test',
  fullName: 'Priya Planner',
  roles: ['PLANNER'],
  permissions: ['ORDER_READ', 'PLANNING_READ', 'REPORT_READ'],
};

const SUPER_ADMIN_USER: UserProfile = {
  id: 1,
  username: 'sysadmin',
  email: 'sysadmin@mepms.test',
  fullName: 'System Administrator',
  roles: ['SUPER_ADMIN'],
  permissions: [
    'USER_READ',
    'USER_WRITE',
    'ROLE_READ',
    'ROLE_WRITE',
    'AUDIT_READ',
    'ORDER_READ',
    'BUYER_READ',
    'REPORT_READ',
  ],
};

function makeResponse<T>(config: InternalAxiosRequestConfig, status: number, data: T): AxiosResponse<T> {
  return {
    data,
    status,
    statusText: String(status),
    headers: {},
    config,
  };
}

function makeError(config: InternalAxiosRequestConfig, status: number, data: unknown): AxiosError {
  return new AxiosError(
    `HTTP ${status}`,
    AxiosError.ERR_BAD_REQUEST,
    config,
    undefined,
    makeResponse(config, status, data),
  );
}

function makeNetworkError(config: InternalAxiosRequestConfig): AxiosError {
  return new AxiosError('Network Error', AxiosError.ERR_NETWORK, config);
}

function getHeader(config: InternalAxiosRequestConfig, name: string): string | undefined {
  const headers = AxiosHeaders.from(config.headers);
  const value = headers.get(name);
  return typeof value === 'string' ? value : undefined;
}

function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
}

function renderApp(options: {
  initialEntries?: string[];
  queryClient?: QueryClient;
  strictMode?: boolean;
  children?: ReactNode;
} = {}) {
  const queryClient = options.queryClient ?? createTestQueryClient();
  const content = (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <NotificationProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={options.initialEntries ?? ['/']}>
              {options.children ?? <AppRoutes />}
            </MemoryRouter>
          </AuthProvider>
        </NotificationProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );

  const rendered = render(options.strictMode ? <StrictMode>{content}</StrictMode> : content);
  return { ...rendered, queryClient };
}

describe('M1.5 Frontend Authentication & Authorization Integration', () => {
  const originalAdapter = httpClient.defaults.adapter;

  beforeEach(() => {
    resetAuthBootstrapState();
    resetHttpClientAuthState();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter;
    resetAuthBootstrapState();
    resetHttpClientAuthState();
  });

  it('bootstraps session once under React StrictMode via refresh cookie + /auth/me without flashing protected UI', async () => {
    let refreshCalls = 0;
    let meCalls = 0;
    let meAuthHeader: string | undefined;

    let resolveRefresh!: (value: AxiosResponse<AuthResponse>) => void;
    const refreshDeferred = new Promise<AxiosResponse<AuthResponse>>((resolve) => {
      resolveRefresh = resolve;
    });

    const adapter: AxiosAdapter = async (config) => {
      if (config.url === '/auth/refresh') {
        refreshCalls += 1;
        expect(config.withCredentials).toBe(true);
        expect(getHeader(config, 'X-Requested-With')).toBe('XMLHttpRequest');
        return refreshDeferred;
      }
      if (config.url === '/auth/me') {
        meCalls += 1;
        meAuthHeader = getHeader(config, 'Authorization');
        return makeResponse(config, 200, PLANNER_USER);
      }
      if (config.url === '/health') {
        return makeResponse(config, 200, { status: 'UP', service: 'mepms-api', timestamp: '2026-11-29T05:00:00Z' });
      }
      return makeResponse(config, 200, {});
    };
    httpClient.defaults.adapter = adapter;

    renderApp({ initialEntries: ['/'], strictMode: true });

    // Protected dashboard must NOT be exposed while initializing
    expect(screen.getByText(/restoring session/i)).toBeInTheDocument();
    expect(screen.queryByText(/mepms operations overview/i)).not.toBeInTheDocument();

    resolveRefresh(
      makeResponse({ headers: new AxiosHeaders() } as InternalAxiosRequestConfig, 200, {
        accessToken: 'bootstrapped-memory-token',
        expiresInSeconds: 900,
        user: PLANNER_USER,
      }),
    );

    expect(await screen.findByText(/mepms operations overview/i)).toBeInTheDocument();

    // StrictMode ran effects twice, yet refresh & /me were each executed ONLY ONCE
    expect(refreshCalls).toBe(1);
    expect(meCalls).toBe(1);
    expect(meAuthHeader).toBe('Bearer bootstrapped-memory-token');
    expect(getAccessToken()).toBe('bootstrapped-memory-token');
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('redirects unauthenticated users to /login when refresh bootstrap fails and returns to requested route after login', async () => {
    const user = userEvent.setup();
    let loginCalls = 0;

    const adapter: AxiosAdapter = async (config) => {
      if (config.url === '/auth/refresh') {
        throw makeError(config, 401, {
          type: 'https://mepms.local/errors/unauthorized',
          title: 'Unauthorized',
          status: 401,
          detail: 'Refresh token missing.',
        });
      }
      if (config.url === '/auth/login') {
        loginCalls += 1;
        expect(config.withCredentials).toBe(true);
        const body = JSON.parse(String(config.data)) as { username: string; password: string };
        expect(body.username).toBe('planner01');
        expect(body.password).toBe('TestPassword#2026');
        return makeResponse(config, 200, {
          accessToken: 'login-access-token',
          expiresInSeconds: 900,
          user: PLANNER_USER,
        });
      }
      return makeResponse(config, 200, {});
    };
    httpClient.defaults.adapter = adapter;

    renderApp({ initialEntries: ['/orders'] });

    // Failed refresh sends user to /login
    expect(await screen.findByRole('heading', { name: /mepms/i })).toBeInTheDocument();
    expect(screen.queryByText(/customer orders/i)).not.toBeInTheDocument();
    expect(getAccessToken()).toBeNull();

    // Submit valid credentials
    await user.type(screen.getByLabelText(/username/i), 'planner01');
    await user.type(screen.getByLabelText(/^password/i), 'TestPassword#2026');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    // Redirects back to originally requested /orders route
    expect(await screen.findByRole('heading', { name: /customer orders/i })).toBeInTheDocument();
    expect(loginCalls).toBe(1);
    expect(getAccessToken()).toBe('login-access-token');
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('validates login form fields, supports show/hide password, and shows a safe generic error on invalid credentials', async () => {
    const user = userEvent.setup();
    let loginCalls = 0;

    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        throw makeError(config, 401, { status: 401, title: 'Unauthorized', detail: 'No cookie.' });
      }
      if (config.url === '/auth/login') {
        loginCalls += 1;
        throw makeError(config, 401, {
          type: 'https://mepms.local/errors/unauthorized',
          title: 'Unauthorized',
          status: 401,
          detail: 'Authentication failed. Credentials are invalid, expired, or revoked.',
        });
      }
      return makeResponse(config, 200, {});
    };

    renderApp({ initialEntries: ['/login'] });

    const submitButton = await screen.findByRole('button', { name: /sign in/i });

    // Empty submission triggers Zod validation without calling API
    await user.click(submitButton);
    expect(await screen.findByText(/username is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(loginCalls).toBe(0);

    // Show/hide password toggle works accessibly
    const passwordInput = screen.getByLabelText(/^password/i);
    expect(passwordInput).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: /show password/i }));
    expect(passwordInput).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: /hide password/i }));
    expect(passwordInput).toHaveAttribute('type', 'password');

    // Invalid credentials display generic safe message without revealing username existence
    await user.type(screen.getByLabelText(/username/i), 'nonexistent_user');
    await user.type(passwordInput, 'WrongPass#123');
    await user.click(submitButton);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/invalid username or password, or your account is inactive/i);
    expect(alert).not.toHaveTextContent(/nonexistent_user/i);
    expect(loginCalls).toBe(1);
    expect(getAccessToken()).toBeNull();
  });

  it('enforces permission-based sidebar filtering and 403 ForbiddenPage on unauthorized routes', async () => {
    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        return makeResponse(config, 200, {
          accessToken: 'planner-token',
          expiresInSeconds: 900,
          user: PLANNER_USER,
        });
      }
      if (config.url === '/auth/me') {
        return makeResponse(config, 200, PLANNER_USER);
      }
      return makeResponse(config, 200, {});
    };

    // Planner attempts to open /audit-logs directly (lacks AUDIT_READ)
    renderApp({ initialEntries: ['/audit-logs'] });

    expect(await screen.findByRole('heading', { name: /access denied/i })).toBeInTheDocument();
    expect(screen.getByText(/403 forbidden/i)).toBeInTheDocument();

    // Sidebar displays only items permitted for PLANNER (Dashboard, Reports, Customer Orders, Production Planning)
    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    expect(within(nav).getAllByText('Dashboard').length).toBeGreaterThan(0);
    expect(within(nav).getAllByText('Reports').length).toBeGreaterThan(0);
    expect(within(nav).getAllByText('Customer Orders').length).toBeGreaterThan(0);
    expect(within(nav).getAllByText('Production Planning').length).toBeGreaterThan(0);

    // Unauthorized modules & empty groups are hidden from sidebar
    expect(within(nav).queryByText('Buyers')).not.toBeInTheDocument();
    expect(within(nav).queryByText('Users & Roles')).not.toBeInTheDocument();
    expect(within(nav).queryByText('Audit Logs')).not.toBeInTheDocument();
    expect(within(nav).queryByText('Administration')).not.toBeInTheDocument();
    expect(within(nav).queryByText('Master Data')).not.toBeInTheDocument();
  });

  it('enforces RoleGuard access for authorized vs unauthorized roles', async () => {
    // 1. PLANNER lacks SUPER_ADMIN -> sees 403 ForbiddenPage
    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        return makeResponse(config, 200, {
          accessToken: 'planner-token',
          expiresInSeconds: 900,
          user: PLANNER_USER,
        });
      }
      if (config.url === '/auth/me') {
        return makeResponse(config, 200, PLANNER_USER);
      }
      return makeResponse(config, 200, {});
    };

    const firstRender = renderApp({
      initialEntries: ['/admin-only'],
      children: (
        <Routes>
          <Route
            path="/admin-only"
            element={
              <RoleGuard role="SUPER_ADMIN">
                <div>Super Admin Console</div>
              </RoleGuard>
            }
          />
        </Routes>
      ),
    });

    expect(await screen.findByRole('heading', { name: /access denied/i })).toBeInTheDocument();
    expect(screen.queryByText('Super Admin Console')).not.toBeInTheDocument();
    firstRender.unmount();

    // 2. SUPER_ADMIN satisfies RoleGuard -> renders protected content
    resetAuthBootstrapState();
    resetHttpClientAuthState();
    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        return makeResponse(config, 200, {
          accessToken: 'admin-token',
          expiresInSeconds: 900,
          user: SUPER_ADMIN_USER,
        });
      }
      if (config.url === '/auth/me') {
        return makeResponse(config, 200, SUPER_ADMIN_USER);
      }
      return makeResponse(config, 200, {});
    };

    renderApp({
      initialEntries: ['/admin-only'],
      children: (
        <Routes>
          <Route
            path="/admin-only"
            element={
              <RoleGuard role="SUPER_ADMIN">
                <div>Super Admin Console</div>
              </RoleGuard>
            }
          />
        </Routes>
      ),
    });

    expect(await screen.findByText('Super Admin Console')).toBeInTheDocument();
  });

  it('displays user profile in AppShell, logs out via POST /auth/logout with CSRF header, clears token and React Query cache', async () => {
    const user = userEvent.setup();
    let logoutCalled = false;

    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        return makeResponse(config, 200, {
          accessToken: 'active-admin-token',
          expiresInSeconds: 900,
          user: SUPER_ADMIN_USER,
        });
      }
      if (config.url === '/auth/me') {
        return makeResponse(config, 200, SUPER_ADMIN_USER);
      }
      if (config.url === '/auth/logout') {
        logoutCalled = true;
        expect(config.withCredentials).toBe(true);
        expect(getHeader(config, 'X-Requested-With')).toBe('XMLHttpRequest');
        return makeResponse(config, 204, undefined);
      }
      if (config.url === '/health') {
        return makeResponse(config, 200, { status: 'UP', service: 'mepms-api', timestamp: '2026-11-29T05:00:00Z' });
      }
      return makeResponse(config, 200, {});
    };

    const queryClient = createTestQueryClient();
    queryClient.setQueryData(['users', 'list'], [{ id: 1, username: 'sensitive' }]);

    renderApp({ initialEntries: ['/'], queryClient });

    expect(await screen.findByText(/mepms operations overview/i)).toBeInTheDocument();
    expect(queryClient.getQueryData(['users', 'list'])).toBeDefined();

    // Open user profile menu and verify full name, username, and assigned role
    await user.click(screen.getByRole('button', { name: /account menu/i }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByText('System Administrator')).toBeInTheDocument();
    expect(within(menu).getByText('@sysadmin')).toBeInTheDocument();
    expect(within(menu).getByText('SUPER_ADMIN')).toBeInTheDocument();

    // Click Sign out
    await user.click(within(menu).getByRole('menuitem', { name: /sign out/i }));

    // Navigated to /login, logout called, token cleared, React Query cache cleared
    expect(await screen.findByRole('button', { name: /sign in/i })).toBeInTheDocument();
    expect(logoutCalled).toBe(true);
    expect(getAccessToken()).toBeNull();
    expect(queryClient.getQueryData(['users', 'list'])).toBeUndefined();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('clears local authentication state and caches even when logout network request fails and reports the network problem', async () => {
    const user = userEvent.setup();

    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        return makeResponse(config, 200, {
          accessToken: 'active-token-before-network-failure',
          expiresInSeconds: 900,
          user: PLANNER_USER,
        });
      }
      if (config.url === '/auth/me') {
        return makeResponse(config, 200, PLANNER_USER);
      }
      if (config.url === '/auth/logout') {
        throw makeNetworkError(config);
      }
      if (config.url === '/health') {
        return makeResponse(config, 200, { status: 'UP', service: 'mepms-api', timestamp: '2026-11-29T05:00:00Z' });
      }
      return makeResponse(config, 200, {});
    };

    const queryClient = createTestQueryClient();
    queryClient.setQueryData(['orders', 'sensitive'], [{ id: 100 }]);

    renderApp({ initialEntries: ['/'], queryClient });
    expect(await screen.findByText(/mepms operations overview/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /account menu/i }));
    const menu = await screen.findByRole('menu');
    await user.click(within(menu).getByRole('menuitem', { name: /sign out/i }));

    // Local session & cache MUST be cleared and login page shows clear network notice
    expect(await screen.findByRole('button', { name: /sign in/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(getAccessToken()).toBeNull();
    });
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(screen.getByRole('status')).toHaveTextContent(/could not be reached to confirm session termination/i);
  });
});
