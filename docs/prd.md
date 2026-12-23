# Catraca

## 1. Executive Summary

Catraca sells tickets for small events: bar shows, workshops and meetups. Organizers create and operate their own events, participants buy tickets on a public storefront, and external partner systems sell the same seats through a partner API. Payment goes through a simulated external gateway that answers asynchronously.

The core value is that the numbers stay true when features meet: an event never sells more seats than its capacity, a cancelled event lets nobody in, and refunds never count as revenue. Each ticket is created as pending, holds a seat at once, and is settled later by the gateway.

This version is an MVP that runs locally from a clean clone with a single command, with seeded accounts and no real payment key. User interface messages are in Portuguese, exactly as quoted in this document.

## 2. Problem and Opportunity

### The Problem

**Overselling under load**
- A previous attempt sold 112 tickets for a 100-seat show during a sales peak
- Two buyers can read the same "1 seat left" and both succeed
- Every oversold ticket is a person turned away at the door

**Cancellation that does not propagate**
- A cancelled event kept letting people in at check-in
- A late gateway answer can bring a cancelled ticket back to confirmed

**Wrong money figures**
- The organizer dashboard added refunds into revenue
- A price change can silently rewrite the value of past sales

**Features that only work alone**
- Purchase, check-in and cancellation each passed in isolation and failed together
- The implementer of each part declared it done without an independent check

### The Opportunity

- Overselling: seat availability is checked and reserved as one indivisible operation, proven by repeated bursts of simultaneous purchases
- Cancellation: cancelling an event settles every affected ticket, and only pending tickets ever accept a gateway answer
- Money: each ticket stores the price paid at purchase time, and revenue counts confirmed tickets only
- Integration: every dependency between features has its own acceptance criterion, verified by an evaluator that did not write the code

## 3. Target Audience

### Primary Users

**Visitor and Participant**
- Browses published events without logging in
- Creates an account with name, email and password to buy
- Needs to see each ticket's status and code

**Organizer**
- Runs small events and has a seeded account (no self-registration)
- Creates, publishes, edits and cancels own events
- Checks tickets in at the door and follows sales on a dashboard

**Partner System**
- External software that sells tickets through an API
- Authenticates with a partner key
- Needs a stable contract: fields, HTTP statuses and error codes

### Behavioral Profile

- All users expect a purchase to be answered immediately, without waiting for the gateway
- Reloading a page is enough to see a new status; no real-time updates are expected

## 4. Objectives

### Product Objectives

1. **Sell** tickets without ever exceeding event capacity
2. **Answer** every purchase without waiting for the payment gateway
3. **Keep** tickets and entry control correct after cancellation and check-in
4. **Show** each organizer accurate figures for their own events only
5. **Run** the whole product from a clean clone with one command

### Success Metrics

| Objective | Metric | Measurement condition |
|---|---|---|
| Sell | Exactly 5 accepted and 25 `sold_out` | 30 simultaneous purchases on a new 5-seat event, every round |
| Answer | Pending ticket confirmed within 5 seconds | Card ending 0001, default gateway mode |
| Keep | 100% of pending and confirmed tickets settled within 10 seconds, unchanged 45 seconds after purchase | Event cancellation with gateway answers still outstanding |
| Show | 6 of 6 dashboard figures match ticket states; 0 data of another organizer's event visible | Full evaluator flow |
| Run | 1 command to start, 1 to stop, 1 to run the gates | Clean clone on a machine with only Docker, Git and Node.js LTS |

## 5. User Stories

### F01. Foundation and Accounts
- As a participant, I want to create an account with name, email and password so that I can buy tickets
- As a user, I want to log in and log out so that only I see my tickets
- As an organizer, I want to log in with a seeded account so that I can reach the organizer area
- As a developer or evaluator, I want one command to start everything with seed data so that I can use the product without extra steps

### F02. Event Management and Storefront
- As an organizer, I want to create a draft event so that I can prepare it before selling
- As an organizer, I want each event to have its own management page so that I can operate it from one address
- As an organizer, I want to publish an event so that it appears for sale
- As an organizer, I want to edit capacity and price so that I can adjust a running sale
- As a visitor, I want to see published events so that I can decide what to buy

### F03. Ticket Purchase and Payment Gateway
- As a participant, I want to buy one ticket with a card so that I secure a seat
- As a participant, I want to see my tickets with event, status and code so that I can get in
- As the system, I want to apply the gateway answer later so that the buyer never waits for it
- As the system, I want to reserve the seat atomically so that capacity is never exceeded

### F04. Partner API
- As a partner system, I want to list events on sale so that I can offer them
- As a partner system, I want to buy a ticket for a buyer email so that I can sell Catraca seats
- As a partner system, I want to query a ticket so that I can report its status

### F05. Check-in
- As an organizer, I want to type a ticket code and get a clear message so that I know whether to let the person in
- As an organizer, I want a used ticket to be refused so that one ticket admits one person

### F06. Event Cancellation
- As an organizer, I want to cancel a published event so that it stops selling
- As a participant, I want my ticket to show refunded or cancelled so that I know its situation

### F07. Event Dashboard
- As an organizer, I want to see confirmed, pending, checked-in, available, revenue and refunded figures so that I know how my event is doing

## 6. Functionalities

### F01. Foundation and Accounts

**Provides:**
- Organizer account records: identifier, name, email (used by F02)
- Participant account records: identifier, name, email (used by F03)

**Capabilities:**
- Participant registration: name (1 to 100 characters), email (valid format, unique, case-insensitive), password (8 to 72 characters), stored hashed
- Two roles, organizer and participant. Organizers cannot be registered through the product
- Seed creates organizer A, organizer B and one participant, and can run again without error or duplicates
- Organizer area is closed to participants and visitors (R13)
- One command starts everything with seed loaded; one stops everything it started; one runs the quality gates with automated tests
- Requires only Docker, Git and Node.js LTS on Linux or macOS
- Root `AGENTS.md` with the three commands, project rules and artifact map; README with addresses, credentials and partner key

**Experience:**
- Registration form logs the participant in on success. Login and logout are available on every page
- A visitor who opens an organizer address is sent to login; a participant gets an access denied page. Neither sees any event data

**Error Handling:**
- Email already registered: "E-mail já cadastrado", no account created
- Wrong email or password: "E-mail ou senha inválidos", without saying which
- Missing or invalid field: message next to the field, nothing saved
- Seed run on an already seeded database: finishes successfully, data unchanged

### F02. Event Management and Storefront

**Consumes:**
- F01: organizer account records (identifier) to own events

**Provides:**
- Event record: identifier, owner, name, start date and time, venue, capacity, price, state (draft, published, cancelled) (used by F03, F04, F05, F06, F07)
- Management page of an event, with its own URL, where other actions and panels are placed (used by F05, F06, F07)

**Capabilities:**
- Fields: name (1 to 120 characters), start date and time (in the future, on create and edit), venue (1 to 200 characters), capacity (integer, 1 to 100,000), price in BRL (greater than zero, two decimals) (R01)
- Every event is born as draft. Only published and not cancelled events appear on the storefront and accept purchases (R02)
- Capacity can never be lower than occupied seats, which are pending plus confirmed tickets (R03, R05)
- A price change applies only to purchases made afterwards (R03)
- Cancelled events cannot be edited or published
- Each organizer lists, opens and changes only their own events, including by direct URL (R13)

**Experience:**
- Organizer area lists own events with state and a "new event" form. Saving opens the management page (R04)
- The management page offers edit and, for drafts, publish
- The storefront lists published events with name, date, venue and price; visitors see them without login

**Error Handling:**
- Past start date: "A data de início precisa estar no futuro", nothing saved
- Capacity below occupied seats: "A lotação não pode ser menor que as vagas ocupadas", nothing saved
- Invalid capacity or price: message next to the field, nothing saved
- Another organizer's event URL: "not found" page with no name, number or ticket of the event

### F03. Ticket Purchase and Payment Gateway

**Consumes:**
- F01: participant account records (identifier) to link storefront tickets
- F02: event record (identifier, capacity, price, state)

**Provides:**
- Purchase operation: event identifier, buyer (participant or email), card number; returns ticket or a refusal reason (event not available, sold out) (used by F04)
- Ticket records: identifier, code, event, buyer, sales channel (storefront, partner), status, price paid, check-in time (used by F04, F05, F06, F07)
- Occupied and available seat counts per event (used by F04, F07)

**Capabilities:**
- One ticket per purchase (R06)
- Ticket is born pending, holds a seat immediately, and the response does not wait for the gateway (R06)
- Statuses: pendente (pending), confirmado (confirmed), recusado (declined), cancelado (cancelled), estornado (refunded). Check-in is not a status
- Occupied seats = pending + confirmed; available = capacity minus occupied, and zero for a cancelled event (R05)
- Occupied seats never exceed capacity, even with simultaneous purchases, capacity edits or cancellation (R07)
- Unique code per ticket: 8 characters from digits and uppercase letters, without 0, 1, I, L, O and Z (R09)
- Price paid is copied from the event at purchase time
- Card number must have exactly 16 digits; otherwise the purchase is rejected before any ticket exists. Full card numbers are not stored
- Default simulated gateway, by card ending: 0001 approved in 2 to 5 s; 0002 declined in 2 to 5 s; 0003 approved in 30 to 40 s; 0004 declined in 30 to 40 s; any other declined in 2 to 5 s
- Approval sets confirmed; decline sets declined and frees the seat. An answer is applied only to a ticket that is still pending (R08, R11)
- Outstanding answers survive a restart of the product
- Delays may be shortened by configuration in test environments; the default follows the list above

**Experience:**
- Participant opens a published event, types the card number and confirms; the app goes to "Meus ingressos" showing the ticket as pendente
- "Meus ingressos" lists each own ticket with event, status label and code; reloading shows new statuses (R09)
- With no seats, the event page shows "Ingressos esgotados" instead of the form, and a late attempt gets the same message (R07)
- A visitor sees a link to log in instead of the form

**Error Handling:**
- Card without 16 digits: "Cartão inválido: informe 16 dígitos", no ticket created
- No seats: "Ingressos esgotados", no ticket created
- Event draft, cancelled or missing: "Evento indisponível", no ticket created
- Gateway answer for a ticket that is no longer pending: ignored, status unchanged

### F04. Partner API

**Consumes:**
- F02: event record (identifier, name, start date and time, price, state)
- F03: purchase operation; ticket records (identifier, code, event, status, check-in time); available seat counts

**Provides:**
- Partner-channel tickets: tickets bought through the API, with buyer email and no participant account (used by F07)

**Capabilities:**
- Every route requires header `X-Api-Key`; missing or invalid key returns 401 `{"error":"unauthorized"}`. IDs are strings
- `GET /api/partner/events`: 200 with published, not cancelled events, each with `id`, `name`, `startsAt` (ISO 8601 with offset), `priceCents`, `availableSeats` (R02, R05)
- `POST /api/partner/events/{eventId}/purchases` with `{"buyerEmail","cardNumber"}`: 202 `{"ticketId","code","status":"pending"}` (R06)
- Purchase errors, checked in this order after the key: 422 `invalid_request` (missing field, malformed email, card without 16 digits, unreadable body); 404 `event_not_available` (missing, draft or cancelled); 409 `sold_out` (R07)
- `GET /api/partner/tickets/{ticketId}`: 200 `{"ticketId","code","eventId","status","checkedIn"}` for tickets of any channel; 404 `{"error":"ticket_not_found"}`
- Partner tickets count for capacity, dashboard, check-in and cancellation exactly like storefront tickets

**Experience:**
- JSON requests and responses only; errors are always `{"error":"<code>"}`
- The partner key and base URL are documented in the README

**Error Handling:**
- No key or wrong key on any of the three routes: 401, nothing read or written
- Invalid body: 422, no ticket created
- Unavailable event: 404; full event: 409; no ticket created
- Unknown ticket: 404 `ticket_not_found`

### F05. Check-in

**Consumes:**
- F02: event record (identifier, owner, state); management page
- F03: ticket records (code, event, status, check-in time)

**Provides:**
- Check-in time recorded on the ticket (used by F07)

**Capabilities:**
- The organizer types a code on the management page of their own event (R10, R13)
- The first true situation defines the message (R10):
  1. Code does not exist or belongs to another event: "Ingresso inválido para este evento"
  2. Event is cancelled: "Evento cancelado"
  3. Ticket is not confirmed: "Ingresso não confirmado"
  4. Ticket already checked in: "Ingresso já utilizado"
  5. Otherwise: "Entrada liberada"
- Only "Entrada liberada" records the check-in; simultaneous attempts on one code release entry only once
- Code input ignores surrounding spaces and letter case

**Experience:**
- One field and a button; the result message appears on the same page and the field is cleared for the next code
- The field stays available on cancelled events and the list above applies

**Error Handling:**
- Empty code: "Informe o código do ingresso"
- Unknown code or another event's code: "Ingresso inválido para este evento", without revealing anything about the other event
- Another organizer's event: no check-in form and no data

### F06. Event Cancellation

**Consumes:**
- F02: event record (identifier, owner, state); management page
- F03: ticket records (event, status)

**Provides:**
- Cancelled event state and settled ticket statuses, refunded and cancelled (used by F07)

**Capabilities:**
- Only a published event can be cancelled, by its owner, and it is irreversible (R11)
- The event leaves the storefront and the partner listing, sells nothing, and cannot be edited or republished (R11)
- Within 10 seconds, confirmed tickets become refunded and pending tickets become cancelled (R11)
- Gateway answers arriving later change nothing (R11)
- A purchase simultaneous with the cancellation is either refused or settled by it; no ticket stays pending or confirmed
- Available seats become zero (R05)

**Experience:**
- "Cancelar evento" button on the management page of a published event, with a confirmation step saying it cannot be undone
- After cancelling, the page shows the event as cancelled, without edit, publish or cancel actions

**Error Handling:**
- Cancel on a draft or already cancelled event: refused, nothing changes
- Edit submitted from a page opened before the cancellation: "Evento cancelado", nothing saved
- Failure in the middle of the operation: neither the event nor any ticket changes; the organizer can retry

### F07. Event Dashboard

**Consumes:**
- F02: event record (capacity, state); management page
- F03: ticket records (status, price paid, sales channel); available seat counts
- F04: partner-channel tickets
- F05: check-in time on tickets
- F06: cancelled event state; refunded and cancelled ticket statuses

**Capabilities:**
- Six figures, counting storefront and partner sales (R12):
  - Confirmados: confirmed tickets, including checked-in ones
  - Pendentes: pending tickets
  - Check-ins: confirmed tickets that were checked in
  - Vagas disponíveis: capacity minus occupied seats; zero if cancelled (R05)
  - Receita: sum of the price paid by confirmed tickets, shown as "R$ 0,00"
  - Estornados: refunded tickets

**Experience:**
- The panel sits on the management page and is computed on each load

## 7. Out of Scope

**Environment**
- Deploy or any environment other than local

**Payments and communication**
- Real payment gateway, email and notifications

**Interface**
- Mobile app, visual design quality, real-time updates, time zone handling beyond one fixed zone

**Accounts**
- Organizer registration through the product, password recovery, account editing

**Ticketing**
- More than one ticket per purchase, seat maps, cancellation or transfer of a ticket by the participant, undoing a check-in, unpublishing or deleting an event

## 8. Dependency Graph

| # | Feature | Priority | Dependencies |
|---|---------|----------|--------------|
| F01 | Foundation and Accounts | 1 | None |
| F02 | Event Management and Storefront | 1 | F01 |
| F03 | Ticket Purchase and Payment Gateway | 1 | F01, F02 |
| F04 | Partner API | 1 | F02, F03 |
| F05 | Check-in | 1 | F02, F03 |
| F06 | Event Cancellation | 1 | F02, F03 |
| F07 | Event Dashboard | 1 | F02, F03, F04, F05, F06 |

### Foundation Features
These features set up shared project infrastructure. In a greenfield project they must be implemented sequentially before or alongside any feature that depends on them:
- **F01 Foundation and Accounts** — application scaffolding, database, authentication, seed, start/stop/gate commands and `AGENTS.md`

### Execution Waves
Features within the same wave can be built in parallel. A wave starts only after every feature in earlier waves is complete.

**Note:** Foundation features cannot run in parallel in a greenfield project even if they appear together in a wave — they share scaffolding files and must be implemented sequentially until the base is in place.

- **Wave 1**: F01
- **Wave 2**: F02
- **Wave 3**: F03
- **Wave 4**: F04, F05, F06
- **Wave 5**: F07

### Priority levels
- **1** = Essential — product does not work without it
- **2** = Important — significant value addition
- **3** = Desirable — incremental improvement

```mermaid
graph TD
  F01[Foundation] --> F02[Events]
  F01 --> F03[Purchase]
  F02 --> F03
  F02 --> F04[Partner API]
  F03 --> F04
  F02 --> F05[Check-in]
  F03 --> F05
  F02 --> F06[Cancellation]
  F03 --> F06
  F02 --> F07[Dashboard]
  F03 --> F07
  F04 --> F07
  F05 --> F07
  F06 --> F07
```

## 9. Acceptance Criteria

### F01. Foundation and Accounts
- [ ] On a clean clone, the single start command makes the product reachable with seed loaded and no other step
- [ ] The stop command leaves no product port answering and no project container running
- [ ] Starting again after stopping succeeds, the seed runs again without error and seed credentials still work
- [ ] The gate command runs automated tests and passes on main
- [ ] The product starts and runs with no real payment key
- [ ] Root `AGENTS.md` lists the start, stop and gate commands and the artifact map
- [ ] A new participant registers, logs out and logs in; a duplicate email is rejected
- [ ] A wrong password is rejected with "E-mail ou senha inválidos"
- [ ] Participants and visitors cannot open any organizer area address (R13)

### F02. Event Management and Storefront
- [ ] Creating or editing an event with a past start date is rejected; capacity below 1 or price zero or less is rejected (R01)
- [ ] A new event is a draft and is not on the storefront; after publishing it is (R02)
- [ ] With occupied seats above the new value, reducing capacity is rejected; increasing is accepted (R03)
- [ ] Each event has its own management page URL with edit and publish actions (R04)
- [ ] Organizer B neither lists organizer A's events nor sees any of their data by direct URL (R13)

### F03. Ticket Purchase and Payment Gateway
- [ ] A storefront purchase with a card ending 0001 is born pending, becomes confirmed within 5 seconds, and shows in "Meus ingressos" with event, status and code (R06, R08, R09)
- [ ] A pending ticket occupies a seat; a decline sets "recusado" and frees it (R05, R06, R08)
- [ ] The purchase response arrives before the gateway answer for a card ending 0003 or 0004 (R06)
- [ ] With no seats the storefront shows "Ingressos esgotados" (R07)
- [ ] 30 simultaneous purchase operations on a 5-seat event create exactly 5 tickets, in at least 5 consecutive rounds (R07)
- [ ] A card without 16 digits creates no ticket
- [ ] All ticket codes are unique (R09)
- [ ] A pending ticket still gets its gateway answer after the product restarts (R08)

### F04. Partner API
- [ ] The three routes return the exact fields, HTTP statuses and error codes of the contract
- [ ] Each of the three routes returns 401 `unauthorized` without key and with a wrong key
- [ ] A draft event is absent from the listing and a published one is present with correct `priceCents` and `availableSeats` (R02, R05)
- [ ] A card "123" returns 422 `invalid_request`; an unknown ticket returns 404 `ticket_not_found`
- [ ] Purchasing a draft, unknown or cancelled event returns 404 `event_not_available`; a full event returns 409 `sold_out` (R07)
- [ ] In two rounds, each on a new 5-seat event, 30 simultaneous purchases give exactly 5 responses 202 and 25 responses 409 (R07)

### F05. Check-in
- [ ] A confirmed ticket shows "Entrada liberada" once, then "Ingresso já utilizado" (R10)
- [ ] A pending or declined ticket shows "Ingresso não confirmado" (R10)
- [ ] An unknown code, or a code of another event, shows "Ingresso inválido para este evento" (R10)
- [ ] On a cancelled event, a ticket of that event shows "Evento cancelado" (R10)
- [ ] Two simultaneous check-ins of one code release entry only once

### F06. Event Cancellation
- [ ] Cancelling a published event turns confirmed tickets into refunded and pending into cancelled within 10 seconds (R11)
- [ ] After the outstanding gateway answers arrive, those statuses do not change (R11)
- [ ] The cancelled event leaves the storefront, refuses purchases, and cannot be edited, republished or cancelled again (R02, R11)
- [ ] A draft cannot be cancelled (R11)
- [ ] A cancelled event has zero available seats (R05)

### F07. Event Dashboard
- [ ] With 3 confirmed tickets bought at R$ 100,00, R$ 100,00 and R$ 150,00 the revenue is "R$ 350,00" (R03, R12)
- [ ] Declined and pending tickets add nothing to revenue (R12)
- [ ] A checked-in ticket counts in both Confirmados and Check-ins (R12)
- [ ] After cancellation with one refunded ticket the panel shows Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita "R$ 0,00", Estornados 1 (R05, R12)

### Cross-Feature Integration
- [ ] F01 → F02: an event created by seeded organizer A belongs to A, appears in A's list and not in B's (R13)
- [ ] F01 → F03: a ticket bought by a newly registered participant appears in that participant's "Meus ingressos" and in no other participant's (R09)
- [ ] F02 → F03: a purchase stores the event's current price, respects its capacity, and is refused for a draft event; a later price change does not alter the stored value (R02, R03)
- [ ] F02 → F04: an event created and published in the organizer area appears in the partner listing with the same name, start date and price (R02)
- [ ] F03 → F04: a partner purchase creates a ticket whose code and status, read through the API, follow the gateway answer, and it lowers `availableSeats` (R06, R08)
- [ ] F02 → F05: the check-in on the management page accepts codes only for that event and only for its owner (R04, R10, R13)
- [ ] F03 → F05: a ticket bought and confirmed through the purchase flow gets "Entrada liberada" with the code shown to the buyer (R09, R10)
- [ ] F02 → F06: cancelling from the management page blocks further edits of that event and removes it from the storefront (R04, R11)
- [ ] F03 → F06: a ticket pending at cancellation time stays cancelled after its gateway answer arrives (R08, R11)
- [ ] F02 → F07: the panel appears on the management page, is visible only to the owner, and reflects a capacity edit in Vagas disponíveis (R04, R12, R13)
- [ ] F03 → F07: after real purchases, all figures match the ticket statuses and prices paid (R12)
- [ ] F04 → F07: partner purchases count in the panel, can be checked in, and are refunded or cancelled by event cancellation like storefront tickets (R11, R12)
- [ ] F05 → F07: each released check-in raises Check-ins by 1; a refused one does not (R10, R12)
- [ ] F06 → F07: after cancellation the panel counts refunds as Estornados and not as Receita, the partner listing omits the event, partner purchase returns `event_not_available`, and check-in shows "Evento cancelado" (R10, R11, R12)
