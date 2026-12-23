import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { withTransaction } from "../../src/db/pool.js";
import { seed, SEED_PASSWORD } from "../../src/db/seed.js";
import { updateEvent, type EventInput } from "../../src/domain/events.js";
import { getSeatCounts } from "../../src/domain/seats.js";
import { toLocalInput } from "../../src/domain/time.js";
import { createTestContext, resetDatabase, type TestContext } from "../helpers.js";

let context: TestContext;
let organizerA: string;
let organizerB: string;

const inDays = (days: number) => toLocalInput(new Date(Date.now() + days * 86_400_000));

const jazz: EventInput = {
  name: "Jazz no Porão",
  startsAt: inDays(30),
  venue: "Porão",
  capacity: "3",
  price: "100,00",
};

beforeAll(async () => {
  context = await createTestContext();
});
beforeEach(async () => {
  await resetDatabase(context.pool);
  await seed(context.pool);
  organizerA = await login("organizador-a@catraca.test");
  organizerB = await login("organizador-b@catraca.test");
});
afterAll(async () => {
  await context.close();
});

function post(url: string, fields: object, session?: string) {
  return context.app.inject({
    method: "POST",
    url,
    headers: { "content-type": "application/x-www-form-urlencoded" },
    payload: new URLSearchParams(fields as Record<string, string>).toString(),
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

/** Cria pelo formulário e devolve a URL da página de gestão. */
async function create(session: string, fields: EventInput = jazz): Promise<string> {
  const response = await post("/organizador/eventos/novo", fields, session);
  expect(response.statusCode).toBe(303);
  return String(response.headers.location);
}

const idOf = (url: string) => url.split("/").at(-1)!;

async function stored(id: string) {
  const result = await context.pool.query<Record<string, unknown>>(
    "SELECT name, starts_at, venue, capacity, price_cents, state FROM events WHERE id = $1",
    [id],
  );
  return result.rows[0];
}

async function countEvents(): Promise<number> {
  const result = await context.pool.query<{ total: number }>(
    "SELECT count(*)::int AS total FROM events",
  );
  return result.rows[0]!.total;
}

async function sell(eventId: string, ...statuses: string[]): Promise<void> {
  for (const [index, status] of statuses.entries()) {
    await context.pool.query(
      `INSERT INTO tickets (id, event_id, status, code, channel, buyer_email, price_cents)
       VALUES ($1, $2, $3, $4, 'partner', 'ana@example.com', 10000)`,
      [`tkt_${index}`, eventId, status, `VENDA22${index + 2}`],
    );
  }
}

describe("criar e publicar", () => {
  it("mantém o rascunho oculto até publicar (R02)", async () => {
    const url = await create(organizerA);
    expect(url).toMatch(/^\/organizador\/eventos\/evt_/);
    const page = await get(url, organizerA);
    expect(page.body).toContain("Rascunho");
    expect(page.body).toContain(`action="${url}/publicar"`);
    expect(page.body).toContain(`action="${url}/editar"`);
    expect((await get("/")).body).not.toContain("Jazz no Porão");
    expect((await get(`/eventos/${idOf(url)}`)).statusCode).toBe(404);

    const published = await post(`${url}/publicar`, {}, organizerA);
    expect(published.statusCode).toBe(303);
    expect(published.headers.location).toBe(url);
    const after = await get(url, organizerA);
    expect(after.body).toContain("Publicado");
    expect(after.body).not.toContain(`action="${url}/publicar"`);
    for (const address of ["/", `/eventos/${idOf(url)}`]) {
      const body = (await get(address)).body.replace(/\s+/g, " ");
      expect(body).toContain("Jazz no Porão");
      expect(body).toContain("Porão");
      expect(body).toContain("R$ 100,00");
    }
    expect((await post(`${url}/publicar`, {}, organizerA)).statusCode).toBe(409);
  });

  it("rejeita data passada, lotação 0 e preço 0 sem gravar (R01)", async () => {
    const past = await post(
      "/organizador/eventos/novo",
      { ...jazz, startsAt: inDays(-1) },
      organizerA,
    );
    expect(past.statusCode).toBe(422);
    expect(past.body).toContain("A data de início precisa estar no futuro");

    const numbers = await post(
      "/organizador/eventos/novo",
      { ...jazz, capacity: "0", price: "0" },
      organizerA,
    );
    expect(numbers.statusCode).toBe(422);
    expect(numbers.body).toContain("A lotação deve ser um número inteiro");
    expect(numbers.body).toContain("Informe um preço maior que zero");
    expect(await countEvents()).toBe(0);
  });

  it("escapa o que o organizador digitou", async () => {
    const url = await create(organizerA, { ...jazz, name: "<script>alert(1)</script>" });
    await post(`${url}/publicar`, {}, organizerA);
    for (const body of [(await get("/")).body, (await get(url, organizerA)).body]) {
      expect(body).not.toContain("<script>");
    }
  });
});

describe("editar", () => {
  it("salva os campos novos", async () => {
    const url = await create(organizerA);
    const response = await post(
      `${url}/editar`,
      { ...jazz, name: "Jazz na Laje", price: "150.5" },
      organizerA,
    );
    expect(response.statusCode).toBe(303);
    expect(await stored(idOf(url))).toMatchObject({ name: "Jazz na Laje", price_cents: 15050 });
  });

  it("rejeita data passada sem mudar a guardada (R01)", async () => {
    const url = await create(organizerA);
    const before = await stored(idOf(url));
    const response = await post(`${url}/editar`, { ...jazz, startsAt: inDays(-1) }, organizerA);
    expect(response.statusCode).toBe(422);
    expect(response.body).toContain("A data de início precisa estar no futuro");
    expect(await stored(idOf(url))).toEqual(before);
  });

  it("não deixa a lotação cair abaixo das vagas ocupadas (R03, R05)", async () => {
    const url = await create(organizerA);
    await sell(idOf(url), "pending", "confirmed", "declined", "cancelled", "refunded");
    expect(await getSeatCounts(context.pool, idOf(url))).toEqual({ occupied: 2, available: 1 });

    const below = await post(`${url}/editar`, { ...jazz, capacity: "1" }, organizerA);
    expect(below.statusCode).toBe(422);
    expect(below.body).toContain("A lotação não pode ser menor que as vagas ocupadas");
    expect(await stored(idOf(url))).toMatchObject({ capacity: 3 });

    for (const capacity of ["2", "5"]) {
      const accepted = await post(`${url}/editar`, { ...jazz, capacity }, organizerA);
      expect(accepted.statusCode, capacity).toBe(303);
    }
    expect(await getSeatCounts(context.pool, idOf(url))).toEqual({ occupied: 2, available: 3 });
  });

  it("espera a venda em andamento antes de reduzir a lotação (R07)", async () => {
    const url = await create(organizerA);
    const id = idOf(url);
    const owner = await context.pool.query<{ owner_id: string }>(
      "SELECT owner_id FROM events WHERE id = $1",
      [id],
    );
    const sale = await context.pool.connect();
    try {
      await sale.query("BEGIN");
      await sale.query("SELECT id FROM events WHERE id = $1 FOR UPDATE", [id]);
      await sale.query(
        `INSERT INTO tickets (id, event_id, status, code, channel, buyer_email, price_cents)
         VALUES ('tkt_a', $1, 'pending', 'VENDAAAA', 'partner', 'a@example.com', 10000),
                ('tkt_b', $1, 'pending', 'VENDABBB', 'partner', 'b@example.com', 10000)`,
        [id],
      );
      const edit = withTransaction(context.pool, (client) =>
        updateEvent(client, id, owner.rows[0]!.owner_id, { ...jazz, capacity: "1" }),
      );
      await new Promise((resolve) => setTimeout(resolve, 100));
      await sale.query("COMMIT");
      expect(await edit).toMatchObject({ ok: false, reason: "invalid" });
    } finally {
      sale.release();
    }
    expect(await stored(id)).toMatchObject({ capacity: 3 });
  });

  it("recusa editar e publicar um evento cancelado", async () => {
    const url = await create(organizerA);
    await context.pool.query("UPDATE events SET state = 'cancelled' WHERE id = $1", [idOf(url)]);
    expect(await getSeatCounts(context.pool, idOf(url))).toEqual({ occupied: 0, available: 0 });

    for (const action of ["editar", "publicar"]) {
      const response = await post(`${url}/${action}`, { ...jazz, name: "Outro" }, organizerA);
      expect(response.statusCode, action).toBe(409);
      expect(response.body, action).toContain("Evento cancelado");
      // O campo de check-in (F05) continua visível no evento cancelado.
      for (const gone of ["editar", "publicar"]) {
        expect(response.body, action).not.toContain(`action="${url}/${gone}"`);
      }
    }
    expect(await stored(idOf(url))).toMatchObject({ name: "Jazz no Porão", state: "cancelled" });
    expect((await get("/")).body).not.toContain("Jazz no Porão");
  });
});

describe("posse (R13)", () => {
  it("outro organizador não lista, não vê, não edita e não publica", async () => {
    const url = await create(organizerA);
    const before = await stored(idOf(url));

    expect((await get("/organizador", organizerA)).body).toContain("Jazz no Porão");
    expect((await get("/organizador", organizerB)).body).not.toContain("Jazz no Porão");

    const responses = [
      await get(url, organizerB),
      await post(`${url}/editar`, { ...jazz, name: "Invadido" }, organizerB),
      await post(`${url}/editar`, { ...jazz, capacity: "0" }, organizerB),
      await post(`${url}/publicar`, {}, organizerB),
    ];
    for (const response of responses) {
      expect(response.statusCode).toBe(404);
      expect(response.body).toContain("Evento não encontrado");
      expect(response.body).not.toContain("Jazz");
      expect(response.body).not.toContain("Porão");
    }
    expect(await stored(idOf(url))).toEqual(before);
    expect((await get("/organizador/eventos/evt_inexistente", organizerA)).statusCode).toBe(404);
  });
});

describe("fixture de vagas ocupadas", () => {
  it("cria um evento de A com lotação 3 e 2 vagas ocupadas, e pode rodar de novo", async () => {
    const sql = await readFile(
      new URL("../fixtures/event-with-occupied-seats.sql", import.meta.url),
      "utf8",
    );
    await context.pool.query(sql);
    await context.pool.query(sql);

    const page = await get("/organizador/eventos/evt_fixture_ocupado", organizerA);
    expect(page.statusCode).toBe(200);
    expect(await stored("evt_fixture_ocupado")).toMatchObject({ capacity: 3 });
    expect(await getSeatCounts(context.pool, "evt_fixture_ocupado")).toEqual({
      occupied: 2,
      available: 1,
    });
  });
});
