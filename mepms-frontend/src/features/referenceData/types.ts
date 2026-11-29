export interface UpdateStatusPayload {
  active: boolean;
}

export type ActiveFilterValue = 'all' | 'active' | 'inactive';

// ---------------------------------------------------------------------------
// 1. Units of Measurement
// ---------------------------------------------------------------------------
export const UOM_CATEGORIES = [
  'LENGTH',
  'WEIGHT',
  'COUNT',
  'AREA',
  'VOLUME',
  'PACK',
] as const;

export type UomCategory = (typeof UOM_CATEGORIES)[number];

export interface UnitOfMeasurementRecord {
  id: number;
  code: string;
  name: string;
  symbol: string;
  category: UomCategory;
  decimalPrecision: number;
  description: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UnitOfMeasurementListParams {
  search?: string;
  category?: UomCategory | '';
  active?: boolean | null;
  page: number;
  size: number;
  sort?: string;
}

export interface CreateUnitOfMeasurementPayload {
  code: string;
  name: string;
  symbol: string;
  category: UomCategory;
  decimalPrecision: number;
  description?: string | null;
}

export interface UpdateUnitOfMeasurementPayload {
  name: string;
  symbol: string;
  category: UomCategory;
  decimalPrecision: number;
  description?: string | null;
}

// ---------------------------------------------------------------------------
// 2. Product Categories
// ---------------------------------------------------------------------------
export interface ProductCategoryRecord {
  id: number;
  code: string;
  name: string;
  description: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductCategoryListParams {
  search?: string;
  active?: boolean | null;
  page: number;
  size: number;
  sort?: string;
}

export interface CreateProductCategoryPayload {
  code: string;
  name: string;
  description?: string | null;
}

export interface UpdateProductCategoryPayload {
  name: string;
  description?: string | null;
}

// ---------------------------------------------------------------------------
// 3. Material Categories
// ---------------------------------------------------------------------------
export const MATERIAL_TYPES = ['FABRIC', 'TRIM', 'PACKAGING', 'OTHER'] as const;

export type MaterialType = (typeof MATERIAL_TYPES)[number];

export interface MaterialCategoryRecord {
  id: number;
  code: string;
  name: string;
  materialType: MaterialType;
  description: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialCategoryListParams {
  search?: string;
  materialType?: MaterialType | '';
  active?: boolean | null;
  page: number;
  size: number;
  sort?: string;
}

export interface CreateMaterialCategoryPayload {
  code: string;
  name: string;
  materialType: MaterialType;
  description?: string | null;
}

export interface UpdateMaterialCategoryPayload {
  name: string;
  materialType: MaterialType;
  description?: string | null;
}

// ---------------------------------------------------------------------------
// 4. Colors
// ---------------------------------------------------------------------------
export interface ColorRecord {
  id: number;
  code: string;
  name: string;
  hexCode: string | null;
  pantoneCode: string | null;
  description: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ColorListParams {
  search?: string;
  active?: boolean | null;
  page: number;
  size: number;
  sort?: string;
}

export interface CreateColorPayload {
  code: string;
  name: string;
  hexCode?: string | null;
  pantoneCode?: string | null;
  description?: string | null;
}

export interface UpdateColorPayload {
  name: string;
  hexCode?: string | null;
  pantoneCode?: string | null;
  description?: string | null;
}

// ---------------------------------------------------------------------------
// 5. Sizes
// ---------------------------------------------------------------------------
export interface SizeRecord {
  id: number;
  code: string;
  name: string;
  sizeGroup: string;
  sortOrder: number;
  description: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SizeListParams {
  search?: string;
  sizeGroup?: string;
  active?: boolean | null;
  page: number;
  size: number;
  sort?: string;
}

export interface CreateSizePayload {
  code: string;
  name: string;
  sizeGroup: string;
  sortOrder: number;
  description?: string | null;
}

export interface UpdateSizePayload {
  name: string;
  sizeGroup: string;
  sortOrder: number;
  description?: string | null;
}
