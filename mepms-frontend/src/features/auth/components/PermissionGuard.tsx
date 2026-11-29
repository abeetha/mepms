import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ForbiddenPage } from '../../common/pages/ForbiddenPage';
import type { PermissionCode } from '../permissions';
import { useAuth } from '../useAuth';
import { AuthLoadingScreen } from './AuthLoadingScreen';

interface PermissionGuardProps {
  permission?: PermissionCode;
  anyOf?: readonly PermissionCode[];
  allOf?: readonly PermissionCode[];
  children?: ReactNode;
}

export function PermissionGuard({ permission, anyOf, allOf, children }: PermissionGuardProps) {
  const { isAuthenticated, isInitializing, hasPermission, hasAnyPermission, hasAllPermissions } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  const meetsSingle = permission ? hasPermission(permission) : true;
  const meetsAny = anyOf && anyOf.length > 0 ? hasAnyPermission(anyOf) : true;
  const meetsAll = allOf && allOf.length > 0 ? hasAllPermissions(allOf) : true;

  if (!meetsSingle || !meetsAny || !meetsAll) {
    return <ForbiddenPage />;
  }

  return children ? <>{children}</> : <Outlet />;
}
