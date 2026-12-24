import { getDashboard } from "../../../domain/dashboard.js";
import { formatPrice } from "../../../domain/money.js";
import { html } from "../../html.js";
import type { ManagementSection } from "./section.js";

/** O painel com os números das vendas, em qualquer estado do evento (R12). */
export const dashboardSection: ManagementSection = {
  async render({ pool, event }) {
    const dashboard = await getDashboard(pool, event.id);
    return html`<section class="panel">
      <h2>Painel</h2>
      <dl class="numbers">
        <div>
          <dt>Confirmados</dt>
          <dd>${dashboard.confirmed}</dd>
        </div>
        <div>
          <dt>Pendentes</dt>
          <dd>${dashboard.pending}</dd>
        </div>
        <div>
          <dt>Check-ins</dt>
          <dd>${dashboard.checkIns}</dd>
        </div>
        <div>
          <dt>Vagas disponíveis</dt>
          <dd>${dashboard.availableSeats}</dd>
        </div>
        <div class="numbers__revenue">
          <dt>Receita</dt>
          <dd>${formatPrice(dashboard.revenueCents)}</dd>
        </div>
        <div>
          <dt>Estornados</dt>
          <dd>${dashboard.refunded}</dd>
        </div>
      </dl>
    </section>`;
  },
};
