import type { FastifyInstance, FastifyRequest } from "fastify";
import type pg from "pg";
import { getEventOnSale } from "../../domain/events.js";
import { purchaseTicket, type PurchaseResult } from "../../domain/purchase.js";
import { listByParticipant, type ParticipantTicket, type TicketStatus } from "../../domain/tickets.js";
import { formField } from "../forms.js";
import { html, type SafeHtml } from "../html.js";
import { sendPage } from "../layout.js";
import { SOLD_OUT_MESSAGE, sendEventPage } from "./storefront.js";

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  pending: "pendente",
  confirmed: "confirmado",
  declined: "recusado",
  cancelled: "cancelado",
  refunded: "estornado",
};

type Refusal = Extract<PurchaseResult, { ok: false }>["reason"];

const REFUSALS: Record<Refusal, { status: number; message: string }> = {
  invalid_card: { status: 422, message: "Cartão inválido: informe 16 dígitos" },
  event_not_available: { status: 404, message: "Evento indisponível" },
  sold_out: { status: 409, message: SOLD_OUT_MESSAGE },
};

function ticketList(tickets: ParticipantTicket[]): SafeHtml {
  if (tickets.length === 0) {
    return html`<div class="empty">
      <p>Você ainda não tem ingressos.</p>
      <p><a href="/">Ver eventos</a></p>
    </div>`;
  }
  return html`<div class="tickets">
    ${tickets.map(
      (ticket) =>
        html`<article class="ticket">
          <div class="ticket__body">
            <h2>${ticket.eventName}</h2>
            <dl>
              <dt>Status</dt>
              <dd><span class="tag tag--${ticket.status}">${TICKET_STATUS_LABELS[ticket.status]}</span></dd>
            </dl>
          </div>
          <dl class="ticket__stub">
            <div>
              <dt>Código</dt>
              <dd><code>${ticket.code}</code></dd>
            </div>
          </dl>
        </article>`,
    )}
  </div>`;
}

export function purchaseRoutes(app: FastifyInstance, pool: pg.Pool): void {
  app.post(
    "/eventos/:id/comprar",
    async (request: FastifyRequest<{ Params: { id: string } }>, reply) => {
      const user = request.user;
      if (!user) return reply.redirect("/entrar", 303);
      if (user.role !== "participant") {
        const body = html`<h1>Acesso negado</h1>
          <p>Somente participantes compram ingressos.</p>`;
        return sendPage(reply, { title: "Acesso negado", user, body }, 403);
      }

      const result = await purchaseTicket(pool, {
        eventId: request.params.id,
        buyer: { userId: user.id },
        cardNumber: formField(request.body, "cardNumber").trim(),
      });
      if (result.ok) return reply.redirect("/meus-ingressos", 303);

      const { status, message } = REFUSALS[result.reason];
      const event = await getEventOnSale(pool, request.params.id);
      if (event) return sendEventPage(reply, pool, user, event, { status, error: message });
      const body = html`<p class="notice error" role="alert">${message}</p>
        <p><a href="/">Ver eventos</a></p>`;
      return sendPage(reply, { title: message, user, body }, status);
    },
  );

  app.get("/meus-ingressos", async (request, reply) => {
    if (!request.user) return reply.redirect("/entrar", 303);
    const tickets = await listByParticipant(pool, request.user.id);
    return sendPage(reply, {
      title: "Meus ingressos",
      user: request.user,
      body: html`<h1>Meus ingressos</h1>
        ${ticketList(tickets)}`,
    });
  });
}
