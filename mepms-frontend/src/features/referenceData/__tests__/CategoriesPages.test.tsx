import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { httpClient, resetHttpClientAuthState } from '../../../shared/api/httpClient';
import { makeMockError, makeMockResponse, renderWithAdminProviders } from '../../../test/testUtils';
import type { UserProfile } from '../../auth/types';
import { MaterialCategoriesPage } from '../pages/MaterialCategoriesPage';
import { ProductCategoriesPage } from '../pages/ProductCategoriesPage';
import type { MaterialCategoryRecord, ProductCategoryRecord } from '../types';

const WRITE_USER: UserProfile = {
  id: 101,
  username: 'ref_steward',
  email: 'ref_steward@mepms.test',
  fullName: 'Reference Data Steward',
  roles: ['MASTER_DATA_STEWARD'],
  permissions: ['MASTER_DATA_READ', 'MASTER_DATA_WRITE'],
};

const SAMPLE_PRODUCT_CATEGORIES: ProductCategoryRecord[] = [
  {
    id: 1,
    code: 'TSHIRT',
    name: 'T-Shirt',
    description: 'Knitted crew and v-neck tees',
    active: true,
    createdAt: '2026-11-29T06:00:00Z',
    updatedAt: '2026-11-29T06:00:00Z',
  },
];

const SAMPLE_MATERIAL_CATEGORIES: MaterialCategoryRecord[] = [
  {
    id: 10,
    code: 'KNIT_FAB',
    name: 'Knitted Fabric',
    materialType: 'FABRIC',
    description: 'Jersey, pique, fleece',
    active: true,
    createdAt: '2026-11-29T06:00:00Z',
    updatedAt: '2026-11-29T06:00:00Z',
  },
  {
    id: 11,
    code: 'ZIPPERS',
    name: 'Zippers',
    materialType: 'TRIM',
    description: 'Nylon and metal zippers',
    active: true,
    createdAt: '2026-11-29T06:05:00Z',
    updatedAt: '2026-11-29T06:05:00Z',
  },
];

describe('ProductCategoriesPage & MaterialCategoriesPage (M2.3)', () => {
  const originalAdapter = httpClient.defaults.adapter;

  beforeEach(() => {
    resetHttpClientAuthState();
  });

  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter;
    resetHttpClientAuthState();
  });

  it('supports full Product Category CRUD UI flow with 409 conflict and 400 field error handling', async () => {
    const user = userEvent.setup();
    let categories = [...SAMPLE_PRODUCT_CATEGORIES];
    let createdPayload: unknown = null;
    let updatedPayload: unknown = null;
    let statusPayload: unknown = null;

    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/product-categories' && config.method === 'get') {
        return makeMockResponse(config, 200, {
          content: categories,
          page: 0,
          size: 20,
          totalElements: categories.length,
          totalPages: 1,
          first: true,
          last: true,
        });
      }
      if (config.url === '/product-categories' && config.method === 'post') {
        const parsed = JSON.parse(String(config.data)) as {
          code: string;
          name: string;
          description: string | null;
        };
        if (parsed.code === 'TSHIRT') {
          throw makeMockError(config, 409, {
            type: 'https://mepms.local/errors/conflict',
            title: 'Conflict',
            status: 409,
            detail: 'Product category code already exists: TSHIRT',
          });
        }
        if (parsed.code === 'BAD_SERVER') {
          throw makeMockError(config, 400, {
            type: 'https://mepms.local/errors/validation-error',
            title: 'Validation Failed',
            status: 400,
            detail: 'One or more request fields failed validation.',
            errors: { name: 'Category name contains invalid characters' },
          });
        }
        createdPayload = parsed;
        const created: ProductCategoryRecord = {
          id: 2,
          ...parsed,
          active: true,
          createdAt: '2026-11-29T07:00:00Z',
          updatedAt: '2026-11-29T07:00:00Z',
        };
        categories = [...categories, created];
        return makeMockResponse(config, 201, created);
      }
      if (config.url === '/product-categories/1' && config.method === 'put') {
        updatedPayload = JSON.parse(String(config.data));
        const updated: ProductCategoryRecord = {
          ...SAMPLE_PRODUCT_CATEGORIES[0],
          name: 'Crew Neck T-Shirt',
        };
        categories = categories.map((c) => (c.id === 1 ? updated : c));
        return makeMockResponse(config, 200, updated);
      }
      if (config.url === '/product-categories/1/status' && config.method === 'patch') {
        statusPayload = JSON.parse(String(config.data));
        const updated: ProductCategoryRecord = { ...SAMPLE_PRODUCT_CATEGORIES[0], active: false };
        categories = categories.map((c) => (c.id === 1 ? updated : c));
        return makeMockResponse(config, 200, updated);
      }
      return makeMockResponse(config, 200, {});
    };

    renderWithAdminProviders(<ProductCategoriesPage />, { user: WRITE_USER });
    expect(await screen.findByText('T-Shirt')).toBeInTheDocument();

    // Create -> 409 duplicate code -> 400 server field error -> success
    await user.click(screen.getByRole('button', { name: /create category/i }));
    const dialog = await screen.findByRole('dialog', { name: /create product category/i });

    await user.type(within(dialog).getByLabelText(/category code/i), 'tshirt');
    await user.type(within(dialog).getByLabelText(/category name/i), 'Duplicate Tee');
    await user.click(within(dialog).getByRole('button', { name: /create category/i }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /product category code already exists: tshirt/i,
    );

    const codeField = within(dialog).getByLabelText(/category code/i);
    await user.clear(codeField);
    await user.type(codeField, 'BAD_SERVER');
    await user.click(within(dialog).getByRole('button', { name: /create category/i }));
    expect(
      await within(dialog).findByText(/category name contains invalid characters/i),
    ).toBeInTheDocument();

    await user.clear(codeField);
    await user.type(codeField, 'POLO');
    const nameField = within(dialog).getByLabelText(/category name/i);
    await user.clear(nameField);
    await user.type(nameField, 'Polo Shirt');
    await user.click(within(dialog).getByRole('button', { name: /create category/i }));

    await waitFor(() => {
      expect(createdPayload).toEqual({
        code: 'POLO',
        name: 'Polo Shirt',
        description: null,
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Edit category
    await user.click(screen.getByRole('button', { name: /edit tshirt/i }));
    const editDialog = await screen.findByRole('dialog', {
      name: /edit product category — tshirt/i,
    });
    expect(within(editDialog).getByLabelText(/category code/i)).toBeDisabled();
    const editName = within(editDialog).getByLabelText(/category name/i);
    await user.clear(editName);
    await user.type(editName, 'Crew Neck T-Shirt');
    await user.click(within(editDialog).getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(updatedPayload).toEqual({
        name: 'Crew Neck T-Shirt',
        description: 'Knitted crew and v-neck tees',
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Deactivate category
    await user.click(screen.getByRole('button', { name: /deactivate tshirt/i }));
    const confirmDialog = await screen.findByRole('dialog', {
      name: /deactivate product category "tshirt"/i,
    });
    await user.click(within(confirmDialog).getByRole('button', { name: /deactivate category/i }));
    await waitFor(() => {
      expect(statusPayload).toEqual({ active: false });
    });
  });

  it('supports Material Category filtering by materialType, CRUD, and 422 business-rule error display', async () => {
    const user = userEvent.setup();
    const seenParams: Record<string, unknown>[] = [];
    let categories = [...SAMPLE_MATERIAL_CATEGORIES];
    let createdPayload: unknown = null;
    let updatedPayload: unknown = null;
    let statusPayload: unknown = null;

    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/material-categories' && config.method === 'get') {
        const params = (config.params ?? {}) as Record<string, unknown>;
        seenParams.push(params);
        const type = typeof params.materialType === 'string' ? params.materialType : '';
        const filtered = type
          ? categories.filter((c) => c.materialType === type)
          : categories;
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
      if (config.url === '/material-categories' && config.method === 'post') {
        const parsed = JSON.parse(String(config.data)) as {
          code: string;
          name: string;
          materialType: MaterialCategoryRecord['materialType'];
          description: string | null;
        };
        if (parsed.code === 'RULE_ERR') {
          throw makeMockError(config, 422, {
            type: 'https://mepms.local/errors/business-rule',
            title: 'Business Rule Violation',
            status: 422,
            detail: 'Material category violates business policy.',
          });
        }
        createdPayload = parsed;
        const created: MaterialCategoryRecord = {
          id: 12,
          ...parsed,
          active: true,
          createdAt: '2026-11-29T07:00:00Z',
          updatedAt: '2026-11-29T07:00:00Z',
        };
        categories = [...categories, created];
        return makeMockResponse(config, 201, created);
      }
      if (config.url === '/material-categories/10' && config.method === 'put') {
        updatedPayload = JSON.parse(String(config.data));
        const updated: MaterialCategoryRecord = {
          ...SAMPLE_MATERIAL_CATEGORIES[0],
          name: 'Single Jersey Fabric',
        };
        categories = categories.map((c) => (c.id === 10 ? updated : c));
        return makeMockResponse(config, 200, updated);
      }
      if (config.url === '/material-categories/10/status' && config.method === 'patch') {
        statusPayload = JSON.parse(String(config.data));
        const updated: MaterialCategoryRecord = { ...SAMPLE_MATERIAL_CATEGORIES[0], active: false };
        categories = categories.map((c) => (c.id === 10 ? updated : c));
        return makeMockResponse(config, 200, updated);
      }
      return makeMockResponse(config, 200, {});
    };

    renderWithAdminProviders(<MaterialCategoriesPage />, { user: WRITE_USER });
    expect(await screen.findByText('Knitted Fabric')).toBeInTheDocument();
    expect(screen.getByText('Zippers')).toBeInTheDocument();

    // Filter by Material Type = TRIM
    await user.click(screen.getByLabelText(/^material type$/i));
    await user.click(await screen.findByRole('option', { name: 'TRIM' }));
    await waitFor(() => {
      expect(seenParams.some((p) => p.materialType === 'TRIM')).toBe(true);
    });
    expect(screen.queryByText('Knitted Fabric')).not.toBeInTheDocument();
    expect(screen.getByText('Zippers')).toBeInTheDocument();

    // Reset filter
    await user.click(screen.getByRole('button', { name: /^reset$/i }));
    expect(await screen.findByText('Knitted Fabric')).toBeInTheDocument();

    // Create with 422 handling, then succeed
    await user.click(screen.getByRole('button', { name: /create category/i }));
    const dialog = await screen.findByRole('dialog', { name: /create material category/i });
    await user.type(within(dialog).getByLabelText(/category code/i), 'RULE_ERR');
    await user.type(within(dialog).getByLabelText(/category name/i), 'Blocked Cat');
    await user.click(within(dialog).getByRole('button', { name: /create category/i }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /material category violates business policy/i,
    );

    const codeInput = within(dialog).getByLabelText(/category code/i);
    await user.clear(codeInput);
    await user.type(codeInput, 'CARTONS');
    const nameInput = within(dialog).getByLabelText(/category name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Export Cartons');
    await user.click(within(dialog).getByLabelText(/material type/i));
    await user.click(await screen.findByRole('option', { name: 'PACKAGING' }));
    await user.click(within(dialog).getByRole('button', { name: /create category/i }));

    await waitFor(() => {
      expect(createdPayload).toEqual({
        code: 'CARTONS',
        name: 'Export Cartons',
        materialType: 'PACKAGING',
        description: null,
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Edit & status toggle
    await user.click(screen.getByRole('button', { name: /edit knit_fab/i }));
    const editDialog = await screen.findByRole('dialog', {
      name: /edit material category — knit_fab/i,
    });
    const editName = within(editDialog).getByLabelText(/category name/i);
    await user.clear(editName);
    await user.type(editName, 'Single Jersey Fabric');
    await user.click(within(editDialog).getByRole('button', { name: /save changes/i }));
    await waitFor(() => {
      expect(updatedPayload).toEqual({
        name: 'Single Jersey Fabric',
        materialType: 'FABRIC',
        description: 'Jersey, pique, fleece',
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /deactivate knit_fab/i }));
    const confirm = await screen.findByRole('dialog', {
      name: /deactivate material category "knit_fab"/i,
    });
    await user.click(within(confirm).getByRole('button', { name: /deactivate category/i }));
    await waitFor(() => {
      expect(statusPayload).toEqual({ active: false });
    });
  });
});
