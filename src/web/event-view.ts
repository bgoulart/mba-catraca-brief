import type { Event, EventInput, EventErrors, EventState } from "../domain/events.js";
import { formatPrice, formatPriceInput } from "../domain/money.js";
import { formatDateTime, toLocalInput } from "../domain/time.js";
import { input } from "./forms.js";
import { html, type SafeHtml } from "./html.js";

export const STATE_LABELS: Record<EventState, string> = {
  draft: "Rascunho",
  published: "Publicado",
  cancelled: "Cancelado",
};

/** Data e local, como a vitrine e a página de gestão mostram. */
export function whenAndWhere(event: Event): SafeHtml {
  return html`<div>
      <dt>Data e hora</dt>
      <dd>${formatDateTime(event.startsAt)}</dd>
    </div>
    <div>
      <dt>Local</dt>
      <dd>${event.venue}</dd>
    </div>`;
}

export function price(event: Event): SafeHtml {
  return html`<div>
    <dt>Preço</dt>
    <dd class="price">${formatPrice(event.priceCents)}</dd>
  </div>`;
}

export function toEventInput(event: Event): EventInput {
  return {
    name: event.name,
    startsAt: toLocalInput(event.startsAt),
    venue: event.venue,
    capacity: String(event.capacity),
    price: formatPriceInput(event.priceCents),
  };
}

/** Os cinco campos do evento, iguais na criação e na edição. */
export function eventFields(values: Partial<EventInput>, errors: EventErrors = {}): SafeHtml {
  return html`${input({
    label: "Nome",
    name: "name",
    type: "text",
    value: values.name,
    error: errors.name,
  })}
  ${input({
    label: "Data e hora de início",
    name: "startsAt",
    type: "datetime-local",
    value: values.startsAt,
    error: errors.startsAt,
  })}
  ${input({
    label: "Local",
    name: "venue",
    type: "text",
    value: values.venue,
    error: errors.venue,
  })}
  ${input({
    label: "Lotação",
    name: "capacity",
    type: "text",
    inputMode: "numeric",
    value: values.capacity,
    error: errors.capacity,
  })}
  ${input({
    label: "Preço (R$)",
    name: "price",
    type: "text",
    inputMode: "decimal",
    value: values.price,
    error: errors.price,
  })}`;
}
