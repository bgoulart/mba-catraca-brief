# F06. Event Cancellation — Technical Specification

## 1. Technical Overview

**What:** irreversible cancellation of a published event with settlement of its tickets.

**Why:** the event and all its tickets must change together and resist concurrent sales and late gateway answers.

**Included:** PRD F06. **Excluded:** real refunds, notifications.

## 2. Architecture Impact

```mermaid
graph TD
  M["management page section: cancel"] --> R["routes/cancellation"]
  R --> C["domain/cancellation"]
  C --> DB["PostgreSQL"]
```

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|---|---|---|---|
| Timing | Synchronous, one transaction; done before the response, well inside 10 s | Background job | Request does all the work; no partial state |
| Race with purchase | Lock the event row first, the same lock purchase takes | Table lock | A purchase either commits before (and is settled) or sees `cancelled` |
| Race with gateway | One statement: `SET status = CASE status WHEN 'confirmed' THEN 'refunded' ELSE 'cancelled' END WHERE event_id = ? AND status IN ('pending','confirmed')` | Two updates | A settlement landing in between cannot escape |

## 4. Component Overview

| File Path | New/Modified | Purpose |
|---|---|---|
| `src/domain/cancellation.ts` | New | `cancelEvent(eventId, ownerId)` |
| `src/web/routes/cancellation.ts` | New | Confirmation page and post |
| `src/web/management/sections/cancel.ts` | New | Button for published events |
| `src/web/management/sections/index.ts`, `src/app.ts` | Modified | One line each |
| `src/web/management/sections/details.ts` | Modified | No edit or publish when cancelled (if not already hidden by F02) |

## 5. API Contracts

| Method | Path | Success | Failure |
|---|---|---|---|
| GET | `/organizador/eventos/:id/cancelar` | confirmation page | 404 non-owner |
| POST | `/organizador/eventos/:id/cancelar` | 303 to management page | 404 non-owner; 409 if not published |

## 6. Data Model

No changes. Gateway charges stay; their settlement finds no pending ticket.

## 7. Testing Strategy

| Test File | Test Functions |
|---|---|
| `tests/integration/cancellation.test.ts` | confirmed→refunded, pending→cancelled, declined unchanged; late answer ignored; draft refused; second cancel refused; purchase racing cancel leaves no pending or confirmed; edit after cancel refused |

## Assumptions

- Declined tickets keep their status.
