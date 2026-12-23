import { html } from "../../html.js";
import type { ManagementSection } from "./section.js";

/** O caminho para a confirmação do cancelamento; só existe em evento publicado. */
export const cancelSection: ManagementSection = {
  render({ event }) {
    if (event.state !== "published") return null;
    return html`<section>
      <h2>Cancelamento</h2>
      <form method="get" action="/organizador/eventos/${event.id}/cancelar">
        <button type="submit">Cancelar evento</button>
      </form>
    </section>`;
  },
};
