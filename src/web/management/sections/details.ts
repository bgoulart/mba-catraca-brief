import type { EventErrors, EventInput } from "../../../domain/events.js";
import { eventFacts, eventFields, STATE_LABELS, toEventInput } from "../../event-view.js";
import { html } from "../../html.js";
import type { ManagementSection } from "./section.js";

export interface DetailsState {
  message?: string;
  values?: EventInput;
  errors?: EventErrors;
}

/** Dados do evento, edição e publicação. Cancelado não se edita nem se publica. */
export const detailsSection: ManagementSection<DetailsState> = {
  render({ event }, { message, values, errors } = {}) {
    const base = `/organizador/eventos/${event.id}`;
    return html`<section>
      <h1>${event.name}</h1>
      ${message && html`<p class="error" role="alert">${message}</p>`}
      <dl>
        <dt>Estado</dt>
        <dd>${STATE_LABELS[event.state]}</dd>
        ${eventFacts(event)}
        <dt>Lotação</dt>
        <dd>${event.capacity}</dd>
      </dl>
      ${event.state === "draft" &&
      html`<form method="post" action="${base}/publicar">
        <button type="submit">Publicar</button>
      </form>`}
      ${event.state !== "cancelled" &&
      html`<h2>Editar evento</h2>
        <form method="post" action="${base}/editar" novalidate>
          ${eventFields(values ?? toEventInput(event), errors)}
          <button type="submit">Salvar alterações</button>
        </form>`}
    </section>`;
  },
};
