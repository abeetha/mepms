import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AxiosAdapter } from 'axios';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { httpClient, resetHttpClientAuthState } from '../../../shared/api/httpClient';
import { makeMockError, makeMockResponse, renderWithAdminProviders } from '../../../test/testUtils';
import type { UserProfile } from '../../auth/types';
import { UnitsOfMeasurementPage } from '../pages/UnitsOfMeasurementPage';
import type { UnitOfMeasurementRecord } from '../types';

const WRITE_USER: UserProfile = {
  id: 101,
  username: 'ref_steward',
  email: 'ref_steward@mepms.test',
  fullName: 'Reference Data Steward',
  roles: ['MASTER_DATA_STEWARD'],
  permissions: ['MASTER_DATA_READ', 'MASTER_DATA_WRITE'],
};

const READ_ONLY_USER: UserProfile = {
  id: 102,
  username: 'merch_reader',
  email: 'merch_reader@mepms.test',
  fullName: 'Merchandiser Reader',
  roles: ['MERCHANDISER'],
  permissions: ['MASTER_DATA_READ'],
};

const SAMPLE_UOMS: UnitOfMeasurementRecord[] = [
  {
    id: 1,
    code: 'MTR',
    name: 'Meter',
    symbol: 'm',
    category: 'LENGTH',
    decimalPrecision: 2,
    description: 'Metric fabric length',
    active: true,
    createdAt: '2026-11-29T06:00:00Z',
    updatedAt: '2026-11-29T06:00:00Z',
  },
  {
    id: 2,
    code: 'KG',
    name: 'Kilogram',
    symbol: 'kg',
    category: 'WEIGHT',
    decimalPrecision: 3,
    description: 'Fabric weight unit',
    active: true,
    createdAt: '2026-11-29T06:05:00Z',
    updatedAt: '2026-11-29T06:05:00Z',
  },
  {
    id: 3,
    code: 'PCS',
    name: 'Piece',
    symbol: 'pcs',
    category: 'COUNT',
    decimalPrecision: 0,
    description: 'Individual trim count',
    active: false,
    createdAt: '2026-11-29T06:10:00Z',
    updatedAt: '2026-11-29T06:10:00Z',
  },
];

describe('UnitsOfMeasurementPage (M2.3)', () => {
  const originalAdapter = httpClient.defaults.adapter;

  beforeEach(() => {
    resetHttpClientAuthState();
  });

  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter;
    resetHttpClientAuthState();
  });

  it('shows loading skeleton, server-side pagination, search, category filter, empty state, and detail dialog', async () => {
    const user = userEvent.setup();
    const seenParams: Record<string, unknown>[] = [];
    let releaseFirstFetch!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirstFetch = resolve;
    });
    let isFirst = true;

    const adapter: AxiosAdapter = async (config) => {
      if (config.url === '/units-of-measurement') {
        if (isFirst) {
          isFirst = false;
          await firstGate;
        }
        const params = (config.params ?? {}) as Record<string, unknown>;
        seenParams.push(params);

        const page = Number(params.page ?? 0);
        const search = typeof params.search === 'string' ? params.search.toLowerCase() : '';
        const category = typeof params.category === 'string' ? params.category : '';
        const active = typeof params.active === 'boolean' ? params.active : null;

        const filtered = SAMPLE_UOMS.filter((item) => {
          const matchesSearch =
            !search ||
            item.code.toLowerCase().includes(search) ||
            item.name.toLowerCase().includes(search) ||
            item.symbol.toLowerCase().includes(search);
          const matchesCategory = !category || item.category === category;
          const matchesActive = active === null || item.active === active;
          return matchesSearch && matchesCategory && matchesActive;
        });

        const hasFilter = Boolean(search || category || active !== null);
        return makeMockResponse(config, 200, {
          content: page === 1 ? [SAMPLE_UOMS[2]] : filtered,
          page,
          size: Number(params.size ?? 20),
          totalElements: hasFilter ? filtered.length : 25,
          totalPages: hasFilter ? 1 : 2,
          first: page === 0,
          last: page > 0 || hasFilter,
        });
      }
      if (config.url === '/units-of-measurement/1') {
        return makeMockResponse(config, 200, SAMPLE_UOMS[0]);
      }
      return makeMockResponse(config, 200, {});
    };
    httpClient.defaults.adapter = adapter;

    renderWithAdminProviders(<UnitsOfMeasurementPage />, { user: WRITE_USER });

    // Loading state displayed before response resolves
    expect(screen.getByRole('status', { name: /loading table data/i })).toBeInTheDocument();
    releaseFirstFetch();

    // Table rows render
    expect(await screen.findByText('Meter')).toBeInTheDocument();
    expect(screen.getByText('MTR')).toBeInTheDocument();
    expect(screen.getByText('Kilogram')).toBeInTheDocument();

    // Server-side pagination to next page
    await user.click(screen.getByRole('button', { name: /go to next page/i }));
    await waitFor(() => {
      expect(seenParams.some((p) => p.page === 1)).toBe(true);
    });

    // Category filter (WEIGHT) resets page to 0 and sends category param
    await user.click(screen.getByLabelText(/^category$/i));
    await user.click(await screen.findByRole('option', { name: 'WEIGHT' }));
    await waitFor(() => {
      expect(seenParams.some((p) => p.category === 'WEIGHT' && p.page === 0)).toBe(true);
    });
    expect(await screen.findByText('Kilogram')).toBeInTheDocument();
    expect(screen.queryByText('Meter')).not.toBeInTheDocument();

    // Search filter with non-matching term renders EmptyState and Clear Filters restores rows
    await user.type(screen.getByLabelText(/search units/i), 'nonexistent{Enter}');
    expect(await screen.findByText(/no matching units of measurement/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /clear filters/i }));
    expect(await screen.findByText('Meter')).toBeInTheDocument();

    // Open detail dialog via GET /units-of-measurement/1
    await user.click(screen.getByRole('button', { name: /view details for mtr/i }));
    const dialog = await screen.findByRole('dialog', { name: /unit of measurement details/i });
    expect(within(dialog).getByText(/2 decimal places/i)).toBeInTheDocument();
  });

  it('supports UoM creation, editing, status confirmation, duplicate 409/400 error handling, and prevents duplicate submissions', async () => {
    const user = userEvent.setup();
    let units = [...SAMPLE_UOMS];
    let createCalls = 0;
    let createPayload: unknown = null;
    let updatePayload: unknown = null;
    let statusPayload: unknown = null;
    let releaseSlowCreate: (() => void) | null = null;

    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/units-of-measurement' && config.method === 'get') {
        return makeMockResponse(config, 200, {
          content: units,
          page: 0,
          size: 20,
          totalElements: units.length,
          totalPages: 1,
          first: true,
          last: true,
        });
      }
      if (config.url === '/units-of-measurement' && config.method === 'post') {
        createCalls += 1;
        const parsed = JSON.parse(String(config.data)) as {
          code: string;
          name: string;
          symbol: string;
          category: UnitOfMeasurementRecord['category'];
          decimalPrecision: number;
          description: string | null;
        };
        if (parsed.code === 'MTR') {
          throw makeMockError(config, 409, {
            type: 'https://mepms.local/errors/conflict',
            title: 'Conflict',
            status: 409,
            detail: 'UoM code already exists: MTR',
          });
        }
        if (releaseSlowCreate === null) {
          await new Promise<void>((resolve) => {
            releaseSlowCreate = resolve;
          });
        }
        createPayload = parsed;
        const created: UnitOfMeasurementRecord = {
          id: 44,
          ...parsed,
          active: true,
          createdAt: '2026-11-29T07:00:00Z',
          updatedAt: '2026-11-29T07:00:00Z',
        };
        units = [...units, created];
        return makeMockResponse(config, 201, created);
      }
      if (config.url === '/units-of-measurement/1' && config.method === 'put') {
        updatePayload = JSON.parse(String(config.data));
        const updated: UnitOfMeasurementRecord = {
          ...SAMPLE_UOMS[0],
          name: 'Linear Meter',
          symbol: 'lm',
          decimalPrecision: 3,
        };
        units = units.map((item) => (item.id === 1 ? updated : item));
        return makeMockResponse(config, 200, updated);
      }
      if (config.url === '/units-of-measurement/1/status' && config.method === 'patch') {
        statusPayload = JSON.parse(String(config.data));
        const updated: UnitOfMeasurementRecord = { ...SAMPLE_UOMS[0], active: false };
        units = units.map((item) => (item.id === 1 ? updated : item));
        return makeMockResponse(config, 200, updated);
      }
      return makeMockResponse(config, 200, {});
    };

    renderWithAdminProviders(<UnitsOfMeasurementPage />, { user: WRITE_USER });
    expect(await screen.findByText('Meter')).toBeInTheDocument();

    // 1. Create validation + duplicate 409 conflict
    await user.click(screen.getByRole('button', { name: /create unit/i }));
    const createDialog = await screen.findByRole('dialog', { name: /create unit of measurement/i });
    await user.click(within(createDialog).getByRole('button', { name: /create unit/i }));
    expect(await within(createDialog).findByText(/uom code is required/i)).toBeInTheDocument();
    expect(within(createDialog).getByText(/uom name is required/i)).toBeInTheDocument();

    await user.type(within(createDialog).getByLabelText(/unit code/i), 'mtr');
    await user.type(within(createDialog).getByLabelText(/unit name/i), 'Duplicate Meter');
    await user.type(within(createDialog).getByLabelText(/symbol/i), 'm');
    await user.click(within(createDialog).getByRole('button', { name: /create unit/i }));

    expect(await within(createDialog).findByRole('alert')).toHaveTextContent(
      /uom code already exists: mtr/i,
    );
    expect(createCalls).toBe(1);

    // 2. Fix code and rapidly double-click submit -> duplicate submission prevented!
    const codeInput = within(createDialog).getByLabelText(/unit code/i);
    await user.clear(codeInput);
    await user.type(codeInput, 'yrd');
    const nameInput = within(createDialog).getByLabelText(/unit name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Yard');
    const symbolInput = within(createDialog).getByLabelText(/symbol/i);
    await user.clear(symbolInput);
    await user.type(symbolInput, 'yd');

    const submitBtn = within(createDialog).getByRole('button', { name: /create unit/i });
    await user.dblClick(submitBtn);

    await waitFor(() => {
      expect(releaseSlowCreate).not.toBeNull();
    });
    expect(createCalls).toBe(2); // 1 from 409 attempt + strictly 1 from double-click
    releaseSlowCreate!();

    await waitFor(() => {
      expect(createPayload).toEqual({
        code: 'YRD',
        name: 'Yard',
        symbol: 'yd',
        category: 'LENGTH',
        decimalPrecision: 2,
        description: null,
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // 3. Edit UoM (code immutable)
    await user.click(screen.getByRole('button', { name: /edit mtr/i }));
    const editDialog = await screen.findByRole('dialog', {
      name: /edit unit of measurement — mtr/i,
    });
    expect(within(editDialog).getByLabelText(/unit code/i)).toBeDisabled();

    const editName = within(editDialog).getByLabelText(/unit name/i);
    await user.clear(editName);
    await user.type(editName, 'Linear Meter');
    const editSymbol = within(editDialog).getByLabelText(/symbol/i);
    await user.clear(editSymbol);
    await user.type(editSymbol, 'lm');
    const editPrecision = within(editDialog).getByLabelText(/decimal precision/i);
    await user.clear(editPrecision);
    await user.type(editPrecision, '3');

    await user.click(within(editDialog).getByRole('button', { name: /save changes/i }));
    await waitFor(() => {
      expect(updatePayload).toEqual({
        name: 'Linear Meter',
        symbol: 'lm',
        category: 'LENGTH',
        decimalPrecision: 3,
        description: 'Metric fabric length',
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // 4. Status toggle confirmation -> PATCH /units-of-measurement/1/status
    await user.click(screen.getByRole('button', { name: /deactivate mtr/i }));
    const confirmDialog = await screen.findByRole('dialog', { name: /deactivate unit "mtr"/i });
    await user.click(within(confirmDialog).getByRole('button', { name: /deactivate unit/i }));

    await waitFor(() => {
      expect(statusPayload).toEqual({ active: false });
    });
  });

  it('hides MASTER_DATA_WRITE actions for read-only users and renders no DELETE button', async () => {
    httpClient.defaults.adapter = async (config) =>
      makeMockResponse(config, 200, {
        content: [SAMPLE_UOMS[0]],
        page: 0,
        size: 20,
        totalElements: 1,
        totalPages: 1,
        first: true,
        last: true,
      });

    renderWithAdminProviders(<UnitsOfMeasurementPage />, { user: READ_ONLY_USER });
    expect(await screen.findByText('Meter')).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: /create unit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit mtr/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /deactivate mtr/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /view details for mtr/i })).toBeInTheDocument();
  });
});
