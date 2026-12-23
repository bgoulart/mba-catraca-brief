import { createHash, timingSafeEqual } from "node:crypto";
import type { FastifyError, FastifyInstance } from "fastify";
import type pg from "pg";
import { listEventsOnSale } from "../domain/events.js";
import { purchaseTicket, type PurchaseResult } from "../domain/purchase.js";
import { getSeatCounts } from "../domain/seats.js";
import { getTicket } from "../domain/tickets.js";
import { toLocalInput } from "../domain/time.js";
import { isValidEmail } from "../domain/users.js";

type Refusal = Extract<PurchaseResult, { ok: false }>["reason"];

const REFUSALS: Record<Refusal, { status: number; error: string }> = {
  invalid_card: { status: 422, error: "invalid_request" },
  event_not_available: { status: 404, error: "event_not_available" },
  sold_out: { status: 409, error: "sold_out" },
};

/** ISO 8601 no fuso do produto, com o deslocamento: `2026-12-05T21:00:00-03:00`. */
function toIsoWithOffset(date: Date): string {
  const local = toLocalInput(date);
  const minutes = Math.round((Date.parse(`${local}Z`) - date.getTime()) / 60_000);
  const pad = (value: number) => String(value).padStart(2, "0");
  const offset = `${pad(Math.floor(Math.abs(minutes) / 60))}:${pad(Math.abs(minutes) % 60)}`;
  return `${local}:00${minutes < 0 ? "-" : "+"}${offset}`;
}

const digest = (text: string) => createHash("sha256").update(text).digest();

// O PostgreSQL não aceita o caractere nulo em texto; nenhum id o contém.
const isPossibleId = (id: string) => !id.includes("\0");

/**
 * As rotas JSON dos sistemas parceiros, sob o prefixo em que o plugin for
 * registrado. Toda falha responde `{"error": código}`.
 */
export function partnerRoutes(pool: pg.Pool, apiKey: string) {
  const expectedKey = digest(apiKey);

  return (scope: FastifyInstance, _options: unknown, done: () => void): void => {
    // `onRequest` roda antes da leitura do corpo: a chave é sempre verificada primeiro.
    scope.addHook("onRequest", async (request, reply) => {
      const key = request.headers["x-api-key"];
      // Os resumos têm o mesmo tamanho, o que permite comparar em tempo constante.
      if (typeof key !== "string" || !timingSafeEqual(digest(key), expectedKey)) {
        return reply.code(401).send({ error: "unauthorized" });
      }
    });

    scope.setErrorHandler<FastifyError>((error, request, reply) => {
      // Corpo ilegível, grande demais ou de outro tipo de conteúdo.
      if (error.statusCode && error.statusCode < 500) {
        return reply.code(422).send({ error: "invalid_request" });
      }
      request.log.error(error);
      return reply.code(500).send({ error: "internal_error" });
    });

    // Só JSON: os formulários aceitos pelas páginas não valem aqui.
    scope.removeAllContentTypeParsers();
    scope.addContentTypeParser(
      "application/json",
      { parseAs: "string" },
      scope.getDefaultJsonParser("remove", "remove"),
    );

    scope.get("/events", async () => {
      const events = await listEventsOnSale(pool);
      return Promise.all(
        events.map(async (event) => ({
          id: event.id,
          name: event.name,
          startsAt: toIsoWithOffset(event.startsAt),
          priceCents: event.priceCents,
          availableSeats: (await getSeatCounts(pool, event.id)).available,
        })),
      );
    });

    scope.post<{ Params: { eventId: string } }>(
      "/events/:eventId/purchases",
      async (request, reply) => {
        const refuse = (reason: Refusal) =>
          reply.code(REFUSALS[reason].status).send({ error: REFUSALS[reason].error });

        const body = request.body as Record<string, unknown> | null | undefined;
        const { buyerEmail, cardNumber } = body ?? {};
        if (
          typeof buyerEmail !== "string" ||
          !isValidEmail(buyerEmail) ||
          typeof cardNumber !== "string"
        ) {
          return reply.code(422).send({ error: "invalid_request" });
        }

        // `purchaseTicket` recusa o cartão antes de olhar o evento, na ordem do contrato.
        const { eventId } = request.params;
        const result = await purchaseTicket(pool, {
          eventId: isPossibleId(eventId) ? eventId : "",
          buyer: { email: buyerEmail },
          cardNumber,
        });
        if (!result.ok) return refuse(result.reason);

        const { id, code, status } = result.ticket;
        return reply.code(202).send({ ticketId: id, code, status });
      },
    );

    scope.get<{ Params: { ticketId: string } }>("/tickets/:ticketId", async (request, reply) => {
      const { ticketId } = request.params;
      const ticket = isPossibleId(ticketId) ? await getTicket(pool, ticketId) : null;
      if (!ticket) return reply.code(404).send({ error: "ticket_not_found" });
      return {
        ticketId: ticket.id,
        code: ticket.code,
        eventId: ticket.eventId,
        status: ticket.status,
        checkedIn: ticket.checkedInAt !== null,
      };
    });

    done();
  };
}
