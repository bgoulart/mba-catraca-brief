import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { purchaseTicket } from "../../src/domain/purchase.js";
import { settle } from "../../src/domain/settlement.js";
import { getTicket } from "../../src/domain/tickets.js";
import { processDueCharges, startGatewayWorker } from "../../src/worker/gateway-worker.js";
import { createTestContext, resetDatabase, type TestContext } from "../helpers.js";
import {
  APPROVED_CARD,
  createOrganizer,
  DECLINED_CARD,
  publishedEvent,
} from "../purchase-helpers.js";

let context: TestContext;
let eventId: string;

beforeAll(async () => {
  context = await createTestContext();
});
beforeEach(async () => {
  await resetDatabase(context.pool);
  const organizer = await createOrganizer(context.pool);
  eventId = (await publishedEvent(context.pool, organizer)).id;
});
afterAll(async () => {
  await context.close();
});

async function buy(cardNumber = APPROVED_CARD): Promise<string> {
  const buyer = { email: "ana@example.com" };
  const result = await purchaseTicket(context.pool, { eventId, buyer, cardNumber });
  if (!result.ok) throw new Error(result.reason);
  return result.ticket.id;
}

const statusOf = async (ticketId: string) => (await getTicket(context.pool, ticketId))!.status;

async function makeDue(): Promise<void> {
  await context.pool.query("UPDATE gateway_charges SET due_at = now() - interval '1 second'");
}

describe("liquidação", () => {
  it("ignora ingresso que não está mais pendente (R11)", async () => {
    const ticketId = await buy();
    for (const status of ["confirmed", "declined", "cancelled", "refunded"]) {
      await context.pool.query("UPDATE tickets SET status = $2 WHERE id = $1", [ticketId, status]);
      expect(await settle(context.pool, ticketId, status !== "confirmed"), status).toBe(false);
      expect(await statusOf(ticketId), status).toBe(status);
    }
  });

  it("só processa cobrança vencida, uma única vez", async () => {
    const approved = await buy();
    const declined = await buy(DECLINED_CARD);
    expect(await processDueCharges(context.pool)).toBe(0);
    expect(await statusOf(approved)).toBe("pending");

    await makeDue();
    const counts = await Promise.all([
      processDueCharges(context.pool),
      processDueCharges(context.pool),
    ]);
    expect(counts[0] + counts[1]).toBe(2);
    expect(await statusOf(approved)).toBe("confirmed");
    expect(await statusOf(declined)).toBe("declined");
    expect(await processDueCharges(context.pool)).toBe(0);
  });

  it("um worker novo liquida o que venceu enquanto o produto estava parado (R08)", async () => {
    const ticketId = await buy();
    await makeDue();

    const errors: unknown[] = [];
    const worker = startGatewayWorker(context.pool, (error) => errors.push(error));
    await worker.stop();

    expect(errors).toEqual([]);
    expect(await statusOf(ticketId)).toBe("confirmed");
  });

  it("o worker em execução pega a cobrança que vence depois", async () => {
    const worker = startGatewayWorker(context.pool, () => {});
    try {
      const ticketId = await buy();
      await makeDue();
      await expect.poll(() => statusOf(ticketId), { timeout: 3000 }).toBe("confirmed");
    } finally {
      await worker.stop();
    }
  });
});
