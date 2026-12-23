# F01. Foundation and Accounts — Technical Specification

## 1. Technical Overview

**What:** application scaffolding, database, migrations, seed, registration/login/logout, role guard, start/stop/gate commands and agent entry docs. This spec also fixes the architecture every later feature follows.

**Why:** all other features depend on one runtime, one database and one way to start, test and evaluate the product.

**Included:** everything in PRD F01. **Excluded:** events, tickets, partner API.

## 2. Architecture Impact

One Node process serves server-rendered HTML, the partner API and the gateway worker. PostgreSQL is the only stateful service. Both run in Docker Compose.

```mermaid
graph TD
  B["Browser"] --> W["web routes (HTML forms)"]
  P["Partner"] --> A["partner API"]
  W --> D["domain services"]
  A --> D
  G["gateway worker"] --> D
  D --> DB["PostgreSQL"]
```

**Project conventions (binding for F02–F07)**

- `src/domain/` holds business rules and SQL; routes only parse input, call the domain and render. Both sales channels call the same domain functions.
- Domain functions that change several rows take a transaction client.
- Each route group is one file in `src/web/routes/` or `src/api/`, registered by one line in `src/app.ts`.
- HTML is produced by TypeScript template functions that escape every interpolated value.
- Migrations are numbered SQL files applied at startup, in order, once.
- Tests live in `tests/unit/` and `tests/integration/` and run against a real PostgreSQL.
- Money is integer cents. Time is `timestamptz`; input and display use the fixed zone `America/Sao_Paulo`.
- IDs are prefixed random strings (`usr_`, `evt_`, `tkt_`).

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|---|---|---|---|
| Runtime | Node 24 LTS + TypeScript, in containers | Python or Go | One language for app and tests |
| Web layer | Fastify with server-rendered forms | React SPA | No client interactivity, which the brief does not require |
| Database | PostgreSQL 17 with `pg` and plain SQL | SQLite; an ORM | Row locks needed by R07; SQL written by hand |
| Sessions | Random token in `sessions` table, `HttpOnly`, `SameSite=Lax` cookie `catraca_session` | JWT | One lookup per request; logout really revokes |
| Passwords | `scrypt` from `node:crypto` with per-user salt | bcrypt, argon2 | No native dependency |
| Tests | Vitest | Jest | — |

## 4. Component Overview

| File Path | New/Modified | Purpose |
|---|---|---|
| `package.json`, `tsconfig.json`, `eslint.config.js`, `vitest.config.ts`, `Dockerfile` | New | Build, lint, test |
| `docker-compose.yml` | New | `app` (port 3000) and `db` (named volume), health checks, default env values |
| `docker-compose.test.yml` | New | Project `catraca-test`: ephemeral database and test runner, no published ports |
| `scripts/up.sh`, `scripts/down.sh`, `scripts/gates.sh` | New | Start and wait until healthy; stop both compose projects; run typecheck, lint and tests in containers |
| `src/server.ts`, `src/app.ts`, `src/config.ts` | New | Boot (migrate, seed, listen), route registration, environment |
| `src/db/pool.ts`, `src/db/migrate.ts`, `src/db/seed.ts` | New | Connection and `withTransaction`, migration runner, idempotent seed |
| `src/db/migrations/001_accounts.sql` | New | `users`, `sessions` |
| `src/domain/users.ts`, `src/domain/sessions.ts` | New | Registration, password check, session lifecycle |
| `src/web/layout.ts`, `src/web/guards.ts`, `src/web/routes/auth.ts`, `src/web/routes/home.ts`, `src/web/routes/organizer.ts` | New | Page shell, `requireOrganizer`, account pages, placeholders for storefront and organizer area |
| `AGENTS.md`, `CLAUDE.md`, `README.md`, `docs/brief.md` | New/Modified | Agent entry (CLAUDE.md only points to it); delivery README; the brief moves to `docs/brief.md` |

## 5. API Contracts

HTML form routes (no JSON).

| Method | Path | Fields | Success | Failure |
|---|---|---|---|---|
| GET/POST | `/cadastro` | name, email, password | 303 to `/`, session cookie | 422 form with field messages |
| GET/POST | `/entrar` | email, password | 303 to `/` (participant) or `/organizador` | 401 "E-mail ou senha inválidos" |
| POST | `/sair` | — | 303 to `/`, session removed | — |
| GET | `/organizador*` | — | organizer only | visitor 303 to `/entrar`; participant 403 |
| GET | `/health` | — | 200 `{"ok":true}` | 503 |

## 6. Data Model

**`users`**: `id` text PK; `role` text (`organizer`, `participant`); `name` text(1–100); `email` text, unique, stored lowercase; `password_hash` text; `created_at` timestamptz.

**`sessions`**: `token_hash` text PK; `user_id` FK `users` on delete cascade; `expires_at` timestamptz (7 days).

**Seed** (upsert by email): organizer A `organizador-a@catraca.test`, organizer B `organizador-b@catraca.test`, participant `participante@catraca.test`, password `catraca123`. Local partner key default: `catraca-partner-key-local` (`PARTNER_API_KEY`).

## 7. Testing Strategy

| Test File | Test Functions |
|---|---|
| `tests/integration/auth.test.ts` | registers and logs in; rejects duplicate email; rejects wrong password; logout revokes session; participant gets 403 and visitor redirect on organizer area |
| `tests/integration/seed.test.ts` | seed twice yields three accounts |

## Assumptions

- The repository is empty, so every convention above is a bootstrap choice made from the Node ecosystem defaults.
- Quality gates were not detectable yet; the single gate is `./scripts/gates.sh`, created by this feature.
- Product and partner API share `http://localhost:3000`.
