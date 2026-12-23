import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { withTransaction } from "../../src/db/pool.js";
import { cancelEvent } from "../../src/domain/cancellation.js";
import { checkIn } from "../../src/domain/checkin.js";
import { getDashboard } from "../../src/domain/dashboard.js";
import { updateEvent, type Event } from "../../src/domain/events.js";
import { purchaseTicket, type Ticket } from "../../src/domain/purchase.js";
import { settle } from "../../src/domain/settlement.js";
import { createTestContext, resetDatabase, type TestContext } from "../helpers.js";
import { APPROVED_CARD, createOrganizer, eventInput, publishedEvent } from "../purchase-helpers.js";

let context: TestContext;
let organizer: string;
let event: Event;

beforeAll(async () => {
  context = await createTestContext();
});
beforeEach(async () => {
  await resetDatabase(context.pool);
  organizer = await createOrganizer(context.pool);
  event = await publishedEvent(context.pool, organizer);
});
afterAll(async () => {
  await context.close();
});

/** Ingresso pendente; com `approved`, já liquidado pelo gateway. */
async function ticket(approved?: boolean): Promise<Ticket> {
  const result = await purchaseTicket(context.pool, {
    eventId: event.id,
    buyer: { email: "comprador@example.com" },
    cardNumber: APPROVED_CARD,
  });
  if (!result.ok) throw new Error(result.reason);
  if (approved !== undefined) await settle(context.pool, result.ticket.id, approved);
  return result.ticket;
}

async function changePrice(price: string): Promise<void> {
  const result = await withTransaction(context.pool, (client) =>
    updateEvent(client, event.id, organizer, eventInput({ price })),
  );
  if (!result.ok) throw new Error(result.reason);
}

describe("painel do evento (R12)", () => {
  it("é todo zero sem vendas", async () => {
    expect(await getDashboard(context.pool, event.id)).toStrictEqual({
      confirmed: 0,
      pending: 0,
      checkIns: 0,
      availableSeats: 5,
      revenueCents: 0,
      refunded: 0,
    });
  });

  it("conta cada status e soma o preço pago em cada compra", async () => {
    await ticket(true);
    await ticket(true);
    await changePrice("150,00");
    await ticket(true);
    await ticket(false);
    await ticket();

    expect(await getDashboard(context.pool, event.id)).toStrictEqual({
      confirmed: 3,
      pending: 1,
      checkIns: 0,
      availableSeats: 1,
      revenueCents: 35000,
      refunded: 0,
    });
  });

  it("conta um ingresso com check-in em Confirmados e em Check-ins", async () => {
    const admitted = await ticket(true);
    expect(await checkIn(context.pool, event.id, admitted.code)).toBe("admitted");
    expect(await checkIn(context.pool, event.id, admitted.code)).toBe("already_used");

    expect(await getDashboard(context.pool, event.id)).toMatchObject({ confirmed: 1, checkIns: 1 });
  });

  it("zera o evento cancelado e conta os estornos", async () => {
    const admitted = await ticket(true);
    await checkIn(context.pool, event.id, admitted.code);
    await ticket();
    await withTransaction(context.pool, (client) => cancelEvent(client, event.id, organizer));

    expect(await getDashboard(context.pool, event.id)).toStrictEqual({
      confirmed: 0,
      pending: 0,
      checkIns: 0,
      availableSeats: 0,
      revenueCents: 0,
      refunded: 1,
    });
  });
});
