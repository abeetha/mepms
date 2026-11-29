# MEPMS User & Role Management REST API (v1)

Base paths:
- Users: `/api/v1/users`
- Roles: `/api/v1/roles`
- Permissions: `/api/v1/permissions`

All endpoints require Bearer JWT authentication (`Authorization: Bearer <access-token>`), enforce Spring Security method-level `@PreAuthorize` checks, return `Cache-Control: no-store`, and format errors as **RFC 7807 `ProblemDetail`** (`Content-Type: application/problem+json`). Password hashes and refresh tokens are never returned in API responses or recorded in audit snapshots.

---

## Endpoints Summary & Authorization Matrix

| Method | Path | Required Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/users` | `USER_READ` | Paginated, filterable, stably sorted list of users. |
| `GET` | `/api/v1/users/{id}` | `USER_READ` | Retrieve a user profile and assigned role codes. |
| `POST` | `/api/v1/users` | `USER_WRITE` | Create a new user with BCrypt-hashed password and assigned roles. |
| `PUT` | `/api/v1/users/{id}` | `USER_WRITE` | Update permitted user attributes, optional password, and assigned roles. |
| `PATCH` | `/api/v1/users/{id}/status` | `USER_WRITE` | Activate or deactivate a user (revokes all active refresh tokens on deactivation). |
| `GET` | `/api/v1/roles` | `ROLE_READ` | Paginated, searchable list of roles with assigned permission codes. |
| `GET` | `/api/v1/roles/{id}` | `ROLE_READ` | Retrieve a single role with its assigned permission codes. |
| `POST` | `/api/v1/roles` | `ROLE_WRITE` | Create a new role using permissions from the existing catalog. |
| `PUT` | `/api/v1/roles/{id}` | `ROLE_WRITE` | Update role metadata and assigned permissions from the existing catalog. |
| `GET` | `/api/v1/permissions` | `ROLE_READ` | Paginated, module-filterable read-only permission catalog. |

> **Read-Only Permission Catalog:** No API endpoint exists to create, modify, or delete permission codes (`POST /api/v1/permissions` returns `405 Method Not Allowed`). All permissions are managed strictly via Flyway migrations (`V002__seed_permissions_and_admin.sql`).

---

## Pagination, Filtering & Sorting Contract

All list endpoints (`GET /api/v1/users`, `GET /api/v1/roles`, `GET /api/v1/permissions`) return the standard `PageResponse<T>` envelope:

```json
{
  "content": [],
  "page": 0,
  "size": 20,
  "totalElements": 0,
  "totalPages": 0,
  "first": true,
  "last": true
}
```

### Common Query Parameters & Limits

| Parameter | Rules & Defaults |
| --- | --- |
| `page` | Zero-based page index. Default: `0`. Values `< 0` are rejected with `400 Bad Request`. |
| `size` | Page size. Default: `20` (`/users`, `/roles`), `50` (`/permissions`). Must be between `1` and `100` (`MAX_PAGE_SIZE = 100`). Values `< 1` or `> 100` are rejected with `400 Bad Request`. |
| `sort` | Comma-delimited `field,direction` (e.g., `username,asc`). Only explicitly allowlisted fields are accepted; unsupported fields (such as `passwordHash`) are rejected with `400 Bad Request`. A deterministic `id` tie-breaker is automatically appended whenever `id` is not already in the sort order. |
| `search` | Optional case-insensitive substring search (trimmed, max `150` characters). SQL `LIKE` wildcards (`%`, `_`, `!`) are escaped server-side so special characters match literally. |

### Endpoint-Specific Filters & Allowed Sort Fields

| Endpoint | Filters | Allowed `sort` Fields | Default Stable Sort |
| --- | --- | --- | --- |
| `GET /api/v1/users` | `search` (`username`, `email`, `fullName`), `active` (`true`/`false`) | `id`, `username`, `email`, `fullName`, `active`, `createdAt`, `updatedAt` | `createdAt DESC, id DESC` |
| `GET /api/v1/roles` | `search` (`code`, `name`, `description`) | `id`, `code`, `name`, `createdAt`, `updatedAt` | `code ASC, id ASC` |
| `GET /api/v1/permissions` | `module` (exact case-insensitive, max 60 chars), `search` (`code`, `module`, `description`) | `id`, `code`, `module` | `module ASC, code ASC, id ASC` |

---

## User Management Endpoints

### 1. List Users — `GET /api/v1/users`

Required permission: `USER_READ`

#### Request

```http
GET /api/v1/users?search=planner&active=true&page=0&size=20&sort=username,asc HTTP/1.1
Host: localhost:8080
Authorization: Bearer <access-token>
```

#### Response (`200 OK`)

```json
{
  "content": [
    {
      "id": 12,
      "username": "planner01",
      "email": "planner01@mepms.example",
      "fullName": "Production Planner",
      "active": true,
      "roles": ["PLANNER"],
      "createdAt": "2026-11-29T04:10:00Z",
      "updatedAt": "2026-11-29T04:10:00Z"
    }
  ],
  "page": 0,
  "size": 20,
  "totalElements": 1,
  "totalPages": 1,
  "first": true,
  "last": true
}
```

---

### 2. Get User by ID — `GET /api/v1/users/{id}`

Required permission: `USER_READ`

#### Request

```http
GET /api/v1/users/12 HTTP/1.1
Host: localhost:8080
Authorization: Bearer <access-token>
```

#### Response (`200 OK`)

```json
{
  "id": 12,
  "username": "planner01",
  "email": "planner01@mepms.example",
  "fullName": "Production Planner",
  "active": true,
  "roles": ["PLANNER"],
  "createdAt": "2026-11-29T04:10:00Z",
  "updatedAt": "2026-11-29T04:10:00Z"
}
```

---

### 3. Create User — `POST /api/v1/users`

Required permission: `USER_WRITE`

Hashes the password with the configured `BCryptPasswordEncoder` (strength 12), normalizes email to lowercase, validates role codes against existing roles, enforces privilege-escalation boundaries, and writes an `IDENTITY / User / CREATE` audit record (never storing passwords or hashes).

#### Request

```http
POST /api/v1/users HTTP/1.1
Host: localhost:8080
Authorization: Bearer <access-token>
Content-Type: application/json

{
  "username": "planner02",
  "email": "planner02@mepms.example",
  "password": "StrongPassword#2026",
  "fullName": "Senior Production Planner",
  "roleCodes": ["PLANNER", "MERCHANDISER"]
}
```

Validation rules:
- `username`: required, 3–60 chars, pattern `^[A-Za-z0-9._-]+$`, unique (case-insensitive).
- `email`: required, valid email format, max 150 chars, unique (case-insensitive).
- `password`: required, 8–100 chars.
- `fullName`: required, max 150 chars.
- `roleCodes`: non-empty set of non-blank existing role codes.

#### Response (`201 Created`)

```http
HTTP/1.1 201 Created
Location: http://localhost:8080/api/v1/users/13
Cache-Control: no-store
Content-Type: application/json

{
  "id": 13,
  "username": "planner02",
  "email": "planner02@mepms.example",
  "fullName": "Senior Production Planner",
  "active": true,
  "roles": ["MERCHANDISER", "PLANNER"],
  "createdAt": "2026-11-29T04:15:00Z",
  "updatedAt": "2026-11-29T04:15:00Z"
}
```

---

### 4. Update User — `PUT /api/v1/users/{id}`

Required permission: `USER_WRITE`

Updates permitted attributes (`email`, `fullName`, `roleCodes`, and optional `newPassword`). Usernames are immutable after creation. If `newPassword` is supplied, it is re-hashed with BCrypt and all active refresh tokens for the user are revoked. Records an `IDENTITY / User / UPDATE` audit entry with before/after states.

#### Request

```http
PUT /api/v1/users/13 HTTP/1.1
Host: localhost:8080
Authorization: Bearer <access-token>
Content-Type: application/json

{
  "email": "planner02.updated@mepms.example",
  "fullName": "Lead Production Planner",
  "roleCodes": ["PLANNER", "QC_INSPECTOR"]
}
```

#### Response (`200 OK`)

Returns the updated `UserResponse` JSON object (without `passwordHash`).

---

### 5. Activate / Deactivate User — `PATCH /api/v1/users/{id}/status`

Required permission: `USER_WRITE`

Activates or deactivates a user account. When `active` is `false`, all active refresh tokens for the user are revoked in PostgreSQL, preventing session refresh and new logins. Records an `IDENTITY / User / STATUS_CHANGE` audit entry (including `revokedRefreshTokens` count on deactivation).

#### Request

```http
PATCH /api/v1/users/13/status HTTP/1.1
Host: localhost:8080
Authorization: Bearer <access-token>
Content-Type: application/json

{
  "active": false
}
```

> `active` is required (`@NotNull`); an empty `{}` or `{"active": null}` body is rejected with `400 Bad Request` so accounts can never be accidentally deactivated.

#### Response (`200 OK`)

```json
{
  "id": 13,
  "username": "planner02",
  "email": "planner02.updated@mepms.example",
  "fullName": "Lead Production Planner",
  "active": false,
  "roles": ["PLANNER", "QC_INSPECTOR"],
  "createdAt": "2026-11-29T04:15:00Z",
  "updatedAt": "2026-11-29T04:20:00Z"
}
```

---

## Role & Permission Management Endpoints

### 6. List Roles — `GET /api/v1/roles`

Required permission: `ROLE_READ`

#### Request

```http
GET /api/v1/roles?page=0&size=20&sort=code,asc HTTP/1.1
Host: localhost:8080
Authorization: Bearer <access-token>
```

#### Response (`200 OK`)

```json
{
  "content": [
    {
      "id": 2,
      "code": "MERCHANDISER",
      "name": "Merchandiser",
      "description": "Manages buyers, styles, customer orders, and BOMs",
      "permissions": [
        "BOM_APPROVE",
        "BOM_READ",
        "BOM_WRITE",
        "BUYER_READ",
        "BUYER_WRITE",
        "INVENTORY_READ",
        "MATERIAL_READ",
        "ORDER_APPROVE",
        "ORDER_READ",
        "ORDER_WRITE",
        "REPORT_READ",
        "SHIPMENT_READ",
        "STYLE_READ",
        "STYLE_WRITE"
      ]
    }
  ],
  "page": 0,
  "size": 20,
  "totalElements": 9,
  "totalPages": 1,
  "first": true,
  "last": true
}
```

---

### 7. Get Role by ID — `GET /api/v1/roles/{id}`

Required permission: `ROLE_READ`

Returns a single `RoleResponse` with deterministically sorted permission codes (`404 Not Found` if missing).

---

### 8. Create Role — `POST /api/v1/roles`

Required permission: `ROLE_WRITE`

Normalizes `code` to uppercase, enforces case-insensitive uniqueness, validates all `permissionCodes` against the seeded permission catalog, enforces elevated-permission boundaries, and records an `IDENTITY / Role / CREATE` audit entry.

#### Request

```http
POST /api/v1/roles HTTP/1.1
Host: localhost:8080
Authorization: Bearer <access-token>
Content-Type: application/json

{
  "code": "FLOOR_AUDITOR",
  "name": "Floor Auditor",
  "description": "Read-only floor operations auditor",
  "permissionCodes": ["CUTTING_READ", "SEWING_READ", "QC_READ"]
}
```

Validation rules:
- `code`: required, 2–60 chars, pattern `^[A-Za-z][A-Za-z0-9_]*$`, unique (case-insensitive).
- `name`: required, max 100 chars.
- `description`: optional, max 255 chars.
- `permissionCodes`: optional set of non-blank existing permission codes.

#### Response (`201 Created`)

```http
HTTP/1.1 201 Created
Location: http://localhost:8080/api/v1/roles/10
Cache-Control: no-store
Content-Type: application/json

{
  "id": 10,
  "code": "FLOOR_AUDITOR",
  "name": "Floor Auditor",
  "description": "Read-only floor operations auditor",
  "permissions": ["CUTTING_READ", "QC_READ", "SEWING_READ"]
}
```

---

### 9. Update Role — `PUT /api/v1/roles/{id}`

Required permission: `ROLE_WRITE`

Updates role `name`, `description`, and full `permissionCodes` set (`code` is immutable). Records an `IDENTITY / Role / UPDATE` audit entry with exact before/after permission sets.

#### Request

```http
PUT /api/v1/roles/10 HTTP/1.1
Host: localhost:8080
Authorization: Bearer <access-token>
Content-Type: application/json

{
  "name": "Senior Floor Auditor",
  "description": "Audits floor operations and reports",
  "permissionCodes": ["CUTTING_READ", "QC_READ", "REPORT_READ", "SEWING_READ"]
}
```

Validation rules:
- `name`: required, max 100 chars.
- `description`: optional, max 255 chars.
- `permissionCodes`: required (`@NotNull`), set of non-blank existing permission codes.

#### Response (`200 OK`)

Returns the updated `RoleResponse` JSON object.

---

### 10. List Permissions — `GET /api/v1/permissions`

Required permission: `ROLE_READ`

Returns permissions from the Flyway-seeded catalog, sorted by `module ASC, code ASC, id ASC` by default (naturally grouped by module) and optionally filtered by `module` and/or `search`.

#### Request

```http
GET /api/v1/permissions?module=IDENTITY&page=0&size=50 HTTP/1.1
Host: localhost:8080
Authorization: Bearer <access-token>
```

#### Response (`200 OK`)

```json
{
  "content": [
    {
      "id": 3,
      "code": "ROLE_READ",
      "module": "IDENTITY",
      "description": "View roles and permissions"
    },
    {
      "id": 4,
      "code": "ROLE_WRITE",
      "module": "IDENTITY",
      "description": "Create and modify roles and permission assignments"
    },
    {
      "id": 1,
      "code": "USER_READ",
      "module": "IDENTITY",
      "description": "View users"
    },
    {
      "id": 2,
      "code": "USER_WRITE",
      "module": "IDENTITY",
      "description": "Create, update, and toggle user status"
    }
  ],
  "page": 0,
  "size": 50,
  "totalElements": 4,
  "totalPages": 1,
  "first": true,
  "last": true
}
```

---

## Administrative Security Requirements & Guardrails

1. **Self-Deactivation Prevention:** An authenticated administrator cannot deactivate their own account via `PATCH /api/v1/users/{id}/status` (`422 Unprocessable Entity`).
2. **Last Active `SUPER_ADMIN` Protection:** The system prevents both deactivating the last active `SUPER_ADMIN` account and removing the `SUPER_ADMIN` role from the last active `SUPER_ADMIN` account (`422`). Concurrency safety is enforced in PostgreSQL via a `PESSIMISTIC_WRITE` row lock on the `SUPER_ADMIN` role row before checking active `SUPER_ADMIN` count.
3. **Critical `SUPER_ADMIN` Permission Protection:** Updating the `SUPER_ADMIN` role rejects any request that would remove any critical administrative permission (`USER_READ`, `USER_WRITE`, `ROLE_READ`, `ROLE_WRITE`, `AUDIT_READ`) (`422`).
4. **Privilege Escalation Boundaries:**
   - Elevated roles are `SUPER_ADMIN` and any role granting `USER_WRITE` or `ROLE_WRITE`.
   - Non-`SUPER_ADMIN` callers with `USER_WRITE` may manage ordinary operational users, but receive `403 Forbidden` if they attempt to assign elevated roles or modify/reset/deactivate any user holding an elevated role.
   - Non-`SUPER_ADMIN` callers with `ROLE_WRITE` may create or update ordinary operational roles, but receive `403 Forbidden` if they attempt to modify `SUPER_ADMIN`, modify any elevated role, or grant `USER_WRITE`/`ROLE_WRITE`.
5. **Session Revocation on Deactivation & Password Change:**
   - Deactivating a user revokes all active `refresh_tokens` for that user in PostgreSQL. Subsequent `/api/v1/auth/refresh` and `/api/v1/auth/login` calls fail with `401 Unauthorized`.
   - Changing a user's password via `PUT /api/v1/users/{id}` also revokes all active refresh tokens for that user.
6. **Stateless Access-Token Lifetime Caveat:**
   - Access tokens are stateless HS256 JWTs validated without per-request database lookups (`app.jwt.access-token-ttl-seconds`, default `900` seconds / 15 minutes).
   - **Immediate access-token invalidation is NOT implemented.** Already-issued access tokens remain valid until their short TTL expires. Deactivation immediately blocks login and refresh; updated roles and permissions take effect upon the next `/api/v1/auth/refresh` or `/api/v1/auth/login`.
7. **Audit Trail:** All user creations (`CREATE`), user updates (`UPDATE`), status changes (`STATUS_CHANGE`), role creations (`CREATE`), and role updates (`UPDATE`) are persisted in `audit_logs` with `actor_id`, `actor_username`, `module = "IDENTITY"`, `entity_type`, `entity_id`, and JSON `before_state`/`after_state` snapshots.

---

## Error Scenarios (RFC 7807 `ProblemDetail`)

| HTTP Status | `type` URI | Common Causes |
| --- | --- | --- |
| `400 Bad Request` | `https://mepms.local/errors/validation-error` | DTO field validation failure (includes `errors` map). |
| `400 Bad Request` | `https://mepms.local/errors/invalid-request` | Negative `page`, `size < 1` or `size > 100`, disallowed `sort` field, search > 150 chars, invalid parameter type. |
| `400 Bad Request` | `https://mepms.local/errors/malformed-request` | Missing or malformed JSON request body. |
| `401 Unauthorized` | `https://mepms.local/errors/unauthorized` | Missing, expired, or invalid Bearer access token. |
| `403 Forbidden` | `https://mepms.local/errors/access-denied` | Missing endpoint permission (`USER_READ`, `USER_WRITE`, `ROLE_READ`, `ROLE_WRITE`) or unauthorized privilege escalation / elevated-resource tampering. |
| `404 Not Found` | `https://mepms.local/errors/not-found` | Requested user ID or role ID does not exist. |
| `405 Method Not Allowed` | `https://mepms.local/errors/method-not-allowed` | Unsupported HTTP method (e.g., `POST /api/v1/permissions`). |
| `409 Conflict` | `https://mepms.local/errors/conflict` | Duplicate username, duplicate email, or duplicate role code. |
| `422 Unprocessable Entity` | `https://mepms.local/errors/business-rule` | Nonexistent role/permission code, self-deactivation, last active `SUPER_ADMIN` protection, or removing critical `SUPER_ADMIN` permissions. |

### Example `409 Conflict`

```json
{
  "type": "https://mepms.local/errors/conflict",
  "title": "Conflict",
  "status": 409,
  "detail": "Username already exists: planner01",
  "instance": "/api/v1/users",
  "timestamp": "2026-11-29T04:22:00Z"
}
```

### Example `422 Unprocessable Entity`

```json
{
  "type": "https://mepms.local/errors/business-rule",
  "title": "Business Rule Violation",
  "status": 422,
  "detail": "Cannot remove critical administrative permissions from SUPER_ADMIN: ROLE_WRITE",
  "instance": "/api/v1/roles/1",
  "timestamp": "2026-11-29T04:23:00Z"
}
```
