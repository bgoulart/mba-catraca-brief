import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type pg from "pg";
import { createSession, deleteSession, SESSION_TTL_SECONDS } from "../../domain/sessions.js";
import { authenticate, registerParticipant, type RegistrationErrors } from "../../domain/users.js";
import { SESSION_COOKIE } from "../guards.js";
import { html, type SafeHtml } from "../html.js";
import { sendPage } from "../layout.js";

const cookieOptions = { path: "/", httpOnly: true, sameSite: "lax" } as const;

function formField(body: unknown, name: string): string {
  const value = (body as Record<string, unknown> | null | undefined)?.[name];
  return typeof value === "string" ? value : "";
}

interface InputOptions {
  label: string;
  name: string;
  type: "text" | "email" | "password";
  value?: string;
  error?: string | undefined;
}

function input({ label, name, type, value = "", error }: InputOptions): SafeHtml {
  return html`<div class="field">
    <label for="${name}">${label}</label>
    <input id="${name}" name="${name}" type="${type}" value="${value}" />
    ${error && html`<span class="error">${error}</span>`}
  </div>`;
}

interface FormState {
  name?: string;
  email?: string;
  errors?: RegistrationErrors;
  message?: string;
}

function registrationForm({ name, email, errors = {} }: FormState): SafeHtml {
  return html`<h1>Criar conta</h1>
    <form method="post" action="/cadastro" novalidate>
      ${input({ label: "Nome", name: "name", type: "text", value: name, error: errors.name })}
      ${input({ label: "E-mail", name: "email", type: "email", value: email, error: errors.email })}
      ${input({ label: "Senha", name: "password", type: "password", error: errors.password })}
      <button type="submit">Criar conta</button>
    </form>`;
}

function loginForm({ email, message }: FormState): SafeHtml {
  return html`<h1>Entrar</h1>
    ${message && html`<p class="error" role="alert">${message}</p>`}
    <form method="post" action="/entrar" novalidate>
      ${input({ label: "E-mail", name: "email", type: "email", value: email })}
      ${input({ label: "Senha", name: "password", type: "password" })}
      <button type="submit">Entrar</button>
    </form>`;
}

export function authRoutes(app: FastifyInstance, pool: pg.Pool): void {
  /** Troca a sessão atual, se houver, por uma nova para o usuário. */
  async function signIn(request: FastifyRequest, reply: FastifyReply, userId: string) {
    const previous = request.cookies[SESSION_COOKIE];
    if (previous) await deleteSession(pool, previous);
    reply.setCookie(SESSION_COOKIE, await createSession(pool, userId), {
      ...cookieOptions,
      maxAge: SESSION_TTL_SECONDS,
    });
  }

  app.get("/cadastro", (request, reply) =>
    sendPage(reply, { title: "Criar conta", user: request.user, body: registrationForm({}) }),
  );

  app.post("/cadastro", async (request, reply) => {
    const name = formField(request.body, "name");
    const email = formField(request.body, "email");
    const password = formField(request.body, "password");

    const result = await registerParticipant(pool, { name, email, password });
    if (!result.ok) {
      const body = registrationForm({ name, email, errors: result.errors });
      return sendPage(reply, { title: "Criar conta", user: request.user, body }, 422);
    }
    await signIn(request, reply, result.user.id);
    return reply.redirect("/", 303);
  });

  app.get("/entrar", (request, reply) =>
    sendPage(reply, { title: "Entrar", user: request.user, body: loginForm({}) }),
  );

  app.post("/entrar", async (request, reply) => {
    const email = formField(request.body, "email");
    const user = await authenticate(pool, email, formField(request.body, "password"));
    if (!user) {
      const body = loginForm({ email, message: "E-mail ou senha inválidos" });
      return sendPage(reply, { title: "Entrar", user: request.user, body }, 401);
    }
    await signIn(request, reply, user.id);
    return reply.redirect(user.role === "organizer" ? "/organizador" : "/", 303);
  });

  app.post("/sair", async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE];
    if (token) await deleteSession(pool, token);
    reply.clearCookie(SESSION_COOKIE, cookieOptions);
    return reply.redirect("/", 303);
  });
}
