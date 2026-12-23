import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seed, SEED_PASSWORD } from "../../src/db/seed.js";
import { processDueCharges } from "../../src/worker/gateway-worker.js";
import { createTestContext, resetDatabase, type TestContext } from "../helpers.js";
import {
  APPROVED_CARD,
  createOrganizer,
  DECLINED_CARD,
  draftEvent,
  publishedEvent,
} from "../purchase-helpers.js";

let context: TestContext;
let organizer: string;
let participant: string;

beforeAll(async () => {
  context = await createTestContext();
});
beforeEach(async () => {
  await resetDatabase(context.pool);
  await seed(context.pool);
  organizer = await createOrganizer(context.pool);
  participant = await login("participante@catraca.test", SEED_PASSWORD);
});
afterAll(async () => {
  await context.close();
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

function get(url: string, session?: string) {
  return context.app.inject({
    method: "GET",
    url,
    cookies: session ? { catraca_session: session } : {},
  });
}

async function login(email: string, password: string): Promise<string> {
  const response = await post("/entrar", { email, password });
  return response.cookies[0]!.value;
}

const buy = (eventId: string, cardNumber: string, session?: string) =>
  post(`/eventos/${eventId}/comprar`, { cardNumber }, session);

describe("comprar pela vitrine", () => {
  it("compra, mostra pendente e depois o status novo só ao comprador (R09)", async () => {
    const event = await publishedEvent(context.pool, organizer);
    expect((await get(`/eventos/${event.id}`, participant)).body).toContain('name="cardNumber"');

    const response = await buy(event.id, APPROVED_CARD, participant);
    expect(response.statusCode).toBe(303);
    expect(response.headers.location).toBe("/meus-ingressos");
    const before = (await get("/meus-ingressos", participant)).body;
    expect(before).toContain("Jazz no Porão");
    expect(before).toContain("pendente");
    expect(before).toMatch(/<code>[2-9A-HJKMNP-Y]{8}<\/code>/);

    await context.pool.query("UPDATE gateway_charges SET due_at = now()");
    await processDueCharges(context.pool);
    expect((await get("/meus-ingressos", participant)).body).toContain("confirmado");

    await post("/cadastro", { name: "Nova", email: "nova@example.com", password: "senha-nova-1" });
    const other = await login("nova@example.com", "senha-nova-1");
    expect((await get("/meus-ingressos", other)).body).not.toContain("Jazz no Porão");
  });

  it("esgota, responde à tentativa atrasada e reabre após a recusa (R07, R08)", async () => {
    const event = await publishedEvent(context.pool, organizer, { capacity: "1" });
    await buy(event.id, DECLINED_CARD, participant);

    const page = (await get(`/eventos/${event.id}`, participant)).body;
    expect(page).toContain("Ingressos esgotados");
    expect(page).not.toContain('name="cardNumber"');
    const late = await buy(event.id, APPROVED_CARD, participant);
    expect(late.statusCode).toBe(409);
    expect(late.body.match(/Ingressos esgotados/g)).toHaveLength(1);

    await context.pool.query("UPDATE gateway_charges SET due_at = now()");
    await processDueCharges(context.pool);
    expect((await get("/meus-ingressos", participant)).body).toContain("recusado");
    expect((await get(`/eventos/${event.id}`, participant)).body).toContain('name="cardNumber"');
  });

  it("mostra a mensagem de cartão inválido e de evento indisponível", async () => {
    const event = await publishedEvent(context.pool, organizer);
    const invalid = await buy(event.id, "123", participant);
    expect(invalid.statusCode).toBe(422);
    expect(invalid.body).toContain("Cartão inválido: informe 16 dígitos");

    const draft = await draftEvent(context.pool, organizer);
    const unavailable = await buy(draft.id, APPROVED_CARD, participant);
    expect(unavailable.statusCode).toBe(404);
    expect(unavailable.body).toContain("Evento indisponível");
    expect((await get("/meus-ingressos", participant)).body).toContain("ainda não tem ingressos");
  });

  it("visitante entra antes de comprar; organizador não compra", async () => {
    const event = await publishedEvent(context.pool, organizer);
    const page = (await get(`/eventos/${event.id}`)).body;
    expect(page).toContain("Entre para comprar");
    expect(page).not.toContain('name="cardNumber"');
    for (const response of [await buy(event.id, APPROVED_CARD), await get("/meus-ingressos")]) {
      expect(response.statusCode).toBe(303);
      expect(response.headers.location).toBe("/entrar");
    }

    const staff = await login("organizador-a@catraca.test", SEED_PASSWORD);
    expect((await get(`/eventos/${event.id}`, staff)).body).not.toContain('name="cardNumber"');
    expect((await buy(event.id, APPROVED_CARD, staff)).statusCode).toBe(403);
  });
});
