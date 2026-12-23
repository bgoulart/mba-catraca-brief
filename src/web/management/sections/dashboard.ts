import { getDashboard } from "../../../domain/dashboard.js";
import { formatPrice } from "../../../domain/money.js";
import { html } from "../../html.js";
import type { ManagementSection } from "./section.js";

/** O painel com os números das vendas, em qualquer estado do evento (R12). */
export const dashboardSection: ManagementSection = {
  async render({ pool, event }) {
    const dashboard = await getDashboard(pool, event.id);
    return html`<section>
      <h2>Painel</h2>
      <dl>
        <dt>Confirmados</dt>
        <dd>${dashboard.confirmed}</dd>
        <dt>Pendentes</dt>
        <dd>${dashboard.pending}</dd>
        <dt>Check-ins</dt>
        <dd>${dashboard.checkIns}</dd>
        <dt>Vagas disponíveis</dt>
        <dd>${dashboard.availableSeats}</dd>
        <dt>Receita</dt>
        <dd>${formatPrice(dashboard.revenueCents)}</dd>
        <dt>Estornados</dt>
        <dd>${dashboard.refunded}</dd>
      </dl>
    </section>`;
  },
};
