export const SUPER_ADMIN_ROLE_CODE = 'SUPER_ADMIN';

/**
 * Matches IdentitySecurityPolicy.CRITICAL_SUPER_ADMIN_PERMISSIONS on the backend.
 * Backend enforces these unconditionally; UI mirrors them to prevent accidental lockout.
 */
export const CRITICAL_SUPER_ADMIN_PERMISSIONS: readonly string[] = [
  'USER_READ',
  'USER_WRITE',
  'ROLE_READ',
  'ROLE_WRITE',
  'AUDIT_READ',
];

/**
 * Matches IdentitySecurityPolicy.ELEVATED_ADMIN_PERMISSIONS on the backend.
 */
export const ELEVATED_ADMIN_PERMISSIONS: readonly string[] = ['USER_WRITE', 'ROLE_WRITE'];

export interface PermissionRecord {
  id: number;
  code: string;
  module: string;
  description: string | null;
}

export interface RoleRecord {
  id: number;
  code: string;
  name: string;
  description: string | null;
  permissions: string[];
}

export interface RoleListParams {
  search?: string;
  page: number;
  size: number;
  sort?: string;
}

export interface PermissionListParams {
  module?: string;
  search?: string;
  page: number;
  size: number;
  sort?: string;
}

export interface CreateRolePayload {
  code: string;
  name: string;
  description?: string;
  permissionCodes: string[];
}

export interface UpdateRolePayload {
  name: string;
  description?: string;
  permissionCodes: string[];
}

export function isSuperAdminRoleCode(code: string): boolean {
  return code.trim().toUpperCase() === SUPER_ADMIN_ROLE_CODE;
}

export function isElevatedRole(role: RoleRecord): boolean {
  return (
    isSuperAdminRoleCode(role.code) ||
    role.permissions.some((code) => ELEVATED_ADMIN_PERMISSIONS.includes(code))
  );
}
