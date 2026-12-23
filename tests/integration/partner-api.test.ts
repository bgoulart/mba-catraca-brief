import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { loadConfig } from "../../src/config.js";
import { settle } from "../../src/domain/settlement.js";
import { toLocalInput } from "../../src/domain/time.js";
import { createTestContext, resetDatabase, type TestContext } from "../helpers.js";
import {
  APPROVED_CARD,
  createOrganizer,
  draftEvent,
  publishedEvent,
} from "../purchase-helpers.js";

let context: TestContext;
let organizer: string;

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

const KEY = loadConfig().partnerApiKey;
const valid = { buyerEmail: "ana@example.com", cardNumber: APPROVED_CARD };

const get = (url: string) =>
  context.app.inject({ method: "GET", url: `/api/partner${url}`, headers: { "x-api-key": KEY } });

const buy = (eventId: string, payload: unknown = valid, contentType = "application/json") =>
  context.app.inject({
    method: "POST",
    url: `/api/partner/events/${eventId}/purchases`,
    headers: { "x-api-key": KEY, "content-type": contentType },
    payload: typeof payload === "string" ? payload : JSON.stringify(payload),
  });

async function countTickets(): Promise<number> {
  const result = await context.pool.query<{ total: number }>(
    "SELECT count(*)::int AS total FROM tickets",
  );
  return result.rows[0]!.total;
}

describe("API de parceiros", () => {
  it("responde 401 em todas as rotas sem a chave ou com a chave errada", async () => {
    const event = await publishedEvent(context.pool, organizer);
    const routes = [
      { method: "GET", url: "/api/partner/events" },
      { method: "POST", url: `/api/partner/events/${event.id}/purchases` },
      { method: "GET", url: "/api/partner/tickets/tkt_inexistente" },
    ] as const;

    for (const route of routes) {
      for (const headers of [{}, { "x-api-key": "errada" }]) {
        const response = await context.app.inject({
          ...route,
          headers: { ...headers, "content-type": "application/json" },
          // A chave vem antes da leitura do corpo.
          payload: route.method === "POST" ? "{" : "",
        });
        expect(response.statusCode, route.url).toBe(401);
        expect(response.json()).toEqual({ error: "unauthorized" });
      }
    }
    expect(await countTickets()).toBe(0);
  });

  it("lista só os eventos publicados, com os campos exatos, por data de início", async () => {
    const at = toLocalInput(new Date(Date.now() + 60 * 86_400_000));
    const later = await publishedEvent(context.pool, organizer, { startsAt: at, capacity: "2" });
    const sooner = await publishedEvent(context.pool, organizer, { name: "Meetup" });
    await draftEvent(context.pool, organizer);
    const cancelled = await publishedEvent(context.pool, organizer);
    await context.pool.query("UPDATE events SET state = 'cancelled' WHERE id = $1", [cancelled.id]);

    const response = await get("/events");

    expect(response.statusCode).toBe(200);
    const events = response.json<Record<string, unknown>[]>();
    expect(events.map((event) => event.id)).toEqual([sooner.id, later.id]);
    expect(events[1]).toStrictEqual({
      id: later.id,
      name: "Jazz no Porão",
      startsAt: `${at}:00-03:00`,
      priceCents: 10000,
      availableSeats: 2,
    });
  });

  it("vende, e o ingresso segue o gateway e ocupa vaga", async () => {
    const event = await publishedEvent(context.pool, organizer, { capacity: "2" });

    const purchase = await buy(event.id, { ...valid, extra: true });

    expect(purchase.statusCode).toBe(202);
    const { ticketId, code } = purchase.json<{ ticketId: string; code: string }>();
    expect(purchase.json()).toStrictEqual({ ticketId, code, status: "pending" });
    const expected = { ticketId, code, eventId: event.id, status: "pending", checkedIn: false };
    expect((await get(`/tickets/${ticketId}`)).json()).toStrictEqual(expected);

    await settle(context.pool, ticketId, true);

    const ticket = await get(`/tickets/${ticketId}`);
    expect(ticket.statusCode).toBe(200);
    expect(ticket.json()).toStrictEqual({ ...expected, status: "confirmed" });
    expect((await get("/events")).json()).toMatchObject([{ availableSeats: 1 }]);
  });

  it("responde 422 antes de olhar o evento, qualquer que seja o defeito do corpo", async () => {
    const bodies: [unknown, string?][] = [
      [{ ...valid, cardNumber: "123" }],
      [{ cardNumber: APPROVED_CARD }],
      [{ buyerEmail: valid.buyerEmail }],
      [{ ...valid, buyerEmail: "ana" }],
      [{ ...valid, buyerEmail: "a\0@example.com" }],
      [{ ...valid, cardNumber: Number(APPROVED_CARD) }],
      ["{"],
      [""],
      ["null"],
      [`buyerEmail=ana%40example.com&cardNumber=${APPROVED_CARD}`, "application/x-www-form-urlencoded"],
      [JSON.stringify(valid), "text/plain"],
    ];
    for (const [body, contentType] of bodies) {
      const response = await buy("evt_inexistente", body, contentType);
      expect(response.statusCode, JSON.stringify(body)).toBe(422);
      expect(response.json()).toEqual({ error: "invalid_request" });
    }
    expect(await countTickets()).toBe(0);
  });

  it("recusa rascunho, cancelado e desconhecido com 404, e lotado com 409", async () => {
    const draft = await draftEvent(context.pool, organizer);
    const cancelled = await publishedEvent(context.pool, organizer);
    await context.pool.query("UPDATE events SET state = 'cancelled' WHERE id = $1", [cancelled.id]);
    for (const eventId of [draft.id, cancelled.id, "evt_inexistente", "evt_%00"]) {
      const response = await buy(eventId);
      expect(response.statusCode, eventId).toBe(404);
      expect(response.json()).toEqual({ error: "event_not_available" });
    }

    const full = await publishedEvent(context.pool, organizer, { capacity: "1" });
    await buy(full.id);
    const response = await buy(full.id);
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ error: "sold_out" });
  });

  it("responde 404 para um ingresso desconhecido", async () => {
    const response = await get("/tickets/tkt_inexistente");
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: "ticket_not_found" });
  });

  it("30 requisições paralelas em 5 lugares dão 5 respostas 202 e 25 respostas 409", async () => {
    // Uma conexão por requisição, para as transações disputarem de fato o mesmo evento.
    const pool = new pg.Pool({ connectionString: loadConfig().databaseUrl, max: 30 });
    const app = await buildApp({ pool });
    try {
      for (let round = 0; round < 2; round++) {
        const event = await publishedEvent(context.pool, organizer, { capacity: "5" });
        const responses = await Promise.all(
          Array.from({ length: 30 }, () =>
            app.inject({
              method: "POST",
              url: `/api/partner/events/${event.id}/purchases`,
              headers: { "x-api-key": KEY },
              payload: valid,
            }),
          ),
        );
        const statuses = responses.map((response) => response.statusCode).sort();
        expect(statuses).toEqual([...Array<number>(5).fill(202), ...Array<number>(25).fill(409)]);
      }
    } finally {
      await app.close();
      await pool.end();
    }
  }, 60_000);
});
