import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config.js";
import { withTransaction } from "../../src/db/pool.js";
import { updateEvent } from "../../src/domain/events.js";
import { purchaseTicket } from "../../src/domain/purchase.js";
import { getSeatCounts } from "../../src/domain/seats.js";
import { createTestContext, resetDatabase, type TestContext } from "../helpers.js";
import {
  APPROVED_CARD,
  createOrganizer,
  eventInput,
  publishedEvent,
} from "../purchase-helpers.js";

const BUYERS = 30;
const ROUNDS = 10;

let context: TestContext;
let pool: pg.Pool;
let organizer: string;

beforeAll(async () => {
  context = await createTestContext();
  await resetDatabase(context.pool);
  organizer = await createOrganizer(context.pool);
  // Uma conexão por comprador, para as 30 transações rodarem de fato ao mesmo tempo.
  pool = new pg.Pool({ connectionString: loadConfig().databaseUrl, max: BUYERS + 1 });
});
afterAll(async () => {
  await pool.end();
  await context.close();
});

const buy = (eventId: string, index: number) =>
  purchaseTicket(pool, {
    eventId,
    buyer: { email: `comprador${index}@example.com` },
    cardNumber: APPROVED_CARD,
  });

async function codes(eventId: string): Promise<string[]> {
  const result = await pool.query<{ code: string }>(
    "SELECT code FROM tickets WHERE event_id = $1",
    [eventId],
  );
  return result.rows.map((row) => row.code);
}

describe("lotação sob concorrência (R07)", () => {
  it(`30 compras simultâneas em 5 lugares vendem exatamente 5, em ${ROUNDS} rodadas`, async () => {
    const all: string[] = [];
    for (let round = 0; round < ROUNDS; round++) {
      const event = await publishedEvent(pool, organizer, { capacity: "5" });
      const results = await Promise.all(
        Array.from({ length: BUYERS }, (_, index) => buy(event.id, index)),
      );

      expect(results.filter((result) => result.ok)).toHaveLength(5);
      expect(results.filter((result) => !result.ok && result.reason === "sold_out")).toHaveLength(
        BUYERS - 5,
      );
      const sold = await codes(event.id);
      expect(sold, `rodada ${round}`).toHaveLength(5);
      all.push(...sold);
    }
    expect(new Set(all).size).toBe(ROUNDS * 5);
  }, 60_000);

  it("compras concorrendo com a redução da lotação nunca vendem a mais (R03)", async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const event = await publishedEvent(pool, organizer, { capacity: "20" });
      const reduce = () =>
        withTransaction(pool, (client) =>
          updateEvent(client, event.id, organizer, eventInput({ capacity: "3" })),
        );
      // A edição entra na fila em um ponto diferente a cada rodada.
      const before = Array.from({ length: round }, (_, index) => buy(event.id, index));
      const edit = reduce();
      const after = Array.from({ length: BUYERS - round }, (_, index) => buy(event.id, index));
      const [edited] = await Promise.all([edit, Promise.all([...before, ...after])]);

      const { occupied } = await getSeatCounts(pool, event.id);
      const capacity = edited.ok ? 3 : 20;
      expect(occupied, `rodada ${round}`).toBe(capacity);
    }
  }, 60_000);
});
