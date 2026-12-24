import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type pg from "pg";
import { withTransaction } from "../../db/pool.js";
import {
  createEvent,
  getOwnedEvent,
  listEventsByOwner,
  publishEvent,
  updateEvent,
  type Event,
  type EventErrors,
  type EventInput,
} from "../../domain/events.js";
import { formatDateTime } from "../../domain/time.js";
import { eventFields, STATE_LABELS } from "../event-view.js";
import { formField } from "../forms.js";
import { html, type SafeHtml } from "../html.js";
import { sendPage } from "../layout.js";
import { sendEventNotFound, sendManagementPage } from "../management/page.js";
import { detailsSection, type DetailsState } from "../management/sections/details.js";

type EventRequest = FastifyRequest<{ Params: { id: string } }>;

// `requireOrganizer` já barrou quem não é organizador em tudo sob /organizador.
function ownerId(request: FastifyRequest): string {
  return request.user!.id;
}

function eventInput(body: unknown): EventInput {
  return {
    name: formField(body, "name"),
    startsAt: formField(body, "startsAt"),
    venue: formField(body, "venue"),
    capacity: formField(body, "capacity"),
    price: formField(body, "price"),
  };
}

function eventList(events: Event[]): SafeHtml {
  if (events.length === 0) return html`<div class="empty"><p>Você ainda não tem eventos.</p></div>`;
  return html`<ul class="rows">
    ${events.map(
      (event) =>
        html`<li>
          <a href="/organizador/eventos/${event.id}">${event.name}</a>
          <span>${formatDateTime(event.startsAt)}</span>
          <span class="tag tag--${event.state}">${STATE_LABELS[event.state]}</span>
        </li>`,
    )}
  </ul>`;
}

function newEventForm(values: Partial<EventInput>, errors?: EventErrors): SafeHtml {
  return html`<div class="panel narrow">
    <h1>Novo evento</h1>
    <form method="post" action="/organizador/eventos/novo" novalidate>
      ${eventFields(values, errors)}
      <button type="submit">Criar evento</button>
    </form>
  </div>`;
}

export function organizerRoutes(app: FastifyInstance, pool: pg.Pool): void {
  function showManagement(
    request: FastifyRequest,
    reply: FastifyReply,
    event: Event,
    status: number,
    state?: DetailsState,
  ) {
    return sendManagementPage(
      reply,
      { pool, request, event },
      { status, feedback: state && { section: detailsSection, state } },
    );
  }

  app.get("/organizador", async (request, reply) => {
    const events = await listEventsByOwner(pool, ownerId(request));
    return sendPage(reply, {
      title: "Área do organizador",
      user: request.user,
      body: html`<div class="heading">
          <h1>Área do organizador</h1>
          <a class="button" href="/organizador/eventos/novo">Novo evento</a>
        </div>
        ${eventList(events)}`,
    });
  });

  app.get("/organizador/eventos/novo", (request, reply) =>
    sendPage(reply, { title: "Novo evento", user: request.user, body: newEventForm({}) }),
  );

  app.post("/organizador/eventos/novo", async (request, reply) => {
    const input = eventInput(request.body);
    const result = await createEvent(pool, ownerId(request), input);
    if (!result.ok) {
      const body = newEventForm(input, result.errors);
      return sendPage(reply, { title: "Novo evento", user: request.user, body }, 422);
    }
    return reply.redirect(`/organizador/eventos/${result.event.id}`, 303);
  });

  app.get("/organizador/eventos/:id", async (request: EventRequest, reply) => {
    const event = await getOwnedEvent(pool, request.params.id, ownerId(request));
    return event ? showManagement(request, reply, event, 200) : sendEventNotFound(reply);
  });

  app.post("/organizador/eventos/:id/editar", async (request: EventRequest, reply) => {
    const input = eventInput(request.body);
    const result = await withTransaction(pool, (client) =>
      updateEvent(client, request.params.id, ownerId(request), input),
    );
    if (result.ok) return reply.redirect(`/organizador/eventos/${result.event.id}`, 303);
    if (result.reason === "not_found") return sendEventNotFound(reply);
    if (result.reason === "cancelled") {
      return showManagement(request, reply, result.event, 409, { message: "Evento cancelado" });
    }
    return showManagement(request, reply, result.event, 422, {
      values: input,
      errors: result.errors,
    });
  });

  app.post("/organizador/eventos/:id/publicar", async (request: EventRequest, reply) => {
    const result = await publishEvent(pool, request.params.id, ownerId(request));
    if (result.ok) return reply.redirect(`/organizador/eventos/${result.event.id}`, 303);
    if (result.reason === "not_found") return sendEventNotFound(reply);
    const message =
      result.event.state === "cancelled" ? "Evento cancelado" : "O evento já está publicado";
    return showManagement(request, reply, result.event, 409, { message });
  });
}
