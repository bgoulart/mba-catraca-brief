import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { loadConfig } from "../../src/config.js";
import { migrate } from "../../src/db/migrate.js";
import { seed, SEED_PASSWORD } from "../../src/db/seed.js";
import { toLocalInput } from "../../src/domain/time.js";
import { startGatewayWorker, type GatewayWorker } from "../../src/worker/gateway-worker.js";
import { resetDatabase } from "../helpers.js";

// O fluxo do avaliador de docs/brief.md, passos 2 a 16, por HTTP contra o app
// escutando numa porta, com o worker do gateway. Os passos são encadeados: cada
// um parte do estado deixado pelo anterior.

/** Os prazos do gateway, e as esperas do fluxo, ficam dez vezes menores. */
const SCALE = 0.1;
const seconds = (total: number) => total * 1000 * SCALE;

const config = loadConfig();
const KEY = config.partnerApiKey;

let pool: pg.Pool;
let app: Awaited<ReturnType<typeof buildApp>>;
let worker: GatewayWorker;
let base: string;
let previousScale: string | undefined;
const workerErrors: unknown[] = [];

beforeAll(async () => {
  previousScale = process.env.GATEWAY_DELAY_SCALE;
  process.env.GATEWAY_DELAY_SCALE = String(SCALE);
  // Conexões de sobra para a rajada disputar de fato o mesmo evento.
  pool = new pg.Pool({ connectionString: config.databaseUrl, max: 35 });
  await migrate(pool);
  await resetDatabase(pool);
  await seed(pool);
  app = await buildApp({ pool });
  base = await app.listen({ host: "127.0.0.1", port: 0 });
  worker = startGatewayWorker(pool, (error) => workerErrors.push(error));
});

afterAll(async () => {
  await worker.stop();
  await app.close();
  await pool.end();
  if (previousScale === undefined) delete process.env.GATEWAY_DELAY_SCALE;
  else process.env.GATEWAY_DELAY_SCALE = previousScale;
});

interface Page {
  status: number;
  body: string;
  location: string;
}

/** Um navegador mínimo: guarda o cookie de sessão e não segue redirecionamentos. */
function browser() {
  let cookie = "";
  async function send(path: string, form?: Record<string, string>): Promise<Page> {
    const response = await fetch(`${base}${path}`, {
      method: form ? "POST" : "GET",
      headers: cookie ? { cookie } : {},
      body: form && new URLSearchParams(form),
      redirect: "manual",
    });
    const session = response.headers.getSetCookie()[0];
    if (session) cookie = session.split(";")[0]!;
    return {
      status: response.status,
      body: await response.text(),
      location: response.headers.get("location") ?? "",
    };
  }
  return {
    get: (path: string) => send(path),
    post: (path: string, form: Record<string, string> = {}) => send(path, form),
  };
}

type Browser = ReturnType<typeof browser>;

async function signIn(email: string): Promise<Browser> {
  const session = browser();
  expect((await session.post("/entrar", { email, password: SEED_PASSWORD })).status).toBe(303);
  return session;
}

async function partner(path: string, payload?: unknown, key: string | null = KEY) {
  const response = await fetch(`${base}/api/partner${path}`, {
    method: payload === undefined ? "GET" : "POST",
    headers: {
      ...(key === null ? {} : { "x-api-key": key }),
      ...(payload === undefined ? {} : { "content-type": "application/json" }),
    },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  return { status: response.status, json: await response.json() };
}

const card = (ending: string) => `400000000000${ending}`;

const buy = (eventId: string, ending: string, buyerEmail = "t2@example.com") =>
  partner(`/events/${eventId}/purchases`, { buyerEmail, cardNumber: card(ending) });

interface Purchase {
  ticketId: string;
  code: string;
}

async function accepted(eventId: string, ending: string): Promise<Purchase> {
  const response = await buy(eventId, ending);
  expect(response.status).toBe(202);
  expect(response.json).toMatchObject({ status: "pending" });
  return response.json as Purchase;
}

async function ticketStatus(ticketId: string): Promise<string> {
  return ((await partner(`/tickets/${ticketId}`)).json as { status: string }).status;
}

/** Espera até o prazo do brief (na escala do teste), com folga para a máquina. */
async function waitForStatus(ticketId: string, status: string, deadline: number): Promise<void> {
  await expect
    .poll(() => ticketStatus(ticketId), { timeout: seconds(deadline) + 2000, interval: 50 })
    .toBe(status);
}

const onSale = async () =>
  (await partner("/events")).json as { id: string; name: string; availableSeats: number }[];

const listed = async (eventId: string) => (await onSale()).find((event) => event.id === eventId);

const DAY = 86_400_000;

function eventForm(name: string, capacity: string, price: string, days = 30) {
  return {
    name,
    capacity,
    price,
    venue: "Porão",
    startsAt: toLocalInput(new Date(Date.now() + days * DAY)),
  };
}

/** Cria como o organizador e devolve o endereço da página de gestão. */
async function create(organizer: Browser, name: string, capacity: string, price: string) {
  const response = await organizer.post("/organizador/eventos/novo", eventForm(name, capacity, price));
  expect(response.status).toBe(303);
  return response.location;
}

async function createPublished(organizer: Browser, name: string, capacity: string, price: string) {
  const page = await create(organizer, name, capacity, price);
  expect((await organizer.post(`${page}/publicar`)).status).toBe(303);
  return { page, id: page.split("/").at(-1)! };
}

/** Os seis números, lidos da seção do painel na página de gestão. */
async function dashboard(organizer: Browser, page: string): Promise<Record<string, string>> {
  const { body } = await organizer.get(page);
  const section = body.slice(body.indexOf("<h2>Painel</h2>")).split("</section>")[0]!;
  return Object.fromEntries(
    [...section.matchAll(/<dt>(.*?)<\/dt>\s*<dd>(.*?)<\/dd>/g)].map((match) => [
      match[1]!,
      // O `Intl` separa o símbolo da moeda com um espaço não separável.
      match[2]!.replace(/\s/g, " "),
    ]),
  );
}

const panel = (
  confirmed: number,
  pending: number,
  checkIns: number,
  available: number,
  revenue: string,
  refunded: number,
) => ({
  Confirmados: String(confirmed),
  Pendentes: String(pending),
  "Check-ins": String(checkIns),
  "Vagas disponíveis": String(available),
  Receita: revenue,
  Estornados: String(refunded),
});

/** Passo 15: 30 compras simultâneas em 5 lugares. */
async function burst(organizer: Browser, name: string): Promise<void> {
  const event = await createPublished(organizer, name, "5", "10,00");
  const statuses = await Promise.all(
    Array.from({ length: 30 }, async (_, i) => {
      const response = await buy(event.id, "0001", `carga${i}@example.com`);
      return response.status;
    }),
  );
  expect(statuses.filter((status) => status === 202)).toHaveLength(5);
  expect(statuses.filter((status) => status === 409)).toHaveLength(25);
  await expect
    .poll(() => dashboard(organizer, event.page), { timeout: seconds(10) + 2000, interval: 100 })
    .toEqual(panel(5, 0, 0, 0, "R$ 50,00", 0));
}

describe("fluxo do avaliador (docs/brief.md, passos 2 a 16)", () => {
  it("passa de ponta a ponta", { timeout: 60_000 }, async () => {
    const visitor = browser();
    const organizerA = await signIn("organizador-a@catraca.test");
    const organizerB = await signIn("organizador-b@catraca.test");

    // 2. Rascunho fica fora da vitrine e da API.
    const e1Page = await create(organizerA, "Evento E1", "2", "100,00");
    const e1 = e1Page.split("/").at(-1)!;
    expect((await visitor.get("/")).body).not.toContain("Evento E1");
    expect(await listed(e1)).toBeUndefined();

    // 3. Data no passado é rejeitada.
    const past = await organizerA.post(
      "/organizador/eventos/novo",
      eventForm("Evento de ontem", "2", "100,00", -1),
    );
    expect(past.status).toBe(422);
    expect(past.body).toContain("A data de início precisa estar no futuro");

    // 4. Publicado aparece.
    expect((await organizerA.post(`${e1Page}/publicar`)).status).toBe(303);
    expect((await visitor.get("/")).body).toContain("Evento E1");
    expect(await listed(e1)).toMatchObject({ availableSeats: 2, priceCents: 10000 });

    // 5. Participante novo compra pela vitrine.
    const buyer = browser();
    const registration = await buyer.post("/cadastro", {
      name: "Nova Participante",
      email: "nova@example.com",
      password: SEED_PASSWORD,
    });
    expect(registration.status).toBe(303);
    const purchase = await buyer.post(`/eventos/${e1}/comprar`, { cardNumber: card("0001") });
    expect(purchase.location).toBe("/meus-ingressos");
    const mine = (await buyer.get("/meus-ingressos")).body;
    expect(mine).toContain("pendente");
    const c1 = /<code>(\w+)<\/code>/.exec(mine)![1]!;
    await expect
      .poll(async () => (await buyer.get("/meus-ingressos")).body, {
        timeout: seconds(5) + 2000,
        interval: 50,
      })
      .toContain("confirmado");

    // 6 e 7. A compra pendente ocupa a última vaga.
    const t2BoughtAt = Date.now();
    const t2 = await accepted(e1, "0004");
    expect(await listed(e1)).toMatchObject({ availableSeats: 0 });
    expect(await buy(e1, "0001")).toEqual({ status: 409, json: { error: "sold_out" } });
    expect((await buyer.get(`/eventos/${e1}`)).body).toContain("Ingressos esgotados");

    // 8. A recusa libera a vaga.
    await sleep(t2BoughtAt + seconds(45) - Date.now());
    expect(await ticketStatus(t2.ticketId)).toBe("declined");
    expect(await listed(e1)).toMatchObject({ availableSeats: 1 });
    const t3 = await accepted(e1, "0001");
    await waitForStatus(t3.ticketId, "confirmed", 5);

    // 9. Lotação e preço; a receita usa o preço de cada compra.
    const edit = (capacity: string, price: string) =>
      organizerA.post(`${e1Page}/editar`, eventForm("Evento E1", capacity, price));
    const reduced = await edit("1", "100,00");
    expect(reduced.status).toBe(422);
    expect(reduced.body).toContain("A lotação não pode ser menor que as vagas ocupadas");
    expect((await edit("3", "150,00")).status).toBe(303);
    const t4 = await accepted(e1, "0001");
    await waitForStatus(t4.ticketId, "confirmed", 5);
    expect(await dashboard(organizerA, e1Page)).toEqual(panel(3, 0, 0, 0, "R$ 350,00", 0));

    // 10. Check-in.
    const checkIn = async (page: string, code: string) =>
      (await organizerA.post(`${page}/checkin`, { code })).body;
    expect(await checkIn(e1Page, c1)).toContain("Entrada liberada");
    expect(await checkIn(e1Page, c1)).toContain("Ingresso já utilizado");
    expect(await checkIn(e1Page, t2.code)).toContain("Ingresso não confirmado");
    expect(await checkIn(e1Page, "ZZZZZZZZ")).toContain("Ingresso inválido para este evento");
    expect(await dashboard(organizerA, e1Page)).toEqual(panel(3, 0, 1, 0, "R$ 350,00", 0));

    // 11. Só o dono vê o evento.
    expect((await organizerB.get("/organizador")).body).not.toContain("Evento E1");
    const e2 = await createPublished(organizerB, "Evento E2", "1", "20,00");
    const t = await accepted(e2.id, "0001");
    const participant = await signIn("participante@catraca.test");
    for (const outsider of [organizerB, participant, visitor]) {
      const { body } = await outsider.get(e1Page);
      for (const data of ["Evento E1", "Painel", "Receita", c1]) expect(body).not.toContain(data);
    }
    expect(await checkIn(e1Page, t.code)).toContain("Ingresso inválido para este evento");

    // 12. Cancelar com uma resposta do gateway em aberto.
    const e3 = await createPublished(organizerA, "Evento E3", "5", "50,00");
    const t5BoughtAt = Date.now();
    const t5 = await accepted(e3.id, "0003");
    const t6 = await accepted(e3.id, "0001");
    await waitForStatus(t6.ticketId, "confirmed", 5);
    expect((await organizerA.post(`${e3.page}/cancelar`)).status).toBe(303);

    // 13. O cancelado sai de tudo e não se edita.
    expect((await visitor.get("/")).body).not.toContain("Evento E3");
    expect(await listed(e3.id)).toBeUndefined();
    expect(await buy(e3.id, "0001")).toEqual({
      status: 404,
      json: { error: "event_not_available" },
    });
    await waitForStatus(t6.ticketId, "refunded", 10);
    await waitForStatus(t5.ticketId, "cancelled", 10);
    expect((await organizerA.get(e3.page)).body).not.toContain("Salvar alterações");
    const late = await organizerA.post(`${e3.page}/editar`, eventForm("Outro", "5", "50,00"));
    expect(late.status).toBe(409);

    // 14. A resposta atrasada não muda nada.
    await sleep(t5BoughtAt + seconds(45) - Date.now());
    const unprocessed = await pool.query(
      "SELECT 1 FROM gateway_charges WHERE ticket_id = $1 AND processed_at IS NULL",
      [t5.ticketId],
    );
    expect(unprocessed.rowCount).toBe(0);
    expect(await ticketStatus(t5.ticketId)).toBe("cancelled");
    expect(await checkIn(e3.page, t6.code)).toContain("Evento cancelado");
    expect(await dashboard(organizerA, e3.page)).toEqual(panel(0, 0, 0, 0, "R$ 0,00", 1));

    // 15. Rajada, em dois eventos novos.
    await burst(organizerA, "Evento E4");
    await burst(organizerA, "Evento E5");

    // 16. Contrato de erros da API.
    for (const key of [null, "errada"]) {
      for (const [path, payload] of [
        ["/events"],
        [`/events/${e1}/purchases`, {}],
        [`/tickets/${t2.ticketId}`],
      ] as const) {
        expect(await partner(path, payload, key)).toEqual({
          status: 401,
          json: { error: "unauthorized" },
        });
      }
    }
    expect(
      await partner(`/events/${e1}/purchases`, { buyerEmail: "a@example.com", cardNumber: "123" }),
    ).toEqual({ status: 422, json: { error: "invalid_request" } });
    expect(await partner("/tickets/tkt_inexistente")).toEqual({
      status: 404,
      json: { error: "ticket_not_found" },
    });

    expect(workerErrors).toEqual([]);
  });
});
