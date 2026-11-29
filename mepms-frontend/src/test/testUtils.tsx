import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { ThemeProvider } from '../app/providers/ThemeProvider';
import { AuthContext, type AuthContextValue } from '../features/auth/authContext';
import type { UserProfile } from '../features/auth/types';
import { NotificationProvider } from '../shared/components/notifications/NotificationProvider';

export function makeMockResponse<T>(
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

export function makeMockError(
  config: InternalAxiosRequestConfig,
  status: number,
  data: unknown,
): AxiosError {
  return new AxiosError(
    `HTTP ${status}`,
    AxiosError.ERR_BAD_REQUEST,
    config,
    undefined,
    makeMockResponse(config, status, data),
  );
}

export function createMockAuthValue(user: UserProfile): AuthContextValue {
  return {
    isAuthenticated: true,
    isInitializing: false,
    user,
    roles: user.roles,
    permissions: user.permissions,
    logoutNotice: null,
    clearLogoutNotice: () => undefined,
    login: async () => user,
    logout: async () => ({}),
    hasRole: (role: string) => user.roles.includes(role),
    hasAnyRole: (requiredRoles: readonly string[]) =>
      requiredRoles.some((role) => user.roles.includes(role)),
    hasPermission: (permission: string) => user.permissions.includes(permission),
    hasAnyPermission: (requiredPermissions: readonly string[]) =>
      requiredPermissions.some((permission) => user.permissions.includes(permission)),
    hasAllPermissions: (requiredPermissions: readonly string[]) =>
      requiredPermissions.every((permission) => user.permissions.includes(permission)),
  };
}

export function renderWithAdminProviders(
  ui: ReactNode,
  options: {
    user: UserProfile;
    initialEntries?: string[];
    queryClient?: QueryClient;
  },
) {
  const queryClient =
    options.queryClient ??
    new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

  const authValue = createMockAuthValue(options.user);

  const rendered = render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <NotificationProvider>
          <AuthContext.Provider value={authValue}>
            <MemoryRouter initialEntries={options.initialEntries ?? ['/']}>{ui}</MemoryRouter>
          </AuthContext.Provider>
        </NotificationProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );

  return { ...rendered, queryClient };
}
