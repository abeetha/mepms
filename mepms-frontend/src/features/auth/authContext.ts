import { createContext } from 'react';
import type { LoginRequest, LogoutResult, UserProfile } from './types';

export interface AuthContextValue {
  isAuthenticated: boolean;
  isInitializing: boolean;
  user: UserProfile | null;
  roles: readonly string[];
  permissions: readonly string[];
  logoutNotice: string | null;
  clearLogoutNotice: () => void;
  login: (credentials: LoginRequest) => Promise<UserProfile>;
  logout: () => Promise<LogoutResult>;
  hasRole: (role: string) => boolean;
  hasAnyRole: (requiredRoles: readonly string[]) => boolean;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (requiredPermissions: readonly string[]) => boolean;
  hasAllPermissions: (requiredPermissions: readonly string[]) => boolean;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
