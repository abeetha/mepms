# MEPMS — Manufacturing ERP & Production Management System

Enterprise garment manufacturing ERP supporting end-to-end order-to-shipment operations:

`Customer Order -> BOM -> Material Planning (MRP) -> Inventory -> Production Planning -> Cutting -> Sewing -> Quality Control -> Finished Goods -> Shipment`

## Repository Structure

- `mepms-api/` — Java 21, Spring Boot 4.1.x Modular Monolith REST API (PostgreSQL + Flyway + Spring Security)
- `mepms-frontend/` — React, TypeScript, Vite, Material UI, React Router, TanStack Query SPA
- `docker-compose.dev.yml` — Local PostgreSQL 18 development database (mapped to port `5433`)

## Quick Start (Local Development)

### 1. Prerequisites
- **Java 21** (`JAVA_HOME` pointing to JDK 21)
- **Node.js 22+** & **npm 10+**
- **Docker Desktop** (or local PostgreSQL 18)

### 2. Configure Local Environment (Optional Overrides)
Copy `.env.example` to `.env` (gitignored) if you want to customize local ports, database credentials, or optional dev admin bootstrap:
```bash
cp .env.example .env
```

### 3. Start PostgreSQL
```bash
docker compose -f docker-compose.dev.yml up -d
```
`docker-compose.dev.yml` and `mepms-api` use the same canonical database variable names (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`), defaulting in the `dev` profile to `localhost:5433`, `mepms_dev`, and `mepms_user`.

### 4. Run Backend (`mepms-api`)
```bash
cd mepms-api
# On Windows PowerShell if JAVA_HOME is not JDK 21:
# $env:JAVA_HOME="C:\Program Files\Java\jdk-21"
.\mvnw.cmd spring-boot:run
```
Backend runs at `http://localhost:8080` (Health: `http://localhost:8080/actuator/health`).

### 5. Run Frontend (`mepms-frontend`)
```bash
cd mepms-frontend
npm install
npm run dev
```
Frontend runs at `http://localhost:5173`.

---

## Security & Environment Configuration

### Environment Variables

| Variable | Dev Default (`application-dev.yml`) | Production (`SPRING_PROFILES_ACTIVE=prod`) | Notes |
| --- | --- | --- | --- |
| `SPRING_PROFILES_ACTIVE` | `dev` (via `spring.profiles.default`) | **Required (`prod`)** | Must not combine `dev` and `prod`. |
| `DB_HOST` | `localhost` | **Required** | PostgreSQL host (no fallback in `prod`). |
| `DB_PORT` | `5433` | Optional (`5432`) | Shared by Docker Compose and Spring Boot. |
| `DB_NAME` | `mepms_dev` | **Required** | PostgreSQL database name. |
| `DB_USER` | `mepms_user` | **Required** | PostgreSQL username. |
| `DB_PASSWORD` | `mepms_dev_password` | **Required** | Must be >= 12 chars and non-default in `prod`. |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | **Required** | Comma-separated origins; wildcard `*` is rejected in `prod`. |
| `JWT_SECRET` | Local dev-only key | **Required** | HS256 secret >= 32 bytes (256 bits) with high entropy; generate via `openssl rand -base64 48`. |
| `JWT_ISSUER` | `mepms-api` | Optional (`mepms-api`) | Validated on every access token. |
| `JWT_AUDIENCE` | *(unset)* | Optional | When set, tokens must carry this exact `aud` claim. |
| `JWT_CLOCK_SKEW_SECONDS` | `30` | Optional (`30`) | Allowed clock skew for `exp`, `nbf`, and `iat` checks. |
| `JWT_ACCESS_TOKEN_TTL_SECONDS` | `900` (15m) | Optional (`900`) | Short-lived HS256 access token lifetime. |
| `JWT_REFRESH_TOKEN_TTL_SECONDS` | `604800` (7d) | Optional (`604800`) | Opaque refresh token lifetime with rotation & reuse detection (also sets cookie `Max-Age`). |
| `AUTH_REFRESH_COOKIE_NAME` | `mepms_refresh_token` | Optional (`mepms_refresh_token`) | Name of the HttpOnly refresh-token cookie. |
| `AUTH_REFRESH_COOKIE_PATH` | `/api/v1/auth` | Optional (`/api/v1/auth`) | Cookie path; must stay scoped to `/api/v1/auth` in `prod`. |
| `AUTH_REFRESH_COOKIE_SECURE` | `false` | **Required (`true`)** | Must be `true` in `prod` (enforced by `ProductionSecurityValidator`); required when `SameSite=None`. |
| `AUTH_REFRESH_COOKIE_SAME_SITE` | `Strict` | Optional (`Strict`) | Explicit SameSite policy (`Strict`, `Lax`, or `None`). |
| `AUTH_REFRESH_COOKIE_DOMAIN` | *(unset)* | Optional | Omitted (host-only cookie) unless cross-subdomain sharing is explicitly required. |
| `AUTH_CSRF_HEADER_NAME` | `X-Requested-With` | Optional (`X-Requested-With`) | Required non-safelisted header on cookie-backed `/auth/refresh` and `/auth/logout`. |
| `AUTH_CSRF_HEADER_VALUE` | `XMLHttpRequest` | Optional (`XMLHttpRequest`) | Expected value for `AUTH_CSRF_HEADER_NAME`. |
| `BOOTSTRAP_ADMIN_ENABLED` | `false` | **Forbidden (`false`)** | Restricted strictly to `dev` profile. |
| `BOOTSTRAP_ADMIN_USERNAME` | *(unset)* | Not used | Required only when `BOOTSTRAP_ADMIN_ENABLED=true` in `dev`. |
| `BOOTSTRAP_ADMIN_EMAIL` | *(unset)* | Not used | Required only when `BOOTSTRAP_ADMIN_ENABLED=true` in `dev`. |
| `BOOTSTRAP_ADMIN_FULL_NAME` | `MEPMS System Administrator` | Not used | Optional display name for dev bootstrap admin. |
| `BOOTSTRAP_ADMIN_PASSWORD` | *(unset)* | Not used | Required (>= 12 chars, non-default) when dev bootstrap is enabled; never logged. |

### Initial Administrator Provisioning Strategy

- **Local Development (`dev` profile only)**: `DefaultAdminInitializer` is annotated with `@Profile("dev")` and `@ConditionalOnProperty(prefix = "app.bootstrap.admin", name = "enabled", havingValue = "true")`. No administrator account is seeded automatically. When bootstrapping an empty local database, explicitly set `BOOTSTRAP_ADMIN_ENABLED=true` along with external `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_EMAIL`, and `BOOTSTRAP_ADMIN_PASSWORD` (>= 12 characters, non-default) in your local `.env`. Passwords are encoded with BCrypt (cost 12) and never written to logs.
- **Production (`prod` profile)**: Automatic administrator seeding is completely disabled and rejected by `ProductionSecurityValidator` if enabled. Provision the initial `SUPER_ADMIN` out-of-band during deployment using an audited one-time provisioning procedure:
  1. Generate a high-entropy random initial password in the organization's secret manager (never use predictable usernames/emails such as `admin@mepms.local`).
  2. Hash the password offline using BCrypt cost 12 (`$2a$12$...`).
  3. Execute a one-time audited SQL/provisioning job against PostgreSQL inserting the `users` record and linking it to the Flyway-seeded `SUPER_ADMIN` role in `user_roles`.
  4. Immediately rotate the initial password on first login and destroy the temporary provisioning secret.

### Authentication REST API

Full endpoint specifications, request/response payloads, refresh-cookie attributes, CSRF/Origin requirements, RFC 7807 error responses, and local development examples are documented in [`docs/authentication-api.md`](docs/authentication-api.md):

- `POST /api/v1/auth/login` — Issues an HS256 JWT access token and sets the `HttpOnly` refresh-token cookie (`Path=/api/v1/auth`).
- `POST /api/v1/auth/refresh` — Validates and rotates the refresh-token cookie (protected by Origin/Referer, Fetch Metadata, and `X-Requested-With: XMLHttpRequest` CSRF checks).
- `POST /api/v1/auth/logout` — Idempotently revokes the refresh token and clears the cookie with matching attributes (protected by the same CSRF/Origin policy).
- `GET /api/v1/auth/me` — Returns the current user's profile derived exclusively from the authenticated Spring Security principal.

### User & Role Management REST API

Full endpoint specifications, authorization matrix, pagination/filtering/sorting rules, administrative security guardrails, and RFC 7807 error examples are documented in [`docs/user-and-role-management-api.md`](docs/user-and-role-management-api.md):

- `GET /api/v1/users`, `GET /api/v1/users/{id}`, `POST /api/v1/users`, `PUT /api/v1/users/{id}`, `PATCH /api/v1/users/{id}/status` (`USER_READ` / `USER_WRITE`)
- `GET /api/v1/roles`, `GET /api/v1/roles/{id}`, `POST /api/v1/roles`, `PUT /api/v1/roles/{id}` (`ROLE_READ` / `ROLE_WRITE`)
- `GET /api/v1/permissions` (`ROLE_READ`, read-only catalog with module filtering)

### Running Backend Security Tests

```bash
cd mepms-api
# Ensure JAVA_HOME points to JDK 21
./mvnw clean test
```

- Unit, Spring configuration/profile validation, JWT validation, and WebMvc filter tests run without external dependencies.
- Real PostgreSQL persistence and `REQUIRES_NEW` refresh-token reuse revocation tests (`AuthServicePostgresIntegrationTest`, `DefaultAdminInitializerPostgresIntegrationTest`) automatically run via **Testcontainers (`postgres:18-alpine`)** when Docker is available, or against an explicitly supplied PostgreSQL test database via `MEPMS_TEST_DB_URL`, `MEPMS_TEST_DB_USER`, and `MEPMS_TEST_DB_PASSWORD`.
