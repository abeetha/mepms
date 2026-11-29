import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { httpClient, resetHttpClientAuthState } from '../../../shared/api/httpClient';
import { makeMockError, makeMockResponse, renderWithAdminProviders } from '../../../test/testUtils';
import type { UserProfile } from '../../auth/types';
import { RolesPage } from '../pages/RolesPage';
import type { PermissionRecord, RoleRecord } from '../types';

const SUPER_ADMIN: UserProfile = {
  id: 1,
  username: 'sysadmin',
  email: 'sysadmin@mepms.test',
  fullName: 'System Administrator',
  roles: ['SUPER_ADMIN'],
  permissions: ['USER_READ', 'USER_WRITE', 'ROLE_READ', 'ROLE_WRITE', 'AUDIT_READ'],
};

const DELEGATED_ROLE_ADMIN: UserProfile = {
  id: 3,
  username: 'role_admin',
  email: 'role_admin@mepms.test',
  fullName: 'Delegated Role Admin',
  roles: ['DELEGATED_ROLE_ADMIN'],
  permissions: ['ROLE_READ', 'ROLE_WRITE'],
};

const ROLE_READ_ONLY: UserProfile = {
  id: 4,
  username: 'role_viewer',
  email: 'role_viewer@mepms.test',
  fullName: 'Role Viewer',
  roles: ['ROLE_VIEWER'],
  permissions: ['ROLE_READ'],
};

const SAMPLE_PERMISSIONS: PermissionRecord[] = [
  { id: 1, code: 'USER_READ', module: 'IDENTITY', description: 'View users' },
  { id: 2, code: 'USER_WRITE', module: 'IDENTITY', description: 'Manage users' },
  { id: 3, code: 'ROLE_READ', module: 'IDENTITY', description: 'View roles' },
  { id: 4, code: 'ROLE_WRITE', module: 'IDENTITY', description: 'Manage roles' },
  { id: 5, code: 'AUDIT_READ', module: 'AUDIT', description: 'View audit logs' },
  { id: 6, code: 'ORDER_READ', module: 'ORDER', description: 'View customer orders' },
  { id: 7, code: 'ORDER_WRITE', module: 'ORDER', description: 'Create customer orders' },
];

const SAMPLE_ROLES: RoleRecord[] = [
  {
    id: 1,
    code: 'SUPER_ADMIN',
    name: 'Super Administrator',
    description: 'Full system access',
    permissions: [
      'AUDIT_READ',
      'ORDER_READ',
      'ORDER_WRITE',
      'ROLE_READ',
      'ROLE_WRITE',
      'USER_READ',
      'USER_WRITE',
    ],
  },
  {
    id: 2,
    code: 'PLANNER',
    name: 'Production Planner',
    description: 'Plans production schedules',
    permissions: ['ORDER_READ'],
  },
];

describe('RolesPage & Permission Matrix (M1.6 Role Management)', () => {
  const originalAdapter = httpClient.defaults.adapter;

  beforeEach(() => {
    resetHttpClientAuthState();
  });

  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter;
    resetHttpClientAuthState();
  });

  it('displays role table, SUPER_ADMIN critical permission protection, role creation with conflict handling, and cross-role Permission Matrix', async () => {
    const user = userEvent.setup();
    let createdPayload: unknown = null;
    const seenPermissionQueries: Record<string, unknown>[] = [];

    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/roles' && config.method === 'get') {
        return makeMockResponse(config, 200, {
          content: SAMPLE_ROLES,
          page: 0,
          size: 20,
          totalElements: SAMPLE_ROLES.length,
          totalPages: 1,
          first: true,
          last: true,
        });
      }
      if (config.url === '/roles/1' && config.method === 'get') {
        return makeMockResponse(config, 200, SAMPLE_ROLES[0]);
      }
      if (config.url === '/permissions' && config.method === 'get') {
        const params = (config.params ?? {}) as Record<string, unknown>;
        seenPermissionQueries.push(params);
        const mod = typeof params.module === 'string' ? params.module : null;
        const filtered = mod
          ? SAMPLE_PERMISSIONS.filter((p) => p.module === mod)
          : SAMPLE_PERMISSIONS;
        return makeMockResponse(config, 200, {
          content: filtered,
          page: 0,
          size: 100,
          totalElements: filtered.length,
          totalPages: 1,
          first: true,
          last: true,
        });
      }
      if (config.url === '/roles' && config.method === 'post') {
        const parsed = JSON.parse(String(config.data)) as { code: string };
        if (parsed.code === 'PLANNER') {
          throw makeMockError(config, 409, {
            type: 'https://mepms.local/errors/conflict',
            title: 'Conflict',
            status: 409,
            detail: 'Role code already exists: PLANNER',
          });
        }
        createdPayload = parsed;
        return makeMockResponse(config, 201, {
          id: 15,
          code: parsed.code,
          name: 'Order Auditor',
          description: 'Audits orders',
          permissions: ['ORDER_READ'],
        });
      }
      return makeMockResponse(config, 200, {});
    };

    renderWithAdminProviders(<RolesPage />, { user: SUPER_ADMIN });

    // Role table renders SUPER_ADMIN with Protected badge
    expect(await screen.findByText('Super Administrator')).toBeInTheDocument();
    expect(screen.getByText('Protected')).toBeInTheDocument();
    expect(screen.getByText('Production Planner')).toBeInTheDocument();

    // 1. SUPER_ADMIN Edit dialog locks all 5 critical administrative permissions
    await user.click(screen.getByRole('button', { name: /edit super_admin/i }));
    const editDialog = await screen.findByRole('dialog', { name: /edit role — super_admin/i });
    expect(within(editDialog).getByText(/cannot be removed from super_admin/i)).toBeInTheDocument();

    for (const criticalCode of ['USER_READ', 'USER_WRITE', 'ROLE_READ', 'ROLE_WRITE', 'AUDIT_READ']) {
      const checkbox = within(editDialog).getByRole('checkbox', { name: new RegExp(criticalCode) });
      expect(checkbox).toBeChecked();
      expect(checkbox).toBeDisabled();
    }
    // Non-critical permission (ORDER_WRITE) remains editable
    expect(within(editDialog).getByRole('checkbox', { name: /ORDER_WRITE/ })).not.toBeDisabled();
    await user.click(within(editDialog).getByRole('button', { name: /cancel/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // 2. Create Role: duplicate conflict surfaces backend RFC 7807 error, then valid creation succeeds
    await user.click(screen.getByRole('button', { name: /create role/i }));
    const createDialog = await screen.findByRole('dialog', { name: /create role/i });

    await user.type(within(createDialog).getByLabelText(/role code/i), 'PLANNER');
    await user.type(within(createDialog).getByLabelText(/role name/i), 'Duplicate Planner');
    await user.click(within(createDialog).getByRole('checkbox', { name: /ORDER_READ/ }));
    await user.click(within(createDialog).getByRole('button', { name: /create role/i }));

    expect(await within(createDialog).findByRole('alert')).toHaveTextContent(
      /role code already exists: planner/i,
    );

    const codeField = within(createDialog).getByLabelText(/role code/i);
    await user.clear(codeField);
    await user.type(codeField, 'order_auditor');
    await user.click(within(createDialog).getByRole('button', { name: /create role/i }));

    await waitFor(() => {
      expect(createdPayload).toEqual({
        code: 'ORDER_AUDITOR',
        name: 'Duplicate Planner',
        permissionCodes: ['ORDER_READ'],
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // 3. Switch to Permission Matrix tab and filter by module
    await user.click(screen.getByRole('tab', { name: /permission matrix/i }));
    expect(await screen.findByRole('table', { name: /role permission matrix/i })).toBeInTheDocument();
    expect(screen.getByText(/module: identity/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/planner granted order_read/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/planner not granted user_write/i)).toBeInTheDocument();

    // Filter matrix to ORDER module via backend query param
    await user.click(screen.getByLabelText(/^module$/i));
    await user.click(await screen.findByRole('option', { name: 'ORDER' }));
    await waitFor(() => {
      expect(seenPermissionQueries.some((q) => q.module === 'ORDER')).toBe(true);
    });
    expect(screen.queryByText(/module: identity/i)).not.toBeInTheDocument();
    expect(screen.getByText(/module: order/i)).toBeInTheDocument();

    // Verify NO permission creation button exists anywhere
    expect(screen.queryByRole('button', { name: /create permission/i })).not.toBeInTheDocument();
  });

  it('prevents non-SUPER_ADMIN ROLE_WRITE users from editing SUPER_ADMIN and hides write controls for ROLE_READ-only users', async () => {
    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/roles') {
        return makeMockResponse(config, 200, {
          content: SAMPLE_ROLES,
          page: 0,
          size: 20,
          totalElements: SAMPLE_ROLES.length,
          totalPages: 1,
          first: true,
          last: true,
        });
      }
      if (config.url === '/permissions') {
        return makeMockResponse(config, 200, {
          content: SAMPLE_PERMISSIONS,
          page: 0,
          size: 100,
          totalElements: SAMPLE_PERMISSIONS.length,
          totalPages: 1,
          first: true,
          last: true,
        });
      }
      return makeMockResponse(config, 200, {});
    };

    // 1. Delegated ROLE_WRITE user can edit PLANNER, but Edit on SUPER_ADMIN is disabled
    const firstRender = renderWithAdminProviders(<RolesPage />, { user: DELEGATED_ROLE_ADMIN });
    expect(await screen.findByText('Super Administrator')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /edit super_admin/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /edit planner/i })).not.toBeDisabled();
    firstRender.unmount();

    // 2. ROLE_READ-only user does NOT see Create Role or Edit buttons
    renderWithAdminProviders(<RolesPage />, { user: ROLE_READ_ONLY });
    expect(await screen.findByText('Super Administrator')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /create role/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit planner/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /view details for planner/i })).toBeInTheDocument();
  });
});
