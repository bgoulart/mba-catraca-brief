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

/** Data, local e preço, como a vitrine e a página de gestão mostram. */
export function eventFacts(event: Event): SafeHtml {
  return html`<dt>Data e hora</dt>
    <dd>${formatDateTime(event.startsAt)}</dd>
    <dt>Local</dt>
    <dd>${event.venue}</dd>
    <dt>Preço</dt>
    <dd>${formatPrice(event.priceCents)}</dd>`;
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
