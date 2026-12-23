# F05. Check-in — Technical Specification

## 1. Technical Overview

**What:** code entry on the management page, with the ordered R10 messages.

**Why:** one ticket must admit one person, even with two operators at once.

**Included:** PRD F05. **Excluded:** undoing a check-in; cancellation itself (F06).

## 2. Architecture Impact

```mermaid
graph TD
  M["management page section: check-in"] --> R["routes/checkin"]
  R --> C["domain/checkin"]
  C --> DB["PostgreSQL"]
```

Adds one section module to the extension point from F02.

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|---|---|---|---|
| Double entry | `UPDATE … SET checked_in_at = now() WHERE id = ? AND status = 'confirmed' AND checked_in_at IS NULL`; zero rows → re-read and pick the message | Lock then check | No lock; one extra read on conflict |
| Cancelled event | Field stays visible; R10 order applies | Replace the field | One code path |

## 4. Component Overview

| File Path | New/Modified | Purpose |
|---|---|---|
| `src/domain/checkin.ts` | New | `checkIn(eventId, code)` → message key |
| `src/web/routes/checkin.ts` | New | Owner guard, form post |
| `src/web/management/sections/checkin.ts` | New | Field and result message |
| `src/web/management/sections/index.ts`, `src/app.ts` | Modified | One line each |

## 5. API Contracts

**POST `/organizador/eventos/:id/checkin`**, field `code` (trimmed, uppercased). Success 200: management page with the message. Another organizer's event: 404.

| Order | Condition | Message |
|---|---|---|
| — | empty | Informe o código do ingresso |
| 1 | no ticket with this code in this event | Ingresso inválido para este evento |
| 2 | event cancelled | Evento cancelado |
| 3 | status not `confirmed` | Ingresso não confirmado |
| 4 | already checked in | Ingresso já utilizado |
| 5 | otherwise | Entrada liberada |

## 6. Data Model

No changes; writes `tickets.checked_in_at`.

## 7. Testing Strategy

| Test File | Test Functions |
|---|---|
| `tests/integration/checkin.test.ts` | each message in order; other event's code; 10 parallel check-ins release once; non-owner gets 404 |

## Assumptions

- A cancelled event's state is read from the event record; this feature does not depend on F06.
