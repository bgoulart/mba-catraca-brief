import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type pg from "pg";
import { getEventOnSale, listEventsOnSale, type Event } from "../../domain/events.js";
import { getSeatCounts } from "../../domain/seats.js";
import type { User } from "../../domain/users.js";
import { eventFacts } from "../event-view.js";
import { input } from "../forms.js";
import { html, type SafeHtml } from "../html.js";
import { sendPage } from "../layout.js";

function catalog(events: Event[]): SafeHtml {
  if (events.length === 0) return html`<p>Nenhum evento à venda por enquanto.</p>`;
  return html`${events.map(
    (event) =>
      html`<article>
        <h2><a href="/eventos/${event.id}">${event.name}</a></h2>
        <dl>
          ${eventFacts(event)}
        </dl>
      </article>`,
  )}`;
}

export const SOLD_OUT_MESSAGE = "Ingressos esgotados";

/** O que fica no lugar da compra: esgotado, convite para entrar ou o formulário. */
function purchaseArea(event: Event, user: User | null, available: number): SafeHtml | null {
  if (available === 0) return html`<p><strong>${SOLD_OUT_MESSAGE}</strong></p>`;
  if (!user) return html`<p><a href="/entrar">Entre para comprar</a></p>`;
  // Organizadores não compram.
  if (user.role !== "participant") return null;
  return html`<h2>Comprar ingresso</h2>
    <form method="post" action="/eventos/${event.id}/comprar" novalidate>
      ${input({ label: "Número do cartão", name: "cardNumber", type: "text", inputMode: "numeric" })}
      <button type="submit">Comprar</button>
    </form>`;
}

/** Página de um evento à venda, também usada para responder a uma compra recusada. */
export async function sendEventPage(
  reply: FastifyReply,
  pool: pg.Pool,
  user: User | null,
  event: Event,
  { status = 200, error }: { status?: number; error?: string } = {},
): Promise<FastifyReply> {
  const { available } = await getSeatCounts(pool, event.id);
  // Esgotado já aparece no lugar do formulário; não repetir.
  const alert = available === 0 && error === SOLD_OUT_MESSAGE ? undefined : error;
  return sendPage(
    reply,
    {
      title: event.name,
      user,
      body: html`<h1>${event.name}</h1>
        <dl>
          ${eventFacts(event)}
        </dl>
        ${alert && html`<p class="error" role="alert">${alert}</p>`}
        ${purchaseArea(event, user, available)}`,
    },
    status,
  );
}

export function storefrontRoutes(app: FastifyInstance, pool: pg.Pool): void {
  app.get("/", async (request, reply) => {
    const events = await listEventsOnSale(pool);
    return sendPage(reply, {
      title: "Eventos",
      user: request.user,
      body: html`<h1>Eventos</h1>
        ${catalog(events)}`,
    });
  });

  app.get("/eventos/:id", async (request: FastifyRequest<{ Params: { id: string } }>, reply) => {
    const event = await getEventOnSale(pool, request.params.id);
    if (!event) return reply.callNotFound();
    return sendEventPage(reply, pool, request.user, event);
  });
}
