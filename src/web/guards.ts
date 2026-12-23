import type { FastifyReply, FastifyRequest } from "fastify";
import type pg from "pg";
import { findSessionUser } from "../domain/sessions.js";
import type { User } from "../domain/users.js";
import { html } from "./html.js";
import { sendPage } from "./layout.js";

declare module "fastify" {
  interface FastifyRequest {
    user: User | null;
  }
}

export const SESSION_COOKIE = "catraca_session";

export function loadUser(pool: pg.Pool) {
  return async (request: FastifyRequest): Promise<void> => {
    const token = request.cookies[SESSION_COOKIE];
    request.user = token ? await findSessionUser(pool, token) : null;
  };
}

function isOrganizerPath(path: string): boolean {
  return path === "/organizador" || path.startsWith("/organizador/");
}

/**
 * Fecha toda a área de organizador (R13). Vale pelo endereço, então uma rota nova
 * sob `/organizador` já nasce protegida, e um endereço inexistente não vaza nada.
 */
export async function requireOrganizer(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply | void> {
  const matched = request.routeOptions.url ?? "";
  const requested = request.url.split("?", 1)[0] ?? "";
  if (!isOrganizerPath(matched) && !isOrganizerPath(requested)) return;

  if (!request.user) return reply.redirect("/entrar", 303);
  if (request.user.role !== "organizer") {
    return sendPage(
      reply,
      {
        title: "Acesso negado",
        user: request.user,
        body: html`<h1>Acesso negado</h1>
          <p>Esta área é exclusiva para organizadores.</p>`,
      },
      403,
    );
  }
}
