# F03. Ticket Purchase and Payment Gateway — Technical Specification

## 1. Technical Overview

**What:** the single purchase operation used by both channels, the simulated gateway, its worker, and "Meus ingressos".

**Why:** R07 and R11 are guaranteed here by how rows are locked and updated, not by checks in the screens.

**Included:** PRD F03. **Excluded:** partner routes (F04), check-in (F05), cancellation (F06).

## 2. Architecture Impact

```mermaid
graph TD
  V["storefront purchase"] --> P["domain/purchase"]
  X["partner API (F04)"] --> P
  P --> DB["PostgreSQL"]
  P --> G["domain/gateway: schedule charge"]
  K["gateway worker"] --> DB
  K --> S["domain/settlement"]
  S --> DB
```

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|---|---|---|---|
| Never oversell (R07) | One transaction: lock event row `FOR UPDATE`, check state, count occupied, insert ticket and charge. Read Committed, so the count runs after the lock and sees committed sales | Serializable with retries; counter with conditional update | Purchases of one event queue; no retries, no drift |
| Async answer (R06, R08) | `gateway_charges` row with due time and outcome; worker polls every 500 ms with `FOR UPDATE SKIP LOCKED` | In-memory timers | Up to 500 ms extra; survives restarts |
| Late answer (R11) | Settlement is `UPDATE … WHERE id = ? AND status = 'pending'` | Read then write | Atomic against cancellation |
| Delays | 2–5 s cards: random 2000–4000 ms; 30–40 s cards: 31000–38000 ms; multiplied by `GATEWAY_DELAY_SCALE` (default 1) | Fixed delays | Margin keeps answers inside the ranges |
| Card data | Outcome and delay derived at purchase; number not stored | Store number | Nothing sensitive persisted |

## 4. Component Overview

| File Path | New/Modified | Purpose |
|---|---|---|
| `src/db/migrations/003_purchases.sql` | New | Extend `tickets`, create `gateway_charges` |
| `src/domain/purchase.ts` | New | `purchaseTicket` |
| `src/domain/tickets.ts` | New | `getTicket`, `listByParticipant`, `findByCode` |
| `src/domain/gateway.ts` | New | `PaymentGateway` interface and simulated outcome/delay |
| `src/domain/settlement.ts` | New | `settle(ticketId, approved)` |
| `src/worker/gateway-worker.ts` | New | Process due charges |
| `src/web/routes/purchase.ts` | New | Purchase form post, "Meus ingressos" |
| `src/web/routes/storefront.ts`, `src/server.ts`, `src/config.ts` | Modified | Form / sold-out state; start worker; delay scale |

## 5. API Contracts

| Method | Path | Fields | Success | Failure |
|---|---|---|---|---|
| POST | `/eventos/:id/comprar` | cardNumber | 303 `/meus-ingressos` | 422 "Cartão inválido: informe 16 dígitos"; 409 "Ingressos esgotados"; 404 "Evento indisponível" |
| GET | `/meus-ingressos` | — | own tickets: event, status label, code | visitor to `/entrar` |

**Domain contract provided** (consumer: F04):
`purchaseTicket({ eventId, buyer: {userId} | {email}, cardNumber })` returns `{ ok: true, ticket }` or `{ ok: false, reason: 'invalid_card' | 'event_not_available' | 'sold_out' }`, checked in that order. The channel follows from the buyer kind.
`Ticket { id, code, eventId, status, channel, buyerUserId, buyerEmail, priceCents, checkedInAt }`.

Labels: pending→pendente, confirmed→confirmado, declined→recusado, cancelled→cancelado, refunded→estornado.

## 6. Data Model

**`tickets`** gains: `code` text(8) unique not null; `channel` text check (`storefront`,`partner`); `buyer_user_id` FK `users` null; `buyer_email` text not null; `price_cents` int not null; `checked_in_at` timestamptz null. The migration first deletes rows without sales data (none can be real before this feature).

**`gateway_charges`**: `ticket_id` PK FK `tickets`; `approve` boolean; `due_at` timestamptz; `processed_at` timestamptz null. Partial index on `due_at` where `processed_at is null`.

Code alphabet: `23456789ABCDEFGHJKMNPQRSTUVWXY`, cryptographically random, retried on unique violation.

## 7. Testing Strategy

| Test File | Test Functions |
|---|---|
| `tests/unit/gateway.test.ts` | outcome and delay range per card ending |
| `tests/integration/purchase.test.ts` | pending holds a seat; decline frees it; price is copied; draft and cancelled refused |
| `tests/integration/concurrency.test.ts` | 30 parallel purchases on capacity 5 give exactly 5 tickets, repeated 10 times; purchase racing capacity reduction never oversells |
| `tests/integration/settlement.test.ts` | settlement ignores non-pending; due charges processed after worker restart |

## Assumptions

- Organizers cannot buy; the purchase form is shown only to participants.
- `GATEWAY_DELAY_SCALE` below 1 is used only by the automated tests.
