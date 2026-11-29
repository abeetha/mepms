# MEPMS Authentication REST API (v1)

Base path: `/api/v1/auth`

All responses from `/api/v1/auth/**` include `Cache-Control: no-store`. Error responses follow **RFC 7807 `ProblemDetail`** (`Content-Type: application/problem+json`). Raw refresh tokens are never returned in JSON bodies, application logs, or audit records.

---

## Endpoints Summary

| Method | Path | Access Policy | Cookie / CSRF Requirements | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/api/v1/auth/login` | Public (`application/json`) | Issues HttpOnly refresh cookie | Authenticates credentials, issues HS256 access token & refresh cookie. |
| `POST` | `/api/v1/auth/refresh` | Public (refresh cookie) | **Requires CSRF + Origin checks** | Validates and rotates refresh cookie; returns new access token. |
| `POST` | `/api/v1/auth/logout` | Public (idempotent) | **Requires CSRF + Origin checks** | Revokes refresh token (if active) and clears refresh cookie. |
| `GET` | `/api/v1/auth/me` | Authenticated (`Bearer` JWT) | None (Bearer header only) | Returns the authenticated principal's profile. |

---

## 1. Login — `POST /api/v1/auth/login`

Authenticates an active user via username and password, records a `LOGIN` audit event, issues a short-lived HS256 JWT access token in the JSON body, and sets an opaque refresh token in an `HttpOnly` cookie.

### Request

```http
POST /api/v1/auth/login HTTP/1.1
Host: localhost:8080
Content-Type: application/json
Origin: http://localhost:5173

{
  "username": "planner01",
  "password": "<user-password>"
}
```

### Response (`200 OK`)

```http
HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: no-store
Set-Cookie: mepms_refresh_token=<opaque-token>; Path=/api/v1/auth; Max-Age=604800; HttpOnly; Secure; SameSite=Strict

{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expiresInSeconds": 900,
  "user": {
    "id": 42,
    "username": "planner01",
    "email": "planner01@mepms.example",
    "fullName": "Production Planner",
    "roles": ["PLANNER"],
    "permissions": ["ORDER_READ", "PLANNING_WRITE"]
  }
}
```

> **Note:** In the `dev` profile, `Secure` defaults to `false` to support plain HTTP `http://localhost:8080`. In `prod`, `Secure=true` is strictly enforced on startup by `ProductionSecurityValidator`.

---

## 2. Refresh Access Token — `POST /api/v1/auth/refresh`

Reads the refresh token from the configured HttpOnly cookie (`mepms_refresh_token`), acquires a `PESSIMISTIC_WRITE` row lock in PostgreSQL, validates status/expiry/user activity, revokes the consumed token, issues a rotated refresh cookie, and returns a fresh access token.

### Request

```http
POST /api/v1/auth/refresh HTTP/1.1
Host: localhost:8080
Origin: http://localhost:5173
X-Requested-With: XMLHttpRequest
Cookie: mepms_refresh_token=<opaque-token>
```

### Response (`200 OK`)

Returns the same `AuthResponse` JSON structure as `/login` along with a rotated `Set-Cookie` header containing the new opaque refresh token.

### Refresh Cookie Behaviour & Security Rules

- **Storage**: Only the SHA-256 hex digest is persisted in PostgreSQL (`refresh_tokens.token_hash`).
- **Cookie Attributes**:
  - `HttpOnly`: Always enabled (cannot be disabled).
  - `Secure`: `true` by default and **mandatory in `prod`** (`AUTH_REFRESH_COOKIE_SECURE=true`); defaults to `false` in `dev`.
  - `SameSite`: Explicit policy defaulting to `Strict` (configurable via `AUTH_REFRESH_COOKIE_SAME_SITE`: `Strict`, `Lax`, or `None`). `SameSite=None` requires `Secure=true` in all profiles.
  - `Path`: Scoped to `/api/v1/auth` (`AUTH_REFRESH_COOKIE_PATH`) so the refresh cookie is never sent to business API routes.
  - `Max-Age`: Derived directly from `app.jwt.refresh-token-ttl-seconds` (default `604800` seconds / 7 days).
  - `Domain`: Omitted by default (host-only cookie) unless `AUTH_REFRESH_COOKIE_DOMAIN` is explicitly configured.
- **Rotation & Reuse Detection**:
  - Each successful refresh revokes the previous token and issues a new opaque token.
  - Replaying an already-revoked refresh token triggers `RefreshTokenRevocationService.revokeAllActiveTokensOnReuse` inside an independent `REQUIRES_NEW` transaction — revoking **all** active refresh tokens for that user and recording a `REFRESH_TOKEN_REUSE_DETECTED` audit event even though the endpoint returns `401 Unauthorized`.
- **Invalid/Expired/Revoked Cookie Cleanup**: When a refresh cookie is supplied and rejected with `401 Unauthorized`, the server emits a cookie-clearing `Set-Cookie` header (`Max-Age=0`) with matching attributes.

---

## 3. Logout — `POST /api/v1/auth/logout`

Revokes the refresh token identified by the cookie (if active), records a `LOGOUT` audit event, and clears the refresh cookie using matching `Path`, `HttpOnly`, `Secure`, `SameSite`, and optional `Domain` attributes with `Max-Age=0`.

### Request

```http
POST /api/v1/auth/logout HTTP/1.1
Host: localhost:8080
Origin: http://localhost:5173
X-Requested-With: XMLHttpRequest
Cookie: mepms_refresh_token=<opaque-token>
```

### Response (`204 No Content`)

```http
HTTP/1.1 204 No Content
Cache-Control: no-store
Set-Cookie: mepms_refresh_token=; Path=/api/v1/auth; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Strict
```

### Safe Idempotent Semantics

- **Expired access token**: Logout does not require a Bearer access token so clients with expired JWTs can still revoke their refresh session. Cross-site forced-logout attacks are prevented by the CSRF/Origin protection layer.
- **Missing or unknown cookie**: Safely succeeds with `204 No Content` and emits the clearing `Set-Cookie` header without leaking whether any token existed.
- **Already-revoked cookie**: Safely succeeds with `204 No Content` without triggering reuse revocation of the user's other active sessions and without recording duplicate `LOGOUT` audit events.

---

## 4. Current User Profile — `GET /api/v1/auth/me`

Returns the authenticated user's profile derived strictly from the validated HS256 Bearer token principal (`MepmsUserPrincipal`). Any client-supplied user identifier (query params, headers, etc.) is ignored.

### Request

```http
GET /api/v1/auth/me HTTP/1.1
Host: localhost:8080
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### Response (`200 OK`)

```json
{
  "id": 42,
  "username": "planner01",
  "email": "planner01@mepms.example",
  "fullName": "Production Planner",
  "roles": ["PLANNER"],
  "permissions": ["ORDER_READ", "PLANNING_WRITE"]
}
```

---

## CSRF & Origin Protection Requirements

Because `POST /api/v1/auth/refresh` and `POST /api/v1/auth/logout` rely on browser cookies, `AuthCookieCsrfFilter` enforces defense-in-depth protection on both routes:

1. **Strict Origin / Referer Verification**:
   - Requests must include a valid `Origin` header (or `Referer` header when `Origin` is absent).
   - Missing origin/referer, `Origin: null`, spoofed userinfo URIs, or origins outside `app.cors.allowed-origins` (and not same-origin with the API host) are rejected with `403 Forbidden`.
2. **Fetch Metadata Validation** (when headers are sent by browsers):
   - `Sec-Fetch-Mode` must be `cors` or `same-origin` (`navigate` and `no-cors` are rejected).
   - `Sec-Fetch-Site: cross-site` is rejected unless `SameSite=None` is explicitly configured **and** the `Origin` is in `app.cors.allowed-origins`.
3. **Required Custom Anti-CSRF Header**:
   - Clients must send `X-Requested-With: XMLHttpRequest` (configurable via `AUTH_CSRF_HEADER_NAME` / `AUTH_CSRF_HEADER_VALUE`).
   - Because `X-Requested-With` is not CORS-safelisted, browsers enforce a CORS `OPTIONS` preflight check and cannot forge it via HTML forms or `no-cors` fetch requests. `CorsConfig` allows this header for configured origins with `Access-Control-Allow-Credentials: true`.

---

## Error Response Examples (RFC 7807 `ProblemDetail`)

### `400 Bad Request` — Validation Failure

```json
{
  "type": "https://mepms.local/errors/validation-error",
  "title": "Validation Failed",
  "status": 400,
  "detail": "One or more request fields failed validation.",
  "instance": "/api/v1/auth/login",
  "timestamp": "2026-11-29T03:00:00Z",
  "errors": {
    "username": "Username is required",
    "password": "Password is required"
  }
}
```

### `401 Unauthorized` — Invalid Credentials, Disabled Account, or Expired/Revoked/Missing Refresh Token

```json
{
  "type": "https://mepms.local/errors/unauthorized",
  "title": "Unauthorized",
  "status": 401,
  "detail": "Authentication failed. Credentials are invalid, expired, or revoked.",
  "instance": "/api/v1/auth/login",
  "timestamp": "2026-11-29T03:00:00Z"
}
```

### `401 Unauthorized` — Unauthenticated Protected Route (`/api/v1/auth/me`)

```json
{
  "type": "https://mepms.local/errors/unauthorized",
  "title": "Unauthorized",
  "status": 401,
  "detail": "Authentication is required to access this resource.",
  "instance": "/api/v1/auth/me",
  "timestamp": "2026-11-29T03:00:00Z"
}
```

### `403 Forbidden` — CSRF / Origin Rejection

```json
{
  "type": "https://mepms.local/errors/access-denied",
  "title": "Access Denied",
  "status": 403,
  "detail": "Request rejected by CSRF and origin protection policy.",
  "instance": "/api/v1/auth/refresh",
  "timestamp": "2026-11-29T03:00:00Z"
}
```

### `403 Forbidden` — Missing RBAC Permission

```json
{
  "type": "https://mepms.local/errors/access-denied",
  "title": "Access Denied",
  "status": 403,
  "detail": "You do not have permission to perform this action.",
  "instance": "/api/v1/audit-logs",
  "timestamp": "2026-11-29T03:00:00Z"
}
```

---

## Local Development Configuration

In the current local development topology:

- **Frontend SPA**: `http://localhost:5173`
- **Backend API**: `http://localhost:8080`
- Both origins share the `localhost` site under schemeful SameSite rules, so `SameSite=Strict` works locally without weakening production defaults.

Default `dev` profile settings (`application-dev.yml`):

```properties
CORS_ALLOWED_ORIGINS=http://localhost:5173
AUTH_REFRESH_COOKIE_NAME=mepms_refresh_token
AUTH_REFRESH_COOKIE_PATH=/api/v1/auth
AUTH_REFRESH_COOKIE_SECURE=false
AUTH_REFRESH_COOKIE_SAME_SITE=Strict
AUTH_REFRESH_COOKIE_DOMAIN=
AUTH_CSRF_HEADER_NAME=X-Requested-With
AUTH_CSRF_HEADER_VALUE=XMLHttpRequest
```

When testing `/api/v1/auth/refresh` or `/api/v1/auth/logout` locally via `curl`:

```bash
# 1. Login and capture cookie jar
curl -i -c cookies.txt -X POST http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"<username>","password":"<password>"}'

# 2. Refresh using cookie + Origin + CSRF header
curl -i -b cookies.txt -c cookies.txt -X POST http://localhost:8080/api/v1/auth/refresh \
  -H "Origin: http://localhost:5173" \
  -H "X-Requested-With: XMLHttpRequest"

# 3. Logout and clear cookie
curl -i -b cookies.txt -c cookies.txt -X POST http://localhost:8080/api/v1/auth/logout \
  -H "Origin: http://localhost:5173" \
  -H "X-Requested-With: XMLHttpRequest"
```
