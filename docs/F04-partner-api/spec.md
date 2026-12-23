# F04. Partner API — Technical Specification

## 1. Technical Overview

**What:** the three fixed JSON routes for partner systems.

**Why:** the evaluator drives the product through them; they must reuse the storefront's purchase rules.

**Included:** PRD F04. **Excluded:** any new business rule or table.

## 2. Architecture Impact

```mermaid
graph TD
  P["Partner"] --> K["X-Api-Key check"]
  K --> R["api/partner routes"]
  R --> E["domain/events, seats"]
  R --> B["domain/purchase, tickets"]
```

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|---|---|---|---|
| Key check | Hook on the `/api/partner` scope, before body parsing errors; constant-time comparison | Per-route check | Order "key first" holds for every route |
| Errors | Own handler for the scope: every failure maps to `{"error":code}`, including unreadable JSON and wrong content type → 422 | Framework defaults | Fixed contract is never broken |
| Purchase | Calls `purchaseTicket` with `{email}` | Separate insert | R07 guaranteed once |

## 4. Component Overview

| File Path | New/Modified | Purpose |
|---|---|---|
| `src/api/partner.ts` | New | Routes, key hook, validation, serialization |
| `src/app.ts`, `src/config.ts` | Modified | Register the scope; `PARTNER_API_KEY` |
| `README.md` | Modified | Key, base URL, examples |

## 5. API Contracts

All routes: header `X-Api-Key`; 401 `{"error":"unauthorized"}`.

**GET `/api/partner/events`** → 200
```json
[{"id":"evt_8f2k","name":"Jazz no Porão","startsAt":"2026-12-05T21:00:00-03:00","priceCents":10000,"availableSeats":2}]
```

**POST `/api/partner/events/{eventId}/purchases`** with `{"buyerEmail":"ana@example.com","cardNumber":"4000000000000001"}` → 202
```json
{"ticketId":"tkt_51xq","code":"K7Q2M9XA","status":"pending"}
```

| Order | HTTP | `error` | When |
|---|---|---|---|
| 1 | 422 | `invalid_request` | unreadable body, missing or non-string field, malformed email, card not 16 digits |
| 2 | 404 | `event_not_available` | unknown, draft or cancelled event |
| 3 | 409 | `sold_out` | no seats |

**GET `/api/partner/tickets/{ticketId}`** → 200
```json
{"ticketId":"tkt_51xq","code":"K7Q2M9XA","eventId":"evt_8f2k","status":"confirmed","checkedIn":false}
```
Unknown id → 404 `{"error":"ticket_not_found"}`.

## 6. Data Model

No changes.

## 7. Testing Strategy

| Test File | Test Functions |
|---|---|
| `tests/integration/partner-api.test.ts` | exact response shapes; 401 on all routes; error precedence; draft hidden; 30 parallel requests give 5×202 and 25×409 |

## Assumptions

- Extra JSON fields are ignored.
- The listing is ordered by start date.
