import type { FastifyInstance, FastifyRequest } from "fastify";
import type pg from "pg";
import { getEventOnSale, listEventsOnSale, type Event } from "../../domain/events.js";
import { eventFacts } from "../event-view.js";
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
    return sendPage(reply, {
      title: event.name,
      user: request.user,
      body: html`<h1>${event.name}</h1>
        <dl>
          ${eventFacts(event)}
        </dl>`,
    });
  });
}
