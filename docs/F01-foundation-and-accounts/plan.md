# Implementation Plan: Foundation and Accounts

**Prerequisites:**
- Docker with Compose, Git, Node.js LTS on the host
- No `.env` file required; defaults live in the compose files

### Stage 1: Scaffolding

**1. Project and containers** - Create the TypeScript project, Dockerfile and compose files described in the spec.

**2. Commands** - Write the start, stop and gate scripts so each works from a clean clone.

### Stage 2: Persistence and accounts

**3. Database layer** - Add the connection, transaction helper, migration runner, accounts migration and idempotent seed.

**4. Accounts and access** - Implement registration, login, logout, sessions and the organizer guard, with the page layout and placeholder pages.

### Stage 3: Agent and delivery docs

**5. Documentation** - Move the brief to `docs/brief.md`, write `AGENTS.md`, the `CLAUDE.md` pointer and the delivery README with commands, addresses and credentials.
