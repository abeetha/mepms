import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AxiosAdapter } from 'axios';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { httpClient, resetHttpClientAuthState } from '../../../shared/api/httpClient';
import { makeMockError, makeMockResponse, renderWithAdminProviders } from '../../../test/testUtils';
import type { UserProfile } from '../../auth/types';
import type { RoleRecord } from '../../roles/types';
import { UsersPage } from '../pages/UsersPage';
import type { UserRecord } from '../types';

const SUPER_ADMIN: UserProfile = {
  id: 1,
  username: 'sysadmin',
  email: 'sysadmin@mepms.test',
  fullName: 'System Administrator',
  roles: ['SUPER_ADMIN'],
  permissions: ['USER_READ', 'USER_WRITE', 'ROLE_READ', 'ROLE_WRITE', 'AUDIT_READ'],
};

const READ_ONLY_USER: UserProfile = {
  id: 2,
  username: 'user_viewer',
  email: 'viewer@mepms.test',
  fullName: 'User Viewer',
  roles: ['USER_VIEWER'],
  permissions: ['USER_READ'],
};

const SAMPLE_ROLES: RoleRecord[] = [
  {
    id: 1,
    code: 'SUPER_ADMIN',
    name: 'Super Administrator',
    description: 'Full access',
    permissions: ['USER_READ', 'USER_WRITE', 'ROLE_READ', 'ROLE_WRITE', 'AUDIT_READ'],
  },
  {
    id: 2,
    code: 'PLANNER',
    name: 'Production Planner',
    description: 'Plans lines',
    permissions: ['ORDER_READ', 'PLANNING_READ'],
  },
  {
    id: 3,
    code: 'MERCHANDISER',
    name: 'Merchandiser',
    description: 'Manages orders',
    permissions: ['BUYER_READ', 'ORDER_READ'],
  },
];

const SAMPLE_USERS: UserRecord[] = [
  {
    id: 1,
    username: 'sysadmin',
    email: 'sysadmin@mepms.test',
    fullName: 'System Administrator',
    active: true,
    roles: ['SUPER_ADMIN'],
    createdAt: '2026-11-20T08:00:00Z',
    updatedAt: '2026-11-20T08:00:00Z',
  },
  {
    id: 10,
    username: 'planner01',
    email: 'planner01@mepms.test',
    fullName: 'Priya Planner',
    active: true,
    roles: ['PLANNER'],
    createdAt: '2026-11-21T08:00:00Z',
    updatedAt: '2026-11-21T08:00:00Z',
  },
  {
    id: 11,
    username: 'inactive_merch',
    email: 'inactive@mepms.test',
    fullName: 'Former Merchandiser',
    active: false,
    roles: ['MERCHANDISER'],
    createdAt: '2026-11-22T08:00:00Z',
    updatedAt: '2026-11-22T08:00:00Z',
  },
];

describe('UsersPage (M1.6 User Management)', () => {
  const originalAdapter = httpClient.defaults.adapter;

  beforeEach(() => {
    resetHttpClientAuthState();
  });

  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter;
    resetHttpClientAuthState();
  });

  it('renders loading skeleton, user table, server-side pagination, search, active filter, and user detail view', async () => {
    const user = userEvent.setup();
    const seenListParams: Record<string, unknown>[] = [];
    let resolveFirstFetch!: () => void;
    const gate = new Promise<void>((resolve) => {
      resolveFirstFetch = resolve;
    });
    let isFirst = true;

    const adapter: AxiosAdapter = async (config) => {
      if (config.url === '/users') {
        if (isFirst) {
          isFirst = false;
          await gate;
        }
        const params = (config.params ?? {}) as Record<string, unknown>;
        seenListParams.push(params);

        const page = Number(params.page ?? 0);
        const search = typeof params.search === 'string' ? params.search.toLowerCase() : '';
        const active = typeof params.active === 'boolean' ? params.active : null;

        const filtered = SAMPLE_USERS.filter((item) => {
          const matchesSearch =
            !search ||
            item.username.toLowerCase().includes(search) ||
            item.email.toLowerCase().includes(search);
          const matchesActive = active === null || item.active === active;
          return matchesSearch && matchesActive;
        });

        return makeMockResponse(config, 200, {
          content: page === 1 ? [SAMPLE_USERS[2]] : filtered,
          page,
          size: Number(params.size ?? 20),
          totalElements: search || active !== null ? filtered.length : 25,
          totalPages: search || active !== null ? 1 : 2,
          first: page === 0,
          last: page > 0,
        });
      }
      if (config.url === '/users/10') {
        return makeMockResponse(config, 200, SAMPLE_USERS[1]);
      }
      if (config.url === '/roles') {
        return makeMockResponse(config, 200, {
          content: SAMPLE_ROLES,
          page: 0,
          size: 100,
          totalElements: SAMPLE_ROLES.length,
          totalPages: 1,
          first: true,
          last: true,
        });
      }
      return makeMockResponse(config, 200, {});
    };
    httpClient.defaults.adapter = adapter;

    renderWithAdminProviders(<UsersPage />, { user: SUPER_ADMIN });

    // Loading skeleton shown initially
    expect(screen.getByRole('status', { name: /loading table data/i })).toBeInTheDocument();
    resolveFirstFetch();

    // User rows render without ever showing passwordHash
    expect(await screen.findByText('Priya Planner')).toBeInTheDocument();
    expect(screen.getByText('@planner01')).toBeInTheDocument();
    expect(screen.getByText('planner01@mepms.test')).toBeInTheDocument();

    // Self-deactivation button on sysadmin row MUST be disabled
    expect(screen.getByRole('button', { name: /deactivate sysadmin/i })).toBeDisabled();

    // Server-side pagination to next page
    await user.click(screen.getByRole('button', { name: /go to next page/i }));
    await waitFor(() => {
      expect(seenListParams.some((p) => p.page === 1)).toBe(true);
    });

    // Search by email/username triggers server-side search and resets page to 0
    const searchInput = screen.getByLabelText(/search users/i);
    await user.type(searchInput, 'planner01@mepms.test{Enter}');
    await waitFor(() => {
      expect(
        seenListParams.some((p) => p.search === 'planner01@mepms.test' && p.page === 0),
      ).toBe(true);
    });

    // Filter by Active status
    await user.click(screen.getByLabelText(/status/i));
    await user.click(await screen.findByRole('option', { name: /inactive only/i }));
    await waitFor(() => {
      expect(seenListParams.some((p) => p.active === false)).toBe(true);
    });

    // Empty state shown when combined search + active=false returns 0 rows
    expect(await screen.findByText(/no matching users/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /clear filters/i }));
    expect(await screen.findByText('Priya Planner')).toBeInTheDocument();

    // Open User Detail Dialog via GET /users/{id}
    await user.click(screen.getByRole('button', { name: /view details for planner01/i }));
    const detailDialog = await screen.findByRole('dialog', { name: /user details/i });
    expect(within(detailDialog).getByText('Priya Planner')).toBeInTheDocument();
    expect(within(detailDialog).getByText(/enabled for authentication/i)).toBeInTheDocument();
  });

  it('validates and submits Create User, Edit User (conditional password), and Status Change confirmation', async () => {
    const user = userEvent.setup();
    let createdPayload: unknown = null;
    let updatedPayload: unknown = null;
    let statusPayload: unknown = null;
    let usersList = [...SAMPLE_USERS];

    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/users' && config.method === 'get') {
        return makeMockResponse(config, 200, {
          content: usersList,
          page: 0,
          size: 20,
          totalElements: usersList.length,
          totalPages: 1,
          first: true,
          last: true,
        });
      }
      if (config.url === '/roles') {
        return makeMockResponse(config, 200, {
          content: SAMPLE_ROLES,
          page: 0,
          size: 100,
          totalElements: SAMPLE_ROLES.length,
          totalPages: 1,
          first: true,
          last: true,
        });
      }
      if (config.url === '/users' && config.method === 'post') {
        createdPayload = JSON.parse(String(config.data));
        const created: UserRecord = {
          id: 99,
          username: 'new_planner',
          email: 'new_planner@mepms.test',
          fullName: 'New Planner',
          active: true,
          roles: ['PLANNER'],
          createdAt: '2026-11-29T05:00:00Z',
          updatedAt: '2026-11-29T05:00:00Z',
        };
        usersList = [created, ...usersList];
        return makeMockResponse(config, 201, created);
      }
      if (config.url === '/users/10' && config.method === 'put') {
        updatedPayload = JSON.parse(String(config.data));
        const updated: UserRecord = {
          ...SAMPLE_USERS[1],
          fullName: 'Priya Senior Planner',
          roles: ['MERCHANDISER', 'PLANNER'],
        };
        usersList = usersList.map((u) => (u.id === 10 ? updated : u));
        return makeMockResponse(config, 200, updated);
      }
      if (config.url === '/users/10/status' && config.method === 'patch') {
        statusPayload = JSON.parse(String(config.data));
        const updated: UserRecord = { ...SAMPLE_USERS[1], active: false };
        usersList = usersList.map((u) => (u.id === 10 ? updated : u));
        return makeMockResponse(config, 200, updated);
      }
      return makeMockResponse(config, 200, {});
    };

    renderWithAdminProviders(<UsersPage />, { user: SUPER_ADMIN });
    expect(await screen.findByText('Priya Planner')).toBeInTheDocument();

    // 1. Create User: validation first, then valid submission
    await user.click(screen.getByRole('button', { name: /create user/i }));
    const createDialog = await screen.findByRole('dialog', { name: /create user/i });
    await user.click(within(createDialog).getByRole('button', { name: /create user/i }));
    expect(await within(createDialog).findByText(/username must be at least 3 characters/i)).toBeInTheDocument();
    expect(within(createDialog).getByText(/select at least one role/i)).toBeInTheDocument();

    await user.type(within(createDialog).getByLabelText(/^username/i), 'new_planner');
    await user.type(within(createDialog).getByLabelText(/email address/i), 'new_planner@mepms.test');
    await user.type(within(createDialog).getByLabelText(/full name/i), 'New Planner');
    await user.type(within(createDialog).getByLabelText(/initial password/i), 'StrongPass#2026');
    await user.click(within(createDialog).getByLabelText(/production planner/i));
    await user.click(within(createDialog).getByRole('button', { name: /create user/i }));

    await waitFor(() => {
      expect(createdPayload).toEqual({
        username: 'new_planner',
        email: 'new_planner@mepms.test',
        fullName: 'New Planner',
        password: 'StrongPass#2026',
        roleCodes: ['PLANNER'],
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // 2. Edit User: username immutable, password field hidden until toggled
    await user.click(screen.getByRole('button', { name: /edit planner01/i }));
    const editDialog = await screen.findByRole('dialog', { name: /edit user — planner01/i });
    expect(within(editDialog).getByLabelText(/^username/i)).toBeDisabled();
    expect(within(editDialog).queryByLabelText(/new password/i)).not.toBeInTheDocument();

    const fullNameInput = within(editDialog).getByLabelText(/full name/i);
    await user.clear(fullNameInput);
    await user.type(fullNameInput, 'Priya Senior Planner');
    await user.click(within(editDialog).getByLabelText(/merchandiser/i));
    await user.click(within(editDialog).getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(updatedPayload).toEqual({
        email: 'planner01@mepms.test',
        fullName: 'Priya Senior Planner',
        roleCodes: ['PLANNER', 'MERCHANDISER'],
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // 3. Deactivate User via ConfirmDialog -> PATCH /users/10/status
    await user.click(screen.getByRole('button', { name: /deactivate planner01/i }));
    const confirmDialog = await screen.findByRole('dialog', { name: /deactivate user "planner01"/i });
    expect(within(confirmDialog).getByText(/revokes all active refresh tokens/i)).toBeInTheDocument();
    await user.click(within(confirmDialog).getByRole('button', { name: /deactivate user/i }));

    await waitFor(() => {
      expect(statusPayload).toEqual({ active: false });
    });
  });

  it('hides write actions when user only has USER_READ and renders API ErrorState with retry', async () => {
    const user = userEvent.setup();
    let failFirst = true;

    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/users') {
        if (failFirst) {
          failFirst = false;
          throw makeMockError(config, 500, {
            title: 'Internal Server Error',
            status: 500,
            detail: 'Database temporarily unavailable.',
          });
        }
        return makeMockResponse(config, 200, {
          content: [SAMPLE_USERS[1]],
          page: 0,
          size: 20,
          totalElements: 1,
          totalPages: 1,
          first: true,
          last: true,
        });
      }
      return makeMockResponse(config, 200, {});
    };

    renderWithAdminProviders(<UsersPage />, { user: READ_ONLY_USER });

    // API ErrorState rendered with Retry button
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/database temporarily unavailable/i);

    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('Priya Planner')).toBeInTheDocument();

    // Write controls hidden without USER_WRITE
    expect(screen.queryByRole('button', { name: /create user/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit planner01/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /deactivate planner01/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /view details for planner01/i })).toBeInTheDocument();
  });
});
