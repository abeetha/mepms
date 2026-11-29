import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { httpClient, resetHttpClientAuthState } from '../../../shared/api/httpClient';
import { makeMockError, makeMockResponse, renderWithAdminProviders } from '../../../test/testUtils';
import type { UserProfile } from '../../auth/types';
import { ColorsPage } from '../pages/ColorsPage';
import { SizesPage } from '../pages/SizesPage';
import type { ColorRecord, SizeRecord } from '../types';

const WRITE_USER: UserProfile = {
  id: 101,
  username: 'ref_steward',
  email: 'ref_steward@mepms.test',
  fullName: 'Reference Data Steward',
  roles: ['MASTER_DATA_STEWARD'],
  permissions: ['MASTER_DATA_READ', 'MASTER_DATA_WRITE'],
};

const SAMPLE_COLORS: ColorRecord[] = [
  {
    id: 1,
    code: 'NVY',
    name: 'Navy Blue',
    hexCode: '#1E3A5F',
    pantoneCode: '19-4024 TCX',
    description: 'Core maritime navy',
    active: true,
    createdAt: '2026-11-29T06:00:00Z',
    updatedAt: '2026-11-29T06:00:00Z',
  },
  {
    id: 2,
    code: 'RAW',
    name: 'Unbleached Greige',
    hexCode: null,
    pantoneCode: null,
    description: null,
    active: true,
    createdAt: '2026-11-29T06:05:00Z',
    updatedAt: '2026-11-29T06:05:00Z',
  },
];

const SAMPLE_SIZES: SizeRecord[] = [
  {
    id: 11,
    code: 'XS',
    name: 'Extra Small',
    sizeGroup: 'ALPHA',
    sortOrder: 10,
    description: null,
    active: true,
    createdAt: '2026-11-29T06:00:00Z',
    updatedAt: '2026-11-29T06:00:00Z',
  },
  {
    id: 12,
    code: 'S',
    name: 'Small',
    sizeGroup: 'ALPHA',
    sortOrder: 20,
    description: null,
    active: true,
    createdAt: '2026-11-29T06:01:00Z',
    updatedAt: '2026-11-29T06:01:00Z',
  },
  {
    id: 13,
    code: 'M',
    name: 'Medium',
    sizeGroup: 'ALPHA',
    sortOrder: 30,
    description: null,
    active: true,
    createdAt: '2026-11-29T06:02:00Z',
    updatedAt: '2026-11-29T06:02:00Z',
  },
  {
    id: 14,
    code: '32/34',
    name: 'Waist 32 Length 34',
    sizeGroup: 'NUMERIC',
    sortOrder: 32,
    description: 'Denim waist/inseam size',
    active: true,
    createdAt: '2026-11-29T06:03:00Z',
    updatedAt: '2026-11-29T06:03:00Z',
  },
];

describe('ColorsPage & SizesPage (M2.3)', () => {
  const originalAdapter = httpClient.defaults.adapter;

  beforeEach(() => {
    resetHttpClientAuthState();
  });

  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter;
    resetHttpClientAuthState();
  });

  it('displays visual hex swatches, validates HEX format, handles duplicate colors, and allows optional blank HEX', async () => {
    const user = userEvent.setup();
    let colors = [...SAMPLE_COLORS];
    let nextId = 3;
    let createdPayload: unknown = null;

    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/colors' && config.method === 'get') {
        return makeMockResponse(config, 200, {
          content: colors,
          page: 0,
          size: 20,
          totalElements: colors.length,
          totalPages: 1,
          first: true,
          last: true,
        });
      }
      if (config.url === '/colors' && config.method === 'post') {
        const parsed = JSON.parse(String(config.data)) as {
          code: string;
          name: string;
          hexCode: string | null;
          pantoneCode: string | null;
          description: string | null;
        };
        if (parsed.code === 'NVY') {
          throw makeMockError(config, 409, {
            type: 'https://mepms.local/errors/conflict',
            title: 'Conflict',
            status: 409,
            detail: 'Color code already exists: NVY',
          });
        }
        createdPayload = parsed;
        const created: ColorRecord = {
          id: nextId++,
          ...parsed,
          active: true,
          createdAt: '2026-11-29T07:00:00Z',
          updatedAt: '2026-11-29T07:00:00Z',
        };
        colors = [...colors, created];
        return makeMockResponse(config, 201, created);
      }
      return makeMockResponse(config, 200, {});
    };

    renderWithAdminProviders(<ColorsPage />, { user: WRITE_USER });

    // Visual swatch rendered with exact HEX for Navy Blue and fallback for null HEX
    expect(await screen.findByText('Navy Blue')).toBeInTheDocument();
    const navySwatch = screen.getByRole('img', { name: /navy blue color swatch #1E3A5F/i });
    expect(navySwatch).toHaveAttribute('data-hex', '#1E3A5F');
    const rawSwatch = screen.getByRole('img', { name: /unbleached greige no hex color assigned/i });
    expect(rawSwatch).toHaveAttribute('data-hex', '');

    // Open Create Color dialog and test invalid HEX validation
    await user.click(screen.getByRole('button', { name: /create color/i }));
    const dialog = await screen.findByRole('dialog', { name: /create color/i });
    await user.type(within(dialog).getByLabelText(/^color code/i), 'olv');
    await user.type(within(dialog).getByLabelText(/^color name/i), 'Olive Drab');
    await user.type(within(dialog).getByLabelText(/^hex color code/i), 'invalid-hex');
    await user.click(within(dialog).getByRole('button', { name: /create color/i }));

    expect(
      await within(dialog).findByText(/hex code must follow #rrggbb format/i),
    ).toBeInTheDocument();

    // Test duplicate color conflict (409)
    const codeInput = within(dialog).getByLabelText(/^color code/i);
    const hexInput = within(dialog).getByLabelText(/^hex color code/i);
    await user.clear(codeInput);
    await user.type(codeInput, 'NVY');
    await user.clear(hexInput);
    await user.type(hexInput, '#556b2f');
    await user.click(within(dialog).getByRole('button', { name: /create color/i }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /color code already exists: nvy/i,
    );

    // Fix code and submit valid lowercase hex -> normalized uppercase #556B2F
    await user.clear(codeInput);
    await user.type(codeInput, 'OLV');
    await user.type(within(dialog).getByLabelText(/^pantone code/i), '18-0430 TCX');
    await user.click(within(dialog).getByRole('button', { name: /create color/i }));

    await waitFor(() => {
      expect(createdPayload).toEqual({
        code: 'OLV',
        name: 'Olive Drab',
        hexCode: '#556B2F',
        pantoneCode: '18-0430 TCX',
        description: null,
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Optional blank HEX submits hexCode: null cleanly
    await user.click(screen.getByRole('button', { name: /create color/i }));
    const secondDialog = await screen.findByRole('dialog', { name: /create color/i });
    await user.type(within(secondDialog).getByLabelText(/^color code/i), 'NAT');
    await user.type(within(secondDialog).getByLabelText(/^color name/i), 'Natural Ecru');
    await user.click(within(secondDialog).getByRole('button', { name: /create color/i }));

    await waitFor(() => {
      expect(createdPayload).toEqual({
        code: 'NAT',
        name: 'Natural Ecru',
        hexCode: null,
        pantoneCode: null,
        description: null,
      });
    });
  });

  it('lists alphanumeric & numeric sizes in backend progression order, renders progression summary, supports sorting, and validates size creation', async () => {
    const user = userEvent.setup();
    const seenParams: Record<string, unknown>[] = [];
    let createdPayload: unknown = null;

    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/sizes' && config.method === 'get') {
        const params = (config.params ?? {}) as Record<string, unknown>;
        seenParams.push(params);
        const group = typeof params.sizeGroup === 'string' ? params.sizeGroup.toUpperCase() : '';
        const filtered = group
          ? SAMPLE_SIZES.filter((s) => s.sizeGroup === group)
          : SAMPLE_SIZES;
        return makeMockResponse(config, 200, {
          content: filtered,
          page: 0,
          size: 20,
          totalElements: filtered.length,
          totalPages: 1,
          first: true,
          last: true,
        });
      }
      if (config.url === '/sizes' && config.method === 'post') {
        createdPayload = JSON.parse(String(config.data));
        return makeMockResponse(config, 201, {
          id: 15,
          ...(createdPayload as Record<string, unknown>),
          active: true,
          createdAt: '2026-11-29T07:00:00Z',
          updatedAt: '2026-11-29T07:00:00Z',
        });
      }
      return makeMockResponse(config, 200, {});
    };

    renderWithAdminProviders(<SizesPage />, { user: WRITE_USER });

    // Initial request omits explicit sort so backend enforces sizeGroup, sortOrder, code, id progression
    expect(await screen.findByText('Extra Small')).toBeInTheDocument();
    expect(seenParams[0]?.sort).toBeUndefined();

    // Verify table rows preserve XS -> S -> M -> 32/34 progression
    const table = screen.getByRole('table', { name: /sizes table/i });
    const rows = within(table).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('XS');
    expect(rows[2]).toHaveTextContent('S');
    expect(rows[3]).toHaveTextContent('M');
    expect(rows[4]).toHaveTextContent('32/34');

    // Configured size progression bar renders ordered chips per group
    expect(screen.getByText('XS (10)')).toBeInTheDocument();
    expect(screen.getByText('S (20)')).toBeInTheDocument();
    expect(screen.getByText('M (30)')).toBeInTheDocument();
    expect(screen.getByText('32/34 (32)')).toBeInTheDocument();

    // Clicking Sort Order column header sends sort=sortOrder,asc
    await user.click(screen.getByRole('button', { name: /sort order/i }));
    await waitFor(() => {
      expect(seenParams.some((p) => p.sort === 'sortOrder,asc')).toBe(true);
    });

    // Filtering by sizeGroup = ALPHA sends exact group query
    await user.type(screen.getByLabelText(/filter by size group/i), 'ALPHA{Enter}');
    await waitFor(() => {
      expect(seenParams.some((p) => p.sizeGroup === 'ALPHA')).toBe(true);
    });

    // Create non-numeric garment size with slashes/letters (2XL/T) and negative sortOrder validation
    await user.click(screen.getByRole('button', { name: /create size/i }));
    const dialog = await screen.findByRole('dialog', { name: /create size/i });

    await user.type(within(dialog).getByLabelText(/size code/i), '2xl/t');
    await user.type(within(dialog).getByLabelText(/size name/i), 'Double XL Tall');
    const sortInput = within(dialog).getByLabelText(/sort order/i);
    await user.clear(sortInput);
    await user.type(sortInput, '-5');
    await user.click(within(dialog).getByRole('button', { name: /create size/i }));

    expect(
      await within(dialog).findByText(/sort order must be a whole number/i),
    ).toBeInTheDocument();

    await user.clear(sortInput);
    await user.type(sortInput, '60');
    await user.click(within(dialog).getByRole('button', { name: /create size/i }));

    await waitFor(() => {
      expect(createdPayload).toEqual({
        code: '2XL/T',
        name: 'Double XL Tall',
        sizeGroup: 'ALPHA',
        sortOrder: 60,
        description: null,
      });
    });
  });

  it('displays empty state when /colors returns 0 rows', async () => {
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

    renderWithAdminProviders(<ColorsPage />, { user: WRITE_USER });
    expect(await screen.findByText(/no colors found/i)).toBeInTheDocument();
  });
});
