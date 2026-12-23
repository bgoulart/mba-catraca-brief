# Implementation Plan: Ticket Purchase and Payment Gateway

**Prerequisites:**
- F01 and F02 delivered

### Stage 1: Sale

**1. Schema** - Add the purchases migration.

**2. Purchase operation** - Implement the locked, transactional purchase shared by both channels, with ticket queries.

### Stage 2: Payment

**3. Simulated gateway and settlement** - Implement card-based outcomes and the conditional settlement.

**4. Worker** - Process due charges continuously and after restarts.

### Stage 3: Pages

**5. Storefront and tickets** - Add the purchase form, sold-out state and "Meus ingressos".
