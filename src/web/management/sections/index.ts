// Seções da página de gestão, na ordem em que aparecem. Uma feature nova cria o
// arquivo da seção e acrescenta um import e um item aqui, sem editar a página.
// Os marcadores separam os pontos de inserção, para branches paralelas não
// conflitarem: escreva só abaixo do marcador da sua seção.
import { detailsSection } from "./details.js";
import type { ManagementSection } from "./section.js";

// import: painel (F07)
import { dashboardSection } from "./dashboard.js";

// import: check-in (F05)
import { checkInSection } from "./checkin.js";

// import: cancelamento (F06)
import { cancelSection } from "./cancel.js";

export const managementSections: ManagementSection[] = [
  detailsSection,

  // seção: painel (F07)
  dashboardSection,

  // seção: check-in (F05)
  checkInSection,

  // seção: cancelamento (F06)
  cancelSection,
];
