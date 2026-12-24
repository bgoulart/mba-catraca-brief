import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type pg from "pg";
import { withTransaction } from "../../db/pool.js";
import { cancelEvent } from "../../domain/cancellation.js";
import { getOwnedEvent, type Event } from "../../domain/events.js";
import { html } from "../html.js";
import { sendPage } from "../layout.js";
import { sendEventNotFound, sendManagementPage } from "../management/page.js";
import { detailsSection } from "../management/sections/details.js";

type EventRequest = FastifyRequest<{ Params: { id: string } }>;

export function cancellationRoutes(app: FastifyInstance, pool: pg.Pool): void {
  /** Só evento publicado se cancela (R11): a página de gestão diz por que não. */
  function refuse(request: FastifyRequest, reply: FastifyReply, event: Event) {
    const message =
      event.state === "cancelled" ? "Evento cancelado" : "Um rascunho não pode ser cancelado";
    return sendManagementPage(
      reply,
      { pool, request, event },
      { status: 409, feedback: { section: detailsSection, state: { message } } },
    );
  }

  app.get("/organizador/eventos/:id/cancelar", async (request: EventRequest, reply) => {
    const event = await getOwnedEvent(pool, request.params.id, request.user!.id);
    if (!event) return sendEventNotFound(reply);
    if (event.state !== "published") return refuse(request, reply, event);

    const base = `/organizador/eventos/${event.id}`;
    return sendPage(reply, {
      title: "Cancelar evento",
      user: request.user,
      body: html`<div class="panel">
        <h1>Cancelar evento</h1>
        <p>Cancelar <strong>${event.name}</strong>? Esta ação não pode ser desfeita.</p>
        <p>
          Os ingressos confirmados passam a estornados, os pendentes passam a cancelados e o evento
          sai da vitrine.
        </p>
        <form method="post" action="${base}/cancelar">
          <button type="submit" class="button--danger">Confirmar cancelamento</button>
        </form>
        <p><a href="${base}">Voltar sem cancelar</a></p>
      </div>`,
    });
  });

  app.post("/organizador/eventos/:id/cancelar", async (request: EventRequest, reply) => {
    const result = await withTransaction(pool, (client) =>
      cancelEvent(client, request.params.id, request.user!.id),
    );
    if (result.ok) return reply.redirect(`/organizador/eventos/${result.event.id}`, 303);
    if (result.reason === "not_found") return sendEventNotFound(reply);
    return refuse(request, reply, result.event);
  });
}
