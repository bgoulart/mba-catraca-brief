import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seed, SEED_PASSWORD } from "../../src/db/seed.js";
import { createTestContext, resetDatabase, type TestContext } from "../helpers.js";
import { APPROVED_CARD, draftEvent, eventInput, publishedEvent } from "../purchase-helpers.js";

let context: TestContext;
let owner: string;
let ownerId: string;
let participant: string;

beforeAll(async () => {
  context = await createTestContext();
});
beforeEach(async () => {
  await resetDatabase(context.pool);
  await seed(context.pool);
  const user = await context.pool.query<{ id: string }>(
    "SELECT id FROM users WHERE email = 'organizador-a@catraca.test'",
  );
  ownerId = user.rows[0]!.id;
  owner = await login("organizador-a@catraca.test");
  participant = await login("participante@catraca.test");
});
afterAll(async () => {
  await context.close();
});

function post(url: string, fields: Record<string, string> = {}, session?: string) {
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

async function login(email: string): Promise<string> {
  const response = await post("/entrar", { email, password: SEED_PASSWORD });
  return response.cookies[0]!.value;
}

describe("cancelar pela página de gestão", () => {
  it("confirma, cancela, tira da vitrine e bloqueia novas ações (R02, R11)", async () => {
    const event = await publishedEvent(context.pool, ownerId);
    const base = `/organizador/eventos/${event.id}`;
    await post(`/eventos/${event.id}/comprar`, { cardNumber: APPROVED_CARD }, participant);

    expect((await get(base, owner)).body).toContain("Cancelar evento");
    const confirmation = await get(`${base}/cancelar`, owner);
    expect(confirmation.statusCode).toBe(200);
    expect(confirmation.body).toContain("Confirmar cancelamento");

    const response = await post(`${base}/cancelar`, {}, owner);
    expect(response.statusCode).toBe(303);
    expect(response.headers.location).toBe(base);

    const page = (await get(base, owner)).body;
    expect(page).toContain("Cancelado");
    for (const action of ["Salvar alterações", "Publicar", "Cancelar evento"]) {
      expect(page).not.toContain(action);
    }
    expect((await get("/meus-ingressos", participant)).body).toContain("cancelado");
    expect((await get("/")).body).not.toContain(event.name);

    const late = await post(
      `/eventos/${event.id}/comprar`,
      { cardNumber: APPROVED_CARD },
      participant,
    );
    expect(late.body).toContain("Evento indisponível");
    const tickets = await context.pool.query("SELECT 1 FROM tickets");
    expect(tickets.rowCount).toBe(1);

    for (const refused of [
      await post(`${base}/editar`, { ...eventInput({ name: "Outro" }) }, owner),
      await post(`${base}/publicar`, {}, owner),
      await post(`${base}/cancelar`, {}, owner),
      await get(`${base}/cancelar`, owner),
    ]) {
      expect(refused.statusCode).toBe(409);
      expect(refused.body).toContain("Evento cancelado");
    }
    expect((await get(base, owner)).body).not.toContain("Outro");
  });

  it("não oferece nem aceita cancelar um rascunho", async () => {
    const event = await draftEvent(context.pool, ownerId);
    const base = `/organizador/eventos/${event.id}`;
    expect((await get(base, owner)).body).not.toContain("Cancelar evento");
    expect((await post(`${base}/cancelar`, {}, owner)).statusCode).toBe(409);
    expect((await get(base, owner)).body).toContain("Rascunho");
  });

  it("responde 404 a outro organizador (R13)", async () => {
    const event = await publishedEvent(context.pool, ownerId);
    const url = `/organizador/eventos/${event.id}/cancelar`;
    const other = await login("organizador-b@catraca.test");
    expect((await get(url, other)).statusCode).toBe(404);
    expect((await post(url, {}, other)).statusCode).toBe(404);
    expect((await get("/")).body).toContain(event.name);
  });
});
