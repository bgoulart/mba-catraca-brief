# F07. Event Dashboard — Technical Specification

## 1. Technical Overview

**What:** the six R12 figures on the management page.

**Why:** it is where sales, check-in and cancellation meet, so it also carries the end-to-end integration checks.

**Included:** PRD F07. **Excluded:** history, charts, live refresh.

## 2. Architecture Impact

```mermaid
graph TD
  M["management page section: dashboard"] --> D["domain/dashboard"]
  D --> S["domain/seats"]
  D --> DB["PostgreSQL"]
```

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|---|---|---|---|
| Aggregation | One query with `count(*) FILTER` and `sum(price_cents) FILTER (WHERE status = 'confirmed')` | Stored counters | Consistent snapshot; cannot drift |
| Available seats | `getSeatCounts` in the same transaction (repeatable read) | Recompute | One definition of R05 |

## 4. Component Overview

| File Path | New/Modified | Purpose |
|---|---|---|
| `src/domain/dashboard.ts` | New | `getDashboard(eventId)` |
| `src/web/management/sections/dashboard.ts` | New | Six labelled figures |
| `src/web/management/sections/index.ts` | Modified | One line |

## 5. API Contracts

No new routes; the panel is part of `GET /organizador/eventos/:id`, under the F02 owner check. Labels, exactly: Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita, Estornados. Revenue is formatted as `R$ 350,00`.

| Figure | Definition |
|---|---|
| Confirmados | status `confirmed` |
| Pendentes | status `pending` |
| Check-ins | `confirmed` with `checked_in_at` |
| Vagas disponíveis | R05 |
| Receita | sum of `price_cents` of `confirmed` |
| Estornados | status `refunded` |

## 6. Data Model

No changes.

## 7. Testing Strategy

| Test File | Test Functions |
|---|---|
| `tests/integration/dashboard.test.ts` | mixed statuses and two prices; checked-in counted twice; cancelled event zeros |
| `tests/integration/flow.test.ts` | the evaluator flow of `docs/brief.md`, steps 2–16, over HTTP with scaled gateway delays |

## Assumptions

- The end-to-end flow test lives here because this is the only feature that depends on all others.
