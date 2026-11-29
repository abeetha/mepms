-- =============================================================================
-- V001: Identity (Users, Roles, Permissions, Refresh Tokens) & Audit Logs
-- =============================================================================

CREATE TABLE users (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username        VARCHAR(60)  NOT NULL UNIQUE,
    email           VARCHAR(150) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    full_name       VARCHAR(150) NOT NULL,
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_by      VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_by      VARCHAR(100) NOT NULL DEFAULT 'system',
    version         INT          NOT NULL DEFAULT 0
);

CREATE TABLE roles (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code            VARCHAR(60)  NOT NULL UNIQUE,
    name            VARCHAR(100) NOT NULL,
    description     VARCHAR(255),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_by      VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_by      VARCHAR(100) NOT NULL DEFAULT 'system',
    version         INT          NOT NULL DEFAULT 0
);

CREATE TABLE permissions (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code            VARCHAR(80)  NOT NULL UNIQUE,
    module          VARCHAR(60)  NOT NULL,
    description     VARCHAR(255)
);

CREATE TABLE user_roles (
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id         BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE role_permissions (
    role_id         BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id   BIGINT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE refresh_tokens (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id         BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash      VARCHAR(128) NOT NULL UNIQUE,
    expires_at      TIMESTAMPTZ  NOT NULL,
    revoked_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens(user_id);

CREATE TABLE audit_logs (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id        BIGINT       REFERENCES users(id),
    actor_username  VARCHAR(100) NOT NULL,
    module          VARCHAR(60)  NOT NULL,
    entity_type     VARCHAR(80)  NOT NULL,
    entity_id       VARCHAR(80)  NOT NULL,
    action          VARCHAR(40)  NOT NULL,
    before_state    JSONB,
    after_state     JSONB,
    correlation_id  VARCHAR(64),
    ip_address      VARCHAR(64),
    occurred_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_occurred_at ON audit_logs(occurred_at DESC);

-- Seed core garment ERP roles
INSERT INTO roles (code, name, description) VALUES
    ('SUPER_ADMIN',        'Super Administrator', 'Full system administration access'),
    ('MERCHANDISER',       'Merchandiser',        'Manages buyers, styles, customer orders, and BOMs'),
    ('PLANNER',            'Production Planner',  'Manages MRP and production line scheduling'),
    ('STORE_KEEPER',       'Store Keeper',        'Manages raw material GRN, reservations, and issues'),
    ('CUTTING_SUPERVISOR', 'Cutting Supervisor',  'Manages cutting orders and cut bundles'),
    ('SEWING_SUPERVISOR',  'Sewing Supervisor',   'Records daily sewing outputs and line WIP'),
    ('QC_INSPECTOR',       'QC Inspector',        'Records inline, end-line, and final AQL inspections'),
    ('DISPATCH_MANAGER',   'Dispatch Manager',    'Manages finished goods packing and shipments'),
    ('MANAGEMENT_VIEWER',  'Management Viewer',   'Read-only access to dashboards and ERP reports');
