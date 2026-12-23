import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seed, SEED_PASSWORD } from "../../src/db/seed.js";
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

function post(url: string, fields: Record<string, string>, session?: string) {
  return context.app.inject({
    method: "POST",
    url,
    headers: { "content-type": "application/x-www-form-urlencoded" },
    payload: new URLSearchParams(fields).toString(),
    cookies: session ? { catraca_session: session } : {},
  });
}

async function login(email: string, password = SEED_PASSWORD): Promise<string> {
  const response = await post("/entrar", { email, password });
  return response.cookies[0]!.value;
}

const submit = (eventId: string, code: string, session?: string) =>
  post(`/organizador/eventos/${eventId}/checkin`, { code }, session);

/** Carrega a fixture dos pré-requisitos do contrato, com eventos do organizador A. */
async function loadFixture(): Promise<string> {
  const file = new URL("../fixtures/checkin-events.sql", import.meta.url);
  await context.pool.query(await readFile(file, "utf8"));
  return login("organizador-a@catraca.test");
}

describe("check-in na página de gestão", () => {
  const E1 = "evt_fixture_checkin_e1";

  it("oferece o campo e mostra cada mensagem", async () => {
    const owner = await loadFixture();
    const page = await context.app.inject({
      url: `/organizador/eventos/${E1}`,
      cookies: { catraca_session: owner },
    });
    expect(page.body).toContain(`action="/organizador/eventos/${E1}/checkin"`);
    expect(page.body).toContain('name="code"');

    for (const [code, message] of [
      ["", "Informe o código do ingresso"],
      ["ZZZZZZZZ", "Ingresso inválido para este evento"],
      ["CKBCNF22", "Ingresso inválido para este evento"],
      ["CKAPEN22", "Ingresso não confirmado"],
      ["CKADEC22", "Ingresso não confirmado"],
      ["CKACNF22", "Entrada liberada"],
      [" ckacnf22 ", "Ingresso já utilizado"],
    ] as const) {
      const response = await submit(E1, code, owner);
      expect(response.statusCode).toBe(200);
      expect(response.body).toContain(message);
    }

    const cancelled = await submit("evt_fixture_checkin_cancelado", "CKCCNF22", owner);
    expect(cancelled.body).toMatch(/role="alert">Evento cancelado</);
  });

  it("a fixture volta ao estado inicial quando roda de novo", async () => {
    const owner = await loadFixture();
    await submit(E1, "CKACNF22", owner);
    await loadFixture();
    expect((await submit(E1, "CKACNF22", owner)).body).toContain("Entrada liberada");
  });

  it("10 envios simultâneos liberam a entrada uma vez", async () => {
    const owner = await loadFixture();
    const bodies = await Promise.all(
      Array.from({ length: 10 }, async () => (await submit(E1, "CKASMT22", owner)).body),
    );
    expect(bodies.filter((body) => body.includes("Entrada liberada"))).toHaveLength(1);
    expect(bodies.filter((body) => body.includes("Ingresso já utilizado"))).toHaveLength(9);
  });

  it("quem não é o dono não faz check-in (R13)", async () => {
    await loadFixture();
    const other = await submit(E1, "CKACNF22", await login("organizador-b@catraca.test"));
    expect(other.statusCode).toBe(404);
    expect(other.body).not.toContain("Check-in E1");

    const participant = await login("participante@catraca.test");
    expect((await submit(E1, "CKACNF22", participant)).statusCode).toBe(403);
    expect((await submit(E1, "CKACNF22")).headers.location).toBe("/entrar");
    expect((await getTicket(context.pool, "tkt_fixture_e1_confirmado"))!.checkedInAt).toBeNull();
  });
});
