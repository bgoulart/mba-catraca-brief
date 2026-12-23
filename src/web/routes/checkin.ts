import type { FastifyInstance, FastifyRequest } from "fastify";
import type pg from "pg";
import { checkIn } from "../../domain/checkin.js";
import { getOwnedEvent } from "../../domain/events.js";
import { formField } from "../forms.js";
import { sendEventNotFound, sendManagementPage } from "../management/page.js";
import { checkInSection } from "../management/sections/checkin.js";

type EventRequest = FastifyRequest<{ Params: { id: string } }>;

export function checkInRoutes(app: FastifyInstance, pool: pg.Pool): void {
  app.post("/organizador/eventos/:id/checkin", async (request: EventRequest, reply) => {
    // `requireOrganizer` já barrou quem não é organizador em tudo sob /organizador.
    const event = await getOwnedEvent(pool, request.params.id, request.user!.id);
    if (!event) return sendEventNotFound(reply);

    const result = await checkIn(pool, event.id, formField(request.body, "code"));
    return sendManagementPage(
      reply,
      { pool, request, event },
      { feedback: { section: checkInSection, state: { result } } },
    );
  });
}
