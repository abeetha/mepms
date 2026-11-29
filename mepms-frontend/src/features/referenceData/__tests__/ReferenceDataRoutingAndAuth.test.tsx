import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppRoutes } from '../../../app/router/AppRouter';
import { httpClient, resetHttpClientAuthState } from '../../../shared/api/httpClient';
import { makeMockError, makeMockResponse, renderWithAdminProviders } from '../../../test/testUtils';
import type { UserProfile } from '../../auth/types';
import { uomQueryKeys } from '../hooks/useUnitsOfMeasurement';

const UNAUTHORIZED_USER: UserProfile = {
  id: 201,
  username: 'order_only',
  email: 'order_only@mepms.test',
  fullName: 'Order Clerk',
  roles: ['ORDER_CLERK'],
  permissions: ['ORDER_READ'],
};

const READ_ONLY_USER: UserProfile = {
  id: 202,
  username: 'ref_viewer',
  email: 'ref_viewer@mepms.test',
  fullName: 'Reference Viewer',
  roles: ['PLANNER'],
  permissions: ['MASTER_DATA_READ'],
};

const WRITE_USER: UserProfile = {
  id: 203,
  username: 'ref_admin',
  email: 'ref_admin@mepms.test',
  fullName: 'Reference Admin',
  roles: ['MASTER_DATA_ADMIN'],
  permissions: ['MASTER_DATA_READ', 'MASTER_DATA_WRITE'],
};

const REFERENCE_ROUTES = [
  '/units-of-measurement',
  '/product-categories',
  '/material-categories',
  '/colors',
  '/sizes',
] as const;

describe('Reference Data Routing, Permissions, Error Handling & Cache Invalidation (M2.3)', () => {
  const originalAdapter = httpClient.defaults.adapter;

  beforeEach(() => {
    resetHttpClientAuthState();
  });

  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter;
    resetHttpClientAuthState();
  });

  it('blocks users without MASTER_DATA_READ from all five reference-data routes and hides Reference Data nav group', async () => {
    for (const path of REFERENCE_ROUTES) {
      const rendered = renderWithAdminProviders(<AppRoutes />, {
        user: UNAUTHORIZED_USER,
        initialEntries: [path],
      });

      expect(await screen.findByRole('heading', { name: /access denied/i })).toBeInTheDocument();
      expect(screen.getByText(/403 forbidden/i)).toBeInTheDocument();

      const nav = screen.getByRole('navigation', { name: /main navigation/i });
      expect(within(nav).queryByText('Reference Data')).not.toBeInTheDocument();
      expect(within(nav).queryByText('Units of Measurement')).not.toBeInTheDocument();

      rendered.unmount();
    }
  });

  it('shows Reference Data nav group and allows read access to all five routes for MASTER_DATA_READ users while hiding write actions', async () => {
    httpClient.defaults.adapter = async (config) =>
      makeMockResponse(config, 200, {
        content: [],
        page: 0,
        size: 20,
        totalElements: 0,
        totalPages: 0,
        first: true,
        last: true,
      });

    renderWithAdminProviders(<AppRoutes />, {
      user: READ_ONLY_USER,
      initialEntries: ['/units-of-measurement'],
    });

    expect(
      await screen.findByRole('heading', { name: /units of measurement/i }),
    ).toBeInTheDocument();

    // Navigation shows Reference Data group with all 5 items
    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    expect(within(nav).getAllByText('Reference Data').length).toBeGreaterThan(0);
    expect(within(nav).getAllByText('Units of Measurement').length).toBeGreaterThan(0);
    expect(within(nav).getAllByText('Product Categories').length).toBeGreaterThan(0);
    expect(within(nav).getAllByText('Material Categories').length).toBeGreaterThan(0);
    expect(within(nav).getAllByText('Colors').length).toBeGreaterThan(0);
    expect(within(nav).getAllByText('Sizes').length).toBeGreaterThan(0);

    // Create CTA hidden without MASTER_DATA_WRITE
    expect(screen.queryByRole('button', { name: /create unit/i })).not.toBeInTheDocument();
  });

  it('surfaces backend 403 Forbidden error gracefully when API rejects access', async () => {
    httpClient.defaults.adapter = async (config) => {
      throw makeMockError(config, 403, {
        type: 'https://mepms.local/errors/access-denied',
        title: 'Access Denied',
        status: 403,
        detail: 'You do not have permission to perform this action.',
      });
    };

    renderWithAdminProviders(<AppRoutes />, {
      user: READ_ONLY_USER,
      initialEntries: ['/colors'],
    });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/access denied/i);
    expect(alert).toHaveTextContent(/you do not have permission/i);
  });

  it('invalidates both domain list queries and audit-logs queries after a create mutation', async () => {
    const user = userEvent.setup();
    let getListCalls = 0;

    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/units-of-measurement' && config.method === 'get') {
        getListCalls += 1;
        return makeMockResponse(config, 200, {
          content:
            getListCalls > 1
              ? [
                  {
                    id: 50,
                    code: 'ROLL',
                    name: 'Fabric Roll',
                    symbol: 'roll',
                    category: 'PACK',
                    decimalPrecision: 0,
                    description: null,
                    active: true,
                    createdAt: '2026-11-29T08:00:00Z',
                    updatedAt: '2026-11-29T08:00:00Z',
                  },
                ]
              : [],
          page: 0,
          size: 20,
          totalElements: getListCalls > 1 ? 1 : 0,
          totalPages: getListCalls > 1 ? 1 : 0,
          first: true,
          last: true,
        });
      }
      if (config.url === '/units-of-measurement' && config.method === 'post') {
        return makeMockResponse(config, 201, {
          id: 50,
          code: 'ROLL',
          name: 'Fabric Roll',
          symbol: 'roll',
          category: 'PACK',
          decimalPrecision: 0,
          description: null,
          active: true,
          createdAt: '2026-11-29T08:00:00Z',
          updatedAt: '2026-11-29T08:00:00Z',
        });
      }
      return makeMockResponse(config, 200, {});
    };

    const { queryClient } = renderWithAdminProviders(<AppRoutes />, {
      user: WRITE_USER,
      initialEntries: ['/units-of-measurement'],
    });

    // Seed an audit-logs cache entry to verify mutation marks it invalidated
    queryClient.setQueryData(['audit-logs', 'list'], { content: [] });
    expect(await screen.findByText(/no units of measurement found/i)).toBeInTheDocument();
    expect(getListCalls).toBe(1);

    await user.click(screen.getByRole('button', { name: /create unit/i }));
    const dialog = await screen.findByRole('dialog', { name: /create unit of measurement/i });
    await user.type(within(dialog).getByLabelText(/unit code/i), 'ROLL');
    await user.type(within(dialog).getByLabelText(/unit name/i), 'Fabric Roll');
    await user.type(within(dialog).getByLabelText(/symbol/i), 'roll');
    await user.click(within(dialog).getByRole('button', { name: /create unit/i }));

    // List refetches automatically via cache invalidation and displays the newly created record
    expect(await screen.findByText('Fabric Roll')).toBeInTheDocument();
    await waitFor(() => {
      expect(getListCalls).toBeGreaterThanOrEqual(2);
    });

    // Detail cache populated & audit-logs cache invalidated
    expect(queryClient.getQueryData(uomQueryKeys.detail(50))).toBeDefined();
    const auditState = queryClient.getQueryState(['audit-logs', 'list']);
    expect(auditState?.isInvalidated).toBe(true);
  });
});
