import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ForbiddenPage } from '../../common/pages/ForbiddenPage';
import { useAuth } from '../useAuth';
import { AuthLoadingScreen } from './AuthLoadingScreen';

interface RoleGuardProps {
  role?: string;
  anyOf?: readonly string[];
  children?: ReactNode;
}

export function RoleGuard({ role, anyOf, children }: RoleGuardProps) {
  const { isAuthenticated, isInitializing, hasRole, hasAnyRole } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  const meetsSingle = role ? hasRole(role) : true;
  const meetsAny = anyOf && anyOf.length > 0 ? hasAnyRole(anyOf) : true;

  if (!meetsSingle || !meetsAny) {
    return <ForbiddenPage />;
  }

  return children ? <>{children}</> : <Outlet />;
}
