import type { CheckInResult } from "../../../domain/checkin.js";
import { input } from "../../forms.js";
import { html } from "../../html.js";
import type { ManagementSection } from "./section.js";

const MESSAGES: Record<CheckInResult, string> = {
  admitted: "Entrada liberada",
  missing_code: "Informe o código do ingresso",
  invalid: "Ingresso inválido para este evento",
  event_cancelled: "Evento cancelado",
  not_confirmed: "Ingresso não confirmado",
  already_used: "Ingresso já utilizado",
};

export interface CheckInState {
  result: CheckInResult;
}

/** Campo do código e o resultado do último envio. Aparece em qualquer estado do evento. */
export const checkInSection: ManagementSection<CheckInState> = {
  render({ event }, state) {
    return html`<section class="panel">
      <h2>Check-in</h2>
      ${state &&
      (state.result === "admitted"
        ? html`<p class="verdict verdict--go" role="status">${MESSAGES[state.result]}</p>`
        : html`<p class="verdict verdict--stop" role="alert">${MESSAGES[state.result]}</p>`)}
      <form method="post" action="/organizador/eventos/${event.id}/checkin">
        ${input({ label: "Código do ingresso", name: "code", type: "text" })}
        <button type="submit">Fazer check-in</button>
      </form>
    </section>`;
  },
};
