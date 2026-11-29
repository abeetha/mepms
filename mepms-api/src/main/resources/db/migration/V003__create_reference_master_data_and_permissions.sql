-- =============================================================================
-- V003: Manufacturing Reference Master Data Tables & M2 RBAC Permissions
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Units of Measurement
-- -----------------------------------------------------------------------------
CREATE TABLE units_of_measurement (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code              VARCHAR(20)  NOT NULL,
    name              VARCHAR(100) NOT NULL,
    symbol            VARCHAR(15)  NOT NULL,
    category          VARCHAR(30)  NOT NULL,
    decimal_precision SMALLINT     NOT NULL DEFAULT 2,
    description       VARCHAR(255),
    is_active         BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_by        VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_by        VARCHAR(100) NOT NULL DEFAULT 'system',
    version           INT          NOT NULL DEFAULT 0,
    CONSTRAINT uq_uom_code UNIQUE (code),
    CONSTRAINT chk_uom_code_format CHECK (code = UPPER(BTRIM(code)) AND code ~ '^[A-Z0-9_-]{1,20}$'),
    CONSTRAINT chk_uom_name_nonblank CHECK (LENGTH(BTRIM(name)) > 0),
    CONSTRAINT chk_uom_symbol_nonblank CHECK (LENGTH(BTRIM(symbol)) > 0),
    CONSTRAINT chk_uom_category CHECK (category IN ('LENGTH', 'WEIGHT', 'COUNT', 'AREA', 'VOLUME', 'PACK')),
    CONSTRAINT chk_uom_decimal_precision CHECK (decimal_precision BETWEEN 0 AND 4)
);

CREATE UNIQUE INDEX uq_uom_name_lower ON units_of_measurement (LOWER(name));
CREATE INDEX idx_uom_active_category ON units_of_measurement (is_active, category);

-- -----------------------------------------------------------------------------
-- 2. Product Categories (Garment Categories)
-- -----------------------------------------------------------------------------
CREATE TABLE product_categories (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        VARCHAR(40)  NOT NULL,
    name        VARCHAR(100) NOT NULL,
    description VARCHAR(255),
    is_active   BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_by  VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_by  VARCHAR(100) NOT NULL DEFAULT 'system',
    version     INT          NOT NULL DEFAULT 0,
    CONSTRAINT uq_product_categories_code UNIQUE (code),
    CONSTRAINT chk_product_categories_code_format CHECK (code = UPPER(BTRIM(code)) AND code ~ '^[A-Z0-9_-]{2,40}$'),
    CONSTRAINT chk_product_categories_name_nonblank CHECK (LENGTH(BTRIM(name)) > 0)
);

CREATE UNIQUE INDEX uq_product_categories_name_lower ON product_categories (LOWER(name));
CREATE INDEX idx_product_categories_active ON product_categories (is_active);

-- -----------------------------------------------------------------------------
-- 3. Material Categories (Fabric, Trim, Packaging, Other)
-- -----------------------------------------------------------------------------
CREATE TABLE material_categories (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code          VARCHAR(40)  NOT NULL,
    name          VARCHAR(100) NOT NULL,
    material_type VARCHAR(20)  NOT NULL,
    description   VARCHAR(255),
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_by    VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_by    VARCHAR(100) NOT NULL DEFAULT 'system',
    version       INT          NOT NULL DEFAULT 0,
    CONSTRAINT uq_material_categories_code UNIQUE (code),
    CONSTRAINT chk_material_categories_code_format CHECK (code = UPPER(BTRIM(code)) AND code ~ '^[A-Z0-9_-]{2,40}$'),
    CONSTRAINT chk_material_categories_name_nonblank CHECK (LENGTH(BTRIM(name)) > 0),
    CONSTRAINT chk_material_categories_type CHECK (material_type IN ('FABRIC', 'TRIM', 'PACKAGING', 'OTHER'))
);

CREATE UNIQUE INDEX uq_material_categories_name_lower ON material_categories (LOWER(name));
CREATE INDEX idx_material_categories_type_active ON material_categories (material_type, is_active);

-- -----------------------------------------------------------------------------
-- 4. Colors
-- -----------------------------------------------------------------------------
CREATE TABLE colors (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code         VARCHAR(30)  NOT NULL,
    name         VARCHAR(100) NOT NULL,
    hex_code     VARCHAR(7),
    pantone_code VARCHAR(40),
    description  VARCHAR(255),
    is_active    BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_by   VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_by   VARCHAR(100) NOT NULL DEFAULT 'system',
    version      INT          NOT NULL DEFAULT 0,
    CONSTRAINT uq_colors_code UNIQUE (code),
    CONSTRAINT chk_colors_code_format CHECK (code = UPPER(BTRIM(code)) AND code ~ '^[A-Z0-9_-]{1,30}$'),
    CONSTRAINT chk_colors_name_nonblank CHECK (LENGTH(BTRIM(name)) > 0),
    CONSTRAINT chk_colors_hex_format CHECK (hex_code IS NULL OR hex_code ~ '^#[0-9A-F]{6}$')
);

CREATE UNIQUE INDEX uq_colors_name_lower ON colors (LOWER(name));
CREATE INDEX idx_colors_active ON colors (is_active);

-- -----------------------------------------------------------------------------
-- 5. Sizes
-- -----------------------------------------------------------------------------
CREATE TABLE sizes (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        VARCHAR(20)  NOT NULL,
    name        VARCHAR(60)  NOT NULL,
    size_group  VARCHAR(30)  NOT NULL DEFAULT 'STANDARD',
    sort_order  INT          NOT NULL DEFAULT 0,
    description VARCHAR(255),
    is_active   BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_by  VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_by  VARCHAR(100) NOT NULL DEFAULT 'system',
    version     INT          NOT NULL DEFAULT 0,
    CONSTRAINT uq_sizes_code UNIQUE (code),
    CONSTRAINT chk_sizes_code_format CHECK (code = UPPER(BTRIM(code)) AND code ~ '^[A-Z0-9._/-]{1,20}$'),
    CONSTRAINT chk_sizes_name_nonblank CHECK (LENGTH(BTRIM(name)) > 0),
    CONSTRAINT chk_sizes_group_format CHECK (size_group = UPPER(BTRIM(size_group)) AND size_group ~ '^[A-Z0-9_-]{2,30}$'),
    CONSTRAINT chk_sizes_sort_order CHECK (sort_order >= 0)
);

CREATE INDEX idx_sizes_group_sort ON sizes (size_group, sort_order, id);
CREATE INDEX idx_sizes_active ON sizes (is_active);

-- -----------------------------------------------------------------------------
-- 6. Seed M2 RBAC Permissions & Role Grants (Idempotent)
-- -----------------------------------------------------------------------------
INSERT INTO permissions (code, module, description) VALUES
    ('SUPPLIER_READ',     'SUPPLIER',    'View raw material, trim, and packaging suppliers'),
    ('SUPPLIER_WRITE',    'SUPPLIER',    'Create, update, and toggle supplier status'),
    ('MASTER_DATA_READ',  'MASTER_DATA', 'View shared manufacturing reference catalogs (UoM, categories, colors, sizes)'),
    ('MASTER_DATA_WRITE', 'MASTER_DATA', 'Create, update, and toggle shared manufacturing reference catalogs')
ON CONFLICT (code) DO NOTHING;

-- Grant all new permissions to SUPER_ADMIN
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'SUPER_ADMIN'
  AND p.code IN ('SUPPLIER_READ', 'SUPPLIER_WRITE', 'MASTER_DATA_READ', 'MASTER_DATA_WRITE')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Grant shared reference read access to all operational roles
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'MASTER_DATA_READ'
WHERE r.code IN (
    'MERCHANDISER',
    'PLANNER',
    'STORE_KEEPER',
    'CUTTING_SUPERVISOR',
    'SEWING_SUPERVISOR',
    'QC_INSPECTOR',
    'DISPATCH_MANAGER',
    'MANAGEMENT_VIEWER'
)
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Grant supplier read access to commercial, planning, stores, and management roles
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'SUPPLIER_READ'
WHERE r.code IN ('MERCHANDISER', 'PLANNER', 'STORE_KEEPER', 'MANAGEMENT_VIEWER')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Grant supplier write access to STORE_KEEPER
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'SUPPLIER_WRITE'
WHERE r.code = 'STORE_KEEPER'
ON CONFLICT (role_id, permission_id) DO NOTHING;
