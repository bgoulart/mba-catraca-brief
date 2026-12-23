import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config.js";
import { withTransaction } from "../../src/db/pool.js";
import { cancelEvent } from "../../src/domain/cancellation.js";
import { getOwnedEvent, publishEvent, updateEvent } from "../../src/domain/events.js";
import { purchaseTicket } from "../../src/domain/purchase.js";
import { getSeatCounts } from "../../src/domain/seats.js";
import { getTicket } from "../../src/domain/tickets.js";
import { processDueCharges } from "../../src/worker/gateway-worker.js";
import { createTestContext, resetDatabase, type TestContext } from "../helpers.js";
import {
  APPROVED_CARD,
  createOrganizer,
  DECLINED_CARD,
  draftEvent,
  eventInput,
  publishedEvent,
} from "../purchase-helpers.js";

const SLOW_APPROVED_CARD = "4000000000000003";

let context: TestContext;
let pool: pg.Pool;
let organizer: string;

beforeAll(async () => {
  context = await createTestContext();
  // Conexões de sobra, para as compras e o cancelamento concorrerem de fato.
  pool = new pg.Pool({ connectionString: loadConfig().databaseUrl, max: 21 });
});
beforeEach(async () => {
  await resetDatabase(context.pool);
  organizer = await createOrganizer(context.pool);
});
afterAll(async () => {
  await pool.end();
  await context.close();
});

const cancel = (eventId: string, ownerId = organizer) =>
  withTransaction(pool, (client) => cancelEvent(client, eventId, ownerId));

async function buy(eventId: string, cardNumber: string): Promise<string> {
  const result = await purchaseTicket(pool, {
    eventId,
    buyer: { email: "comprador@example.com" },
    cardNumber,
  });
  if (!result.ok) throw new Error(result.reason);
  return result.ticket.id;
}

async function settleAll(): Promise<void> {
  await pool.query("UPDATE gateway_charges SET due_at = now() WHERE processed_at IS NULL");
  await processDueCharges(pool);
}

const status = async (ticketId: string) => (await getTicket(pool, ticketId))?.status;

describe("cancelar evento (R11)", () => {
  it("estorna confirmados, cancela pendentes e mantém os recusados", async () => {
    const event = await publishedEvent(pool, organizer);
    const confirmed = await buy(event.id, APPROVED_CARD);
    const declined = await buy(event.id, DECLINED_CARD);
    await settleAll();
    const pending = await buy(event.id, SLOW_APPROVED_CARD);

    expect((await cancel(event.id)).ok).toBe(true);

    expect(await status(confirmed)).toBe("refunded");
    expect(await status(pending)).toBe("cancelled");
    expect(await status(declined)).toBe("declined");
    expect(await getSeatCounts(pool, event.id)).toEqual({ occupied: 0, available: 0 });

    // A resposta atrasada do gateway chega e é ignorada.
    await settleAll();
    expect(await status(pending)).toBe("cancelled");
    expect(await status(confirmed)).toBe("refunded");
  });

  it("recusa rascunho, segundo cancelamento e evento de outro organizador", async () => {
    const draft = await draftEvent(pool, organizer);
    expect(await cancel(draft.id)).toMatchObject({ ok: false, reason: "not_published" });
    expect((await getOwnedEvent(pool, draft.id, organizer))?.state).toBe("draft");

    const event = await publishedEvent(pool, organizer);
    expect(await cancel(event.id, "usr_outro")).toMatchObject({ reason: "not_found" });
    expect((await cancel(event.id)).ok).toBe(true);
    expect(await cancel(event.id)).toMatchObject({ ok: false, reason: "not_published" });
  });

  it("evento cancelado não se edita nem se publica de novo", async () => {
    const event = await publishedEvent(pool, organizer);
    await cancel(event.id);

    const edited = await withTransaction(pool, (client) =>
      updateEvent(client, event.id, organizer, eventInput({ name: "Outro nome" })),
    );
    expect(edited).toMatchObject({ ok: false, reason: "cancelled" });
    expect((await publishEvent(pool, event.id, organizer)).ok).toBe(false);
    expect(await getOwnedEvent(pool, event.id, organizer)).toMatchObject({
      name: event.name,
      state: "cancelled",
    });
  });

  it("compras e liquidações concorrendo não deixam pendente nem confirmado", async () => {
    const rounds = 10;
    const buyers = 16;
    for (let round = 0; round < rounds; round++) {
      const event = await publishedEvent(pool, organizer, { capacity: "50" });
      const one = () =>
        purchaseTicket(pool, {
          eventId: event.id,
          buyer: { email: "comprador@example.com" },
          cardNumber: APPROVED_CARD,
        });
      await one();
      // O cancelamento entra na fila em um ponto diferente a cada rodada.
      const before = Array.from({ length: round }, one);
      const cancelling = cancel(event.id);
      const after = Array.from({ length: buyers - round }, one);
      await Promise.all([cancelling, settleAll(), ...before, ...after]);

      const open = await pool.query(
        "SELECT status FROM tickets WHERE event_id = $1 AND status IN ('pending', 'confirmed')",
        [event.id],
      );
      expect(open.rows, `rodada ${round}`).toEqual([]);
    }
  }, 60_000);
});
