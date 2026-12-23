# F02. Event Management and Storefront — Technical Specification

## 1. Technical Overview

**What:** event create/edit/publish, organizer list and management page, public storefront, and seat accounting.

**Why:** every sales, check-in, cancellation and dashboard feature reads the event record and the management page built here.

**Included:** PRD F02, plus the minimal `tickets` table needed to count occupied seats (R05) so that R03 is enforceable now. **Excluded:** purchase (F03), cancellation (F06).

## 2. Architecture Impact

```mermaid
graph TD
  O["organizer routes"] --> E["domain/events"]
  S["storefront routes"] --> E
  E --> C["domain/seats"]
  E --> DB["PostgreSQL"]
  C --> DB
```

Follows F01 conventions.

**Extension points for wave 4:** the management page renders an ordered list of section modules from `src/web/management/sections/`. A later feature adds one file and one line in `sections/index.ts`, without editing the page. This keeps F05 and F06 from conflicting.

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|---|---|---|---|
| Concurrent edit vs purchase | Event row lock (`SELECT … FOR UPDATE`) before reading occupancy and writing | Optimistic version column | Serializes writes per event |
| Seat count | Always computed from `tickets` | Counter column | A query per read; cannot drift |
| Owner check | Every query filters by `owner_id`; a miss is 404 | 403 | Does not reveal that the event exists (R13) |

## 4. Component Overview

| File Path | New/Modified | Purpose |
|---|---|---|
| `src/db/migrations/002_events.sql` | New | `events`, minimal `tickets` |
| `src/domain/events.ts` | New | Validation, create, update, publish, list by owner, list on sale, get owned |
| `src/domain/seats.ts` | New | `getSeatCounts(db, eventId)` → occupied, available |
| `src/web/routes/organizer.ts` | Modified | List, new, management page, edit, publish |
| `src/web/routes/storefront.ts` | New | `/` and `/eventos/:id` (replaces `home.ts`) |
| `src/web/management/page.ts`, `sections/index.ts`, `sections/details.ts` | New | Section-based management page |

## 5. API Contracts

| Method | Path | Fields | Success | Failure |
|---|---|---|---|---|
| GET | `/`, `/eventos/:id` | — | published events only | 404 for draft or cancelled detail |
| GET | `/organizador` | — | own events and "new event" link | F01 guard |
| GET/POST | `/organizador/eventos/novo` | name, startsAt, venue, capacity, price | 303 to management page | 422 with messages |
| GET | `/organizador/eventos/:id` | — | management page | 404 "Evento não encontrado" |
| POST | `/organizador/eventos/:id/editar` | same fields | 303 | 422; 409 "Evento cancelado" |
| POST | `/organizador/eventos/:id/publicar` | — | 303 | 404; 409 if not a draft |

`startsAt` arrives from `datetime-local` and is read in `America/Sao_Paulo`. `price` accepts `100`, `100,00` or `100.00` and is stored in cents.

**Domain contract provided:** `Event { id, ownerId, name, startsAt, venue, capacity, priceCents, state }`, `state ∈ draft|published|cancelled`; `getSeatCounts` returns `{ occupied, available }`, with `available = 0` when cancelled.

## 6. Data Model

**`events`**: `id` text PK; `owner_id` FK `users`; `name` text(1–120); `starts_at` timestamptz; `venue` text(1–200); `capacity` int check 1–100000; `price_cents` int check > 0; `state` text check (`draft`,`published`,`cancelled`) default `draft`; `created_at`. Index on `owner_id`, and on `state`.

**`tickets`** (extended by F03): `id` text PK; `event_id` FK `events`; `status` text check (`pending`,`confirmed`,`declined`,`cancelled`,`refunded`); `created_at`. Index on `(event_id, status)`.

## 7. Testing Strategy

| Test File | Test Functions |
|---|---|
| `tests/unit/event-validation.test.ts` | rejects past date, capacity 0, price 0; parses price formats |
| `tests/integration/events.test.ts` | draft hidden until published; capacity cannot drop below occupied; other organizer gets 404 on view, edit, publish |

## Assumptions

- The minimal `tickets` table is created here, one feature earlier than the PRD's data ownership suggests, so R03 and seat counts can be verified without F03.
- Events already started stay listed while published; the brief sets no rule to hide them.
- "Cancelled" is a state defined here and set only by F06.
