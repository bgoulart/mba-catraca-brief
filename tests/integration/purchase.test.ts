import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { purchaseTicket, type Buyer } from "../../src/domain/purchase.js";
import { getSeatCounts } from "../../src/domain/seats.js";
import { settle } from "../../src/domain/settlement.js";
import { findByCode, getTicket, listByParticipant } from "../../src/domain/tickets.js";
import { insertUser } from "../../src/domain/users.js";
import { createTestContext, resetDatabase, type TestContext } from "../helpers.js";
import {
  APPROVED_CARD,
  createOrganizer,
  draftEvent,
  publishedEvent,
} from "../purchase-helpers.js";

let context: TestContext;
let organizer: string;

const buyer: Buyer = { email: "Ana@Example.com" };

beforeAll(async () => {
  context = await createTestContext();
});
beforeEach(async () => {
  await resetDatabase(context.pool);
  organizer = await createOrganizer(context.pool);
});
afterAll(async () => {
  await context.close();
});

const buy = (eventId: string, who: Buyer = buyer, cardNumber = APPROVED_CARD) =>
  purchaseTicket(context.pool, { eventId, buyer: who, cardNumber });

async function countTickets(): Promise<number> {
  const result = await context.pool.query<{ total: number }>(
    "SELECT count(*)::int AS total FROM tickets",
  );
  return result.rows[0]!.total;
}

async function bought(eventId: string, who: Buyer = buyer) {
  const result = await buy(eventId, who);
  if (!result.ok) throw new Error(result.reason);
  return result.ticket;
}

describe("purchaseTicket", () => {
  it("cria um ingresso pendente, que ocupa vaga, e uma cobrança em aberto (R05, R06)", async () => {
    const event = await publishedEvent(context.pool, organizer);
    const ticket = await bought(event.id);

    expect(ticket).toEqual({
      id: expect.stringMatching(/^tkt_/) as string,
      code: expect.stringMatching(/^[2-9A-HJKMNP-Y]{8}$/) as string,
      eventId: event.id,
      status: "pending",
      channel: "partner",
      buyerUserId: null,
      buyerEmail: "ana@example.com",
      priceCents: 10000,
      checkedInAt: null,
    });
    expect(await getTicket(context.pool, ticket.id)).toEqual(ticket);
    expect(await findByCode(context.pool, ticket.code)).toEqual(ticket);
    expect(await getSeatCounts(context.pool, event.id)).toEqual({ occupied: 1, available: 4 });
    const charge = await context.pool.query(
      `SELECT approve, processed_at, due_at - now() BETWEEN interval '1 second'
         AND interval '4 seconds' AS in_range FROM gateway_charges WHERE ticket_id = $1`,
      [ticket.id],
    );
    expect(charge.rows).toEqual([{ approve: true, processed_at: null, in_range: true }]);
  });

  it("vincula a compra da vitrine ao participante (R09)", async () => {
    const event = await publishedEvent(context.pool, organizer);
    const participant = await insertUser(context.pool, {
      role: "participant",
      name: "Bia",
      email: "bia@example.com",
      password: "senha-de-teste",
    });
    const ticket = await bought(event.id, { userId: participant!.id });
    await bought(event.id);

    expect(ticket).toMatchObject({
      channel: "storefront",
      buyerUserId: participant!.id,
      buyerEmail: "bia@example.com",
    });
    expect(await listByParticipant(context.pool, participant!.id)).toEqual([
      { ...ticket, eventName: "Jazz no Porão" },
    ]);
  });

  it("a recusa libera a vaga (R08)", async () => {
    const event = await publishedEvent(context.pool, organizer, { capacity: "1" });
    const ticket = await bought(event.id);
    expect(await buy(event.id)).toEqual({ ok: false, reason: "sold_out" });

    await settle(context.pool, ticket.id, false);
    expect(await getSeatCounts(context.pool, event.id)).toEqual({ occupied: 0, available: 1 });
    expect(await buy(event.id)).toMatchObject({ ok: true });
  });

  it("guarda o preço do momento da compra (R03)", async () => {
    const event = await publishedEvent(context.pool, organizer);
    const first = await bought(event.id);
    await context.pool.query("UPDATE events SET price_cents = 15000 WHERE id = $1", [event.id]);
    const second = await bought(event.id);

    expect((await getTicket(context.pool, first.id))!.priceCents).toBe(10000);
    expect(second.priceCents).toBe(15000);
  });

  it("recusa rascunho, cancelado e inexistente sem gravar (R02)", async () => {
    const draft = await draftEvent(context.pool, organizer);
    const cancelled = await publishedEvent(context.pool, organizer);
    await context.pool.query("UPDATE events SET state = 'cancelled' WHERE id = $1", [cancelled.id]);

    for (const eventId of [draft.id, cancelled.id, "evt_inexistente"]) {
      expect(await buy(eventId), eventId).toEqual({ ok: false, reason: "event_not_available" });
    }
    expect(await countTickets()).toBe(0);
  });

  it("recusa cartão sem 16 dígitos antes de olhar o evento", async () => {
    const event = await publishedEvent(context.pool, organizer);
    for (const card of ["", "123", "400000000000000", "40000000000000011", "400000000000000a"]) {
      expect(await buy(event.id, buyer, card), card).toEqual({ ok: false, reason: "invalid_card" });
    }
    expect(await buy("evt_inexistente", buyer, "123")).toEqual({
      ok: false,
      reason: "invalid_card",
    });
    expect(await countTickets()).toBe(0);
  });

  it("se a cobrança não puder ser agendada, nenhum ingresso fica", async () => {
    const event = await publishedEvent(context.pool, organizer);
    const broken = { charge: () => Promise.reject(new Error("gateway fora")) };
    await expect(
      purchaseTicket(context.pool, { eventId: event.id, buyer, cardNumber: APPROVED_CARD }, broken),
    ).rejects.toThrow("gateway fora");
    expect(await countTickets()).toBe(0);
  });
});
