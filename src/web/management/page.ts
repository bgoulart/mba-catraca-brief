import type { FastifyReply } from "fastify";
import { html } from "../html.js";
import { sendPage } from "../layout.js";
import { managementSections } from "./sections/index.js";
import type { ManagementSection, SectionContext } from "./sections/section.js";

/** O retorno de um envio, endereçado à seção que o entende. */
export interface SectionFeedback<State> {
  section: ManagementSection<State>;
  state: State;
}

export async function sendManagementPage<State = never>(
  reply: FastifyReply,
  context: SectionContext,
  { status = 200, feedback }: { status?: number; feedback?: SectionFeedback<State> } = {},
): Promise<FastifyReply> {
  const blocks = [];
  for (const section of managementSections) {
    const state = section === feedback?.section ? feedback.state : undefined;
    blocks.push(await section.render(context, state));
  }
  return sendPage(
    reply,
    {
      title: context.event.name,
      user: context.request.user,
      body: html`<p><a href="/organizador">Meus eventos</a></p>
        <div class="manage">${blocks}</div>`,
    },
    status,
  );
}

/** A mesma resposta para evento inexistente e de outro organizador (R13). */
export function sendEventNotFound(reply: FastifyReply): FastifyReply {
  return sendPage(
    reply,
    {
      title: "Evento não encontrado",
      user: reply.request.user,
      body: html`<h1>Evento não encontrado</h1>
        <p><a href="/organizador">Meus eventos</a></p>`,
    },
    404,
  );
}
