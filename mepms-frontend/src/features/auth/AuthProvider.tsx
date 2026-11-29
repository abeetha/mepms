import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  beginLogoutTransition,
  endLogoutTransition,
  getAuthSessionEpoch,
  invalidateInFlightAuthSession,
  registerAuthSessionCallbacks,
} from '../../shared/api/httpClient';
import { ApiError, normalizeApiError } from '../../shared/api/problemDetail';
import { getCurrentUserApi, loginApi, logoutApi } from './authApi';
import { invalidateAuthBootstrap, restoreAuthSessionOnce } from './authBootstrap';
import { AuthContext, type AuthContextValue } from './authContext';
import { clearAccessToken, setAccessToken } from './tokenStore';
import type { LoginRequest, LogoutResult, UserProfile } from './types';

const EMPTY_LIST: readonly string[] = Object.freeze([]);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [logoutNotice, setLogoutNotice] = useState<string | null>(null);

  const clearLogoutNotice = useCallback(() => {
    setLogoutNotice(null);
  }, []);

  useEffect(() => {
    return registerAuthSessionCallbacks({
      onSessionRefreshed: (auth) => {
        if (auth.user) {
          setUser(auth.user);
        }
      },
      onSessionExpired: () => {
        invalidateAuthBootstrap();
        clearAccessToken();
        setUser(null);
        setIsInitializing(false);
        queryClient.clear();
      },
    });
  }, [queryClient]);

  useEffect(() => {
    let active = true;
    const bootstrapEpoch = getAuthSessionEpoch();

    restoreAuthSessionOnce().then((restoredUser) => {
      if (!active || bootstrapEpoch !== getAuthSessionEpoch()) {
        return;
      }
      setUser(restoredUser);
      setIsInitializing(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials: LoginRequest): Promise<UserProfile> => {
    invalidateAuthBootstrap();
    const loginEpoch = invalidateInFlightAuthSession();
    setLogoutNotice(null);

    const authResponse = await loginApi(credentials);
    if (loginEpoch !== getAuthSessionEpoch()) {
      throw new ApiError({
        status: 401,
        title: 'Unauthorized',
        detail: 'Authentication state changed while signing in.',
      });
    }

    setAccessToken(authResponse.accessToken);
    const profile = authResponse.user ?? (await getCurrentUserApi({ skipAuthRefresh: true }));

    if (loginEpoch !== getAuthSessionEpoch()) {
      clearAccessToken();
      throw new ApiError({
        status: 401,
        title: 'Unauthorized',
        detail: 'Authentication state changed while loading user profile.',
      });
    }

    setUser(profile);
    setIsInitializing(false);
    return profile;
  }, []);

  const logout = useCallback(async (): Promise<LogoutResult> => {
    invalidateAuthBootstrap();
    beginLogoutTransition();

    let warning: string | undefined;
    try {
      await logoutApi();
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      warning = normalized.isNetworkError
        ? 'Signed out locally, but the server could not be reached to confirm session termination.'
        : 'Signed out locally, though the server returned an error while terminating the session.';
    } finally {
      clearAccessToken();
      setLogoutNotice(warning ?? null);
      setUser(null);
      setIsInitializing(false);
      queryClient.clear();
      endLogoutTransition();
    }

    return warning ? { warning } : {};
  }, [queryClient]);

  const roles = user?.roles ?? EMPTY_LIST;
  const permissions = user?.permissions ?? EMPTY_LIST;

  const hasRole = useCallback(
    (role: string) => roles.includes(role),
    [roles],
  );

  const hasAnyRole = useCallback(
    (requiredRoles: readonly string[]) => requiredRoles.some((role) => roles.includes(role)),
    [roles],
  );

  const hasPermission = useCallback(
    (permission: string) => permissions.includes(permission),
    [permissions],
  );

  const hasAnyPermission = useCallback(
    (requiredPermissions: readonly string[]) =>
      requiredPermissions.some((permission) => permissions.includes(permission)),
    [permissions],
  );

  const hasAllPermissions = useCallback(
    (requiredPermissions: readonly string[]) =>
      requiredPermissions.every((permission) => permissions.includes(permission)),
    [permissions],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      isAuthenticated: user !== null,
      isInitializing,
      user,
      roles,
      permissions,
      logoutNotice,
      clearLogoutNotice,
      login,
      logout,
      hasRole,
      hasAnyRole,
      hasPermission,
      hasAnyPermission,
      hasAllPermissions,
    }),
    [
      user,
      isInitializing,
      roles,
      permissions,
      logoutNotice,
      clearLogoutNotice,
      login,
      logout,
      hasRole,
      hasAnyRole,
      hasPermission,
      hasAnyPermission,
      hasAllPermissions,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
