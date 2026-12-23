import type { LightMyRequestResponse } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seed, SEED_PASSWORD } from "../../src/db/seed.js";
import { createTestContext, resetDatabase, type TestContext } from "../helpers.js";

let context: TestContext;

beforeAll(async () => {
  context = await createTestContext();
});
beforeEach(async () => {
  await resetDatabase(context.pool);
  await seed(context.pool);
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

function sessionOf(response: LightMyRequestResponse): string {
  const cookie = response.cookies.find((item) => item.name === "catraca_session");
  if (!cookie?.value) throw new Error("resposta sem cookie de sessão");
  return cookie.value;
}

async function login(email: string): Promise<string> {
  return sessionOf(await post("/entrar", { email, password: SEED_PASSWORD }));
}

async function countUsers(): Promise<number> {
  const result = await context.pool.query<{ total: number }>(
    "SELECT count(*)::int AS total FROM users",
  );
  return result.rows[0]?.total ?? 0;
}

describe("contas", () => {
  const nova = { name: "Nova", email: "nova@catraca.test", password: "segredo123" };

  it("cadastra e entra", async () => {
    const registered = await post("/cadastro", nova);
    expect(registered.statusCode).toBe(303);
    expect(registered.headers.location).toBe("/");
    const cookie = registered.cookies[0];
    expect(cookie).toMatchObject({ name: "catraca_session", httpOnly: true, sameSite: "Lax" });
    expect((await get("/", sessionOf(registered))).body).toContain("Olá, Nova");

    const loggedIn = await post("/entrar", { email: nova.email, password: nova.password });
    expect(loggedIn.statusCode).toBe(303);
    expect(loggedIn.headers.location).toBe("/");
  });

  it("leva o organizador para a área dele", async () => {
    const response = await post("/entrar", {
      email: "organizador-a@catraca.test",
      password: SEED_PASSWORD,
    });
    expect(response.headers.location).toBe("/organizador");
    expect((await get("/organizador", sessionOf(response))).statusCode).toBe(200);
  });

  it("rejeita e-mail duplicado sem diferenciar maiúsculas", async () => {
    const response = await post("/cadastro", { ...nova, email: "Participante@catraca.test" });
    expect(response.statusCode).toBe(422);
    expect(response.body).toContain("E-mail já cadastrado");
    expect(response.cookies).toHaveLength(0);
    expect(await countUsers()).toBe(3);
  });

  it("rejeita campos inválidos sem salvar", async () => {
    const response = await post("/cadastro", { name: " ", email: "sem-arroba", password: "curta" });
    expect(response.statusCode).toBe(422);
    expect(response.body).toContain("Informe o nome");
    expect(response.body).toContain("E-mail inválido");
    expect(response.body).toContain("A senha deve ter de 8 a 72 caracteres");
    expect(await countUsers()).toBe(3);
  });

  it("não deixa o cadastro escolher o papel", async () => {
    const response = await post("/cadastro", { ...nova, role: "organizer" });
    expect((await get("/organizador", sessionOf(response))).statusCode).toBe(403);
  });

  it("rejeita senha errada e e-mail desconhecido com a mesma mensagem", async () => {
    for (const email of ["participante@catraca.test", "ninguem@catraca.test"]) {
      const response = await post("/entrar", { email, password: "errada000" });
      expect(response.statusCode).toBe(401);
      expect(response.body).toContain("E-mail ou senha inválidos");
      expect(response.cookies).toHaveLength(0);
    }
  });

  it("logout revoga a sessão", async () => {
    const session = await login("organizador-a@catraca.test");
    const response = await post("/sair", {}, session);
    expect(response.statusCode).toBe(303);
    expect(response.headers.location).toBe("/");
    // O token antigo, reapresentado, não vale mais.
    expect((await get("/organizador", session)).headers.location).toBe("/entrar");
  });

  it("ignora sessão expirada", async () => {
    const session = await login("organizador-a@catraca.test");
    await context.pool.query("UPDATE sessions SET expires_at = now() - interval '1 second'");
    expect((await get("/organizador", session)).statusCode).toBe(303);
  });
});

describe("área de organizador (R13)", () => {
  const addresses = ["/organizador", "/organizador/qualquer/coisa", "/%6Frganizador"];

  it("redireciona o visitante para o login", async () => {
    for (const url of addresses) {
      const response = await get(url);
      expect(response.statusCode, url).toBe(303);
      expect(response.headers.location, url).toBe("/entrar");
    }
  });

  it("nega o participante com 403", async () => {
    const session = await login("participante@catraca.test");
    for (const url of addresses) {
      const response = await get(url, session);
      expect(response.statusCode, url).toBe(403);
      expect(response.body, url).toContain("Acesso negado");
    }
  });
});

describe("saúde", () => {
  it("responde ok com o banco no ar", async () => {
    const response = await get("/health");
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ ok: true });
  });
});
