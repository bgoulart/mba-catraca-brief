import type { EventErrors, EventInput } from "../../../domain/events.js";
import { eventFields, price, STATE_LABELS, toEventInput, whenAndWhere } from "../../event-view.js";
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
    // Fechado numa visita comum; aberto quando um envio volta com erro.
    const editing = values !== undefined || message !== undefined;
    return html`<section class="panel">
      <h1>${event.name}</h1>
      ${message && html`<p class="notice error" role="alert">${message}</p>`}
      <dl class="facts">
        <div>
          <dt>Estado</dt>
          <dd><span class="tag tag--${event.state}">${STATE_LABELS[event.state]}</span></dd>
        </div>
        ${whenAndWhere(event)} ${price(event)}
        <div>
          <dt>Lotação</dt>
          <dd>${event.capacity}</dd>
        </div>
      </dl>
      ${event.state === "draft" &&
      html`<form method="post" action="${base}/publicar">
        <button type="submit">Publicar</button>
      </form>`}
      ${event.state !== "cancelled" &&
      html`<details ${editing && html`open`}>
        <summary><h2>Editar evento</h2></summary>
        <form method="post" action="${base}/editar" novalidate>
          ${eventFields(values ?? toEventInput(event), errors)}
          <button type="submit">Salvar alterações</button>
        </form>
      </details>`}
    </section>`;
  },
};
