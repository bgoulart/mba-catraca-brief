import type { FastifyRequest } from "fastify";
import type pg from "pg";
import type { Event } from "../../../domain/events.js";
import type { SafeHtml } from "../../html.js";

export interface SectionContext {
  pool: pg.Pool;
  request: FastifyRequest;
  /** Já conferido: é do organizador logado (R13). */
  event: Event;
}

/**
 * Um bloco da página de gestão. `State` é o que uma rota devolve à própria seção
 * ao renderizar a resposta de um envio (mensagem, erros, valores digitados);
 * numa visita comum ele não vem. Devolver `null` esconde a seção.
 */
export interface ManagementSection<State = unknown> {
  render(context: SectionContext, state?: State): SafeHtml | null | Promise<SafeHtml | null>;
}
