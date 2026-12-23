# Contract: Painel do Evento

*Gerado pelo spec-writer. Edições manuais são sobrescritas na regeneração.*

## Prerequisites

Estas condições descrevem o ambiente em que os itens deste contrato são exercitados. Produzi-las faz parte da entrega da feature. Depois de entregue, qualquer condição ausente interrompe a execução dos itens até ser restaurada.

**Runtime services:**
- produto subido com `./scripts/up.sh` a partir da branch integrada; um navegador; curl

**Persistent state:**
- contas da seed da F01
- um evento publicado novo do organizador A para cada item, com a lotação e o preço que ele declara; ingressos comprados pela vitrine e pela API de parceiros

**Configuration:**
- modo padrão do gateway; chave de parceiro `catraca-partner-key-local`

## Quality gates

Cada gate precisa passar para a feature ser considerada pronta.

- **gates** — `./scripts/gates.sh` — typecheck, lint e testes automatizados passam

## Coverage Manifest

| PRD Acceptance Criterion | Covered by |
|---|---|
| Com 3 ingressos confirmados comprados a R$ 100,00, R$ 100,00 e R$ 150,00, a receita é "R$ 350,00" (R03, R12) | E2E-PANEL-01 |
| Ingressos recusados e pendentes não somam na receita (R12) | E2E-PANEL-02 |
| Um ingresso com check-in conta em Confirmados e em Check-ins (R12) | E2E-PANEL-03 |
| Após o cancelamento com um ingresso estornado, o painel mostra Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita "R$ 0,00", Estornados 1 (R05, R12) | E2E-PANEL-04 |
| F02 → F07: o painel aparece na página de gestão, é visível só para o dono e reflete uma edição de lotação em Vagas disponíveis (R04, R12, R13) | E2E-PANEL-05 |
| F03 → F07: após compras reais, todos os números batem com os status e preços pagos dos ingressos (R12) | E2E-PANEL-01, E2E-PANEL-02 |
| F04 → F07: compras de parceiro contam no painel, podem fazer check-in e são estornadas ou canceladas pelo cancelamento como as da vitrine (R11, R12) | E2E-PANEL-03, E2E-PANEL-04 |
| F05 → F07: cada check-in liberado soma 1 em Check-ins; um recusado não soma (R10, R12) | E2E-PANEL-03 |
| F06 → F07: após o cancelamento o painel conta estornos em Estornados e não em Receita, a listagem de parceiros omite o evento, a compra de parceiro responde `event_not_available` e o check-in mostra "Evento cancelado" (R10, R11, R12) | E2E-PANEL-04, E2E-PANEL-06 |

## E2E

**Verification mode:** Rodar o sistema completo; operá-lo pelo navegador e pela API de parceiros; verificar o que cada superfície mostra.

### Painel

#### `E2E-PANEL-01` — receita com mudança de preço
- given: um evento com lotação 2 a R$ 100,00
- when: confirmar um ingresso da vitrine e um de parceiro, mudar o preço para R$ 150,00 e a lotação para 3, confirmar mais um
- then:
  - Confirmados 3, Pendentes 0, Check-ins 0
  - Vagas disponíveis 0
  - Receita "R$ 350,00"
  - Estornados 0

#### `E2E-PANEL-02` — pendente e recusado
- given: um evento com lotação 5 a R$ 100,00
- when: comprar com cartões finais 0002 e 0003, esperar 6 segundos, abrir o painel
- then:
  - Pendentes 1, Confirmados 0
  - Vagas disponíveis 4
  - Receita "R$ 0,00"

#### `E2E-PANEL-03` — check-ins
- given: um evento com um ingresso de parceiro confirmado
- when: fazer check-in do código duas vezes
- then:
  - após o primeiro, Check-ins 1 e Confirmados 1
  - após o segundo, recusado, Check-ins continua 1
  - a consulta de parceiro mostra `checkedIn` true

#### `E2E-PANEL-04` — evento cancelado
- given: um evento com lotação 5 a R$ 50,00, um ingresso de parceiro confirmado e um pendente
- when: cancelá-lo com a resposta pendente ainda em aberto e esperar 45 segundos daquela compra
- then:
  - Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0
  - Receita "R$ 0,00"
  - Estornados 1
  - a consulta de parceiro mostra `refunded` e `cancelled`

#### `E2E-PANEL-05` — dono e lotação
- given: um evento do organizador A sem vendas
- when: mudar a lotação de 2 para 4 e abrir a página como organizador B, participante e visitante
- then:
  - A vê Vagas disponíveis 4
  - B, participante e visitante não veem nenhum número nem o nome do evento

#### `E2E-PANEL-06` — cancelado em todo lugar
- given: o evento cancelado em E2E-PANEL-04
- when: listar eventos, comprar pela API e fazer check-in do código do ingresso confirmado
- then:
  - a listagem o omite
  - a compra responde 404 `event_not_available`
  - o check-in mostra "Evento cancelado"
