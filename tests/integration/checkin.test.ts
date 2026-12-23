import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seed } from "../../src/db/seed.js";
import { checkIn } from "../../src/domain/checkin.js";
import type { Event } from "../../src/domain/events.js";
import { purchaseTicket, type Ticket } from "../../src/domain/purchase.js";
import { settle } from "../../src/domain/settlement.js";
import { getTicket } from "../../src/domain/tickets.js";
import { createTestContext, resetDatabase, type TestContext } from "../helpers.js";
import { APPROVED_CARD, createOrganizer, publishedEvent } from "../purchase-helpers.js";

let context: TestContext;
let organizer: string;
let event: Event;

beforeAll(async () => {
  context = await createTestContext();
});
beforeEach(async () => {
  await resetDatabase(context.pool);
  await seed(context.pool);
  organizer = await createOrganizer(context.pool);
  event = await publishedEvent(context.pool, organizer);
});
afterAll(async () => {
  await context.close();
});

/** Ingresso pendente; com `approved`, já liquidado pelo gateway. */
async function ticketFor(eventId: string, approved?: boolean): Promise<Ticket> {
  const result = await purchaseTicket(context.pool, {
    eventId,
    buyer: { email: "comprador@example.com" },
    cardNumber: APPROVED_CARD,
  });
  if (!result.ok) throw new Error(result.reason);
  if (approved !== undefined) await settle(context.pool, result.ticket.id, approved);
  return result.ticket;
}

async function checkedInAt(ticket: Ticket): Promise<Date | null> {
  return (await getTicket(context.pool, ticket.id))!.checkedInAt;
}

const cancel = (eventId: string) =>
  context.pool.query("UPDATE events SET state = 'cancelled' WHERE id = $1", [eventId]);

describe("regra do check-in (R10)", () => {
  it("libera uma vez, aceitando minúsculas e espaços nas pontas", async () => {
    const ticket = await ticketFor(event.id, true);
    expect(await checkIn(context.pool, event.id, ticket.code)).toBe("admitted");
    const at = await checkedInAt(ticket);
    expect(at).toBeInstanceOf(Date);

    const typed = `  ${ticket.code.toLowerCase()} `;
    expect(await checkIn(context.pool, event.id, typed)).toBe("already_used");
    expect(await checkedInAt(ticket)).toEqual(at);
  });

  it("pede o código quando vem vazio", async () => {
    expect(await checkIn(context.pool, event.id, "   ")).toBe("missing_code");
  });

  it("recusa código desconhecido ou de outro evento, sem marcar o ingresso", async () => {
    const other = await publishedEvent(context.pool, organizer);
    const ticket = await ticketFor(other.id, true);
    expect(await checkIn(context.pool, event.id, "ZZZZZZZZ")).toBe("invalid");
    expect(await checkIn(context.pool, event.id, ticket.code)).toBe("invalid");
    expect(await checkedInAt(ticket)).toBeNull();
  });

  it("recusa ingresso pendente ou recusado", async () => {
    for (const ticket of [await ticketFor(event.id), await ticketFor(event.id, false)]) {
      expect(await checkIn(context.pool, event.id, ticket.code)).toBe("not_confirmed");
      expect(await checkedInAt(ticket)).toBeNull();
    }
  });

  it("evento cancelado vem antes do status e do uso; código inválido vem antes dele", async () => {
    const used = await ticketFor(event.id, true);
    await checkIn(context.pool, event.id, used.code);
    const tickets = [used, await ticketFor(event.id, true), await ticketFor(event.id)];
    await cancel(event.id);

    for (const ticket of tickets) {
      expect(await checkIn(context.pool, event.id, ticket.code)).toBe("event_cancelled");
    }
    expect(await checkedInAt(tickets[1]!)).toBeNull();
    expect(await checkIn(context.pool, event.id, "ZZZZZZZZ")).toBe("invalid");
  });

  it("libera uma só vez entre 10 check-ins simultâneos", async () => {
    const ticket = await ticketFor(event.id, true);
    const results = await Promise.all(
      Array.from({ length: 10 }, () => checkIn(context.pool, event.id, ticket.code)),
    );
    expect(results.filter((result) => result === "admitted")).toHaveLength(1);
    expect(results.filter((result) => result === "already_used")).toHaveLength(9);
  });
});
