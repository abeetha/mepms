-- =============================================================================
-- V002: Seed Granular RBAC Permissions & Role-Permission Matrix
-- =============================================================================

INSERT INTO permissions (code, module, description) VALUES
    -- Identity & Audit
    ('USER_READ',       'IDENTITY',  'View users'),
    ('USER_WRITE',      'IDENTITY',  'Create, update, and toggle user status'),
    ('ROLE_READ',       'IDENTITY',  'View roles and permissions'),
    ('ROLE_WRITE',      'IDENTITY',  'Create and modify roles and permission assignments'),
    ('AUDIT_READ',      'AUDIT',     'View immutable audit logs'),

    -- Master Data
    ('BUYER_READ',      'BUYER',     'View buyers'),
    ('BUYER_WRITE',     'BUYER',     'Create and update buyers'),
    ('STYLE_READ',      'STYLE',     'View garment styles and SMV'),
    ('STYLE_WRITE',     'STYLE',     'Create and update garment styles'),
    ('MATERIAL_READ',   'MATERIAL',  'View raw materials and trims'),
    ('MATERIAL_WRITE',  'MATERIAL',  'Create and update raw materials'),

    -- Commercial & Planning
    ('ORDER_READ',      'ORDER',     'View customer orders'),
    ('ORDER_WRITE',     'ORDER',     'Create and update customer orders'),
    ('ORDER_APPROVE',   'ORDER',     'Confirm or cancel customer orders'),
    ('BOM_READ',        'BOM',       'View bills of materials'),
    ('BOM_WRITE',       'BOM',       'Create and edit draft BOMs'),
    ('BOM_APPROVE',     'BOM',       'Approve and lock BOM versions'),
    ('MRP_RUN',         'BOM',       'Run material requirement planning calculations'),
    ('INVENTORY_READ',  'INVENTORY', 'View stock balances and stock ledger'),
    ('INVENTORY_WRITE', 'INVENTORY', 'Post GRN, reservations, issues, returns, and adjustments'),
    ('PLANNING_READ',   'PLANNING',  'View production lines and schedules'),
    ('PLANNING_WRITE',  'PLANNING',  'Create, update, and release production plans'),

    -- Production Floor, QC & Dispatch
    ('CUTTING_READ',    'CUTTING',   'View cutting orders and cut bundles'),
    ('CUTTING_WRITE',   'CUTTING',   'Record cutting orders, fabric usage, and cut bundles'),
    ('SEWING_READ',     'SEWING',    'View sewing outputs, WIP, and efficiency'),
    ('SEWING_WRITE',    'SEWING',    'Record daily sewing outputs'),
    ('QC_READ',         'QUALITY',   'View QC inspections and defect summaries'),
    ('QC_WRITE',        'QUALITY',   'Record inline, end-line, and final QC inspections'),
    ('FG_READ',         'FG',        'View finished goods receipts and packing cartons'),
    ('FG_WRITE',        'FG',        'Post finished goods receipts and pack cartons'),
    ('SHIPMENT_READ',   'SHIPMENT',  'View shipments and packing lists'),
    ('SHIPMENT_WRITE',  'SHIPMENT',  'Create, dispatch, and confirm delivery of shipments'),
    ('REPORT_READ',     'REPORTING', 'View ERP dashboards and analytical reports');

-- Grant ALL permissions to SUPER_ADMIN
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'SUPER_ADMIN';

-- Grant domain-specific permissions to operational roles
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'BUYER_READ', 'BUYER_WRITE', 'STYLE_READ', 'STYLE_WRITE', 'MATERIAL_READ',
    'ORDER_READ', 'ORDER_WRITE', 'ORDER_APPROVE', 'BOM_READ', 'BOM_WRITE', 'BOM_APPROVE',
    'INVENTORY_READ', 'SHIPMENT_READ', 'REPORT_READ'
) WHERE r.code = 'MERCHANDISER';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'BUYER_READ', 'STYLE_READ', 'MATERIAL_READ', 'ORDER_READ', 'BOM_READ', 'MRP_RUN',
    'INVENTORY_READ', 'PLANNING_READ', 'PLANNING_WRITE', 'CUTTING_READ', 'SEWING_READ', 'REPORT_READ'
) WHERE r.code = 'PLANNER';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'MATERIAL_READ', 'MATERIAL_WRITE', 'ORDER_READ', 'BOM_READ',
    'INVENTORY_READ', 'INVENTORY_WRITE', 'CUTTING_READ', 'REPORT_READ'
) WHERE r.code = 'STORE_KEEPER';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'STYLE_READ', 'ORDER_READ', 'PLANNING_READ', 'INVENTORY_READ',
    'CUTTING_READ', 'CUTTING_WRITE', 'REPORT_READ'
) WHERE r.code = 'CUTTING_SUPERVISOR';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'STYLE_READ', 'ORDER_READ', 'PLANNING_READ', 'CUTTING_READ',
    'SEWING_READ', 'SEWING_WRITE', 'QC_READ', 'REPORT_READ'
) WHERE r.code = 'SEWING_SUPERVISOR';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'STYLE_READ', 'ORDER_READ', 'SEWING_READ', 'QC_READ', 'QC_WRITE', 'FG_READ', 'REPORT_READ'
) WHERE r.code = 'QC_INSPECTOR';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'BUYER_READ', 'ORDER_READ', 'QC_READ', 'FG_READ', 'FG_WRITE',
    'SHIPMENT_READ', 'SHIPMENT_WRITE', 'REPORT_READ'
) WHERE r.code = 'DISPATCH_MANAGER';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'BUYER_READ', 'STYLE_READ', 'MATERIAL_READ', 'ORDER_READ', 'BOM_READ',
    'INVENTORY_READ', 'PLANNING_READ', 'CUTTING_READ', 'SEWING_READ',
    'QC_READ', 'FG_READ', 'SHIPMENT_READ', 'REPORT_READ', 'AUDIT_READ'
) WHERE r.code = 'MANAGEMENT_VIEWER';
