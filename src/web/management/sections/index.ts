// Seções da página de gestão, na ordem em que aparecem. Uma feature nova cria o
// arquivo da seção e acrescenta um import e um item aqui, sem editar a página.
// Os marcadores separam os pontos de inserção, para branches paralelas não
// conflitarem: escreva só abaixo do marcador da sua seção.
import { detailsSection } from "./details.js";
import type { ManagementSection } from "./section.js";

// import: painel (F07)

// import: check-in (F05)

// import: cancelamento (F06)
import { cancelSection } from "./cancel.js";

export const managementSections: ManagementSection[] = [
  detailsSection,

  // seção: painel (F07)

  // seção: check-in (F05)

  // seção: cancelamento (F06)
  cancelSection,
];
