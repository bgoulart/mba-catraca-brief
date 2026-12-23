# Contract: Cancelamento de Evento

*Gerado pelo spec-writer. Edições manuais são sobrescritas na regeneração.*

## Prerequisites

Estas condições descrevem o ambiente em que os itens deste contrato são exercitados. Produzi-las faz parte da entrega da feature. Depois de entregue, qualquer condição ausente interrompe a execução dos itens até ser restaurada.

**Runtime services:**
- produto subido com `./scripts/up.sh`; um navegador; o banco acessível por `docker compose exec`

**Persistent state:**
- contas da seed da F01
- um evento publicado novo do organizador A para cada item, com lotação 5; quando declarado, um ingresso comprado com o cartão `4000000000000001` (confirmado), um com `4000000000000003` (pendente) e um com `4000000000000002` (recusado)
- um evento em rascunho do organizador A. Used by: UI-CANCEL-04

**Configuration:**
- modo padrão do gateway

## Quality gates

Cada gate precisa passar para a feature ser considerada pronta.

- **gates** — `./scripts/gates.sh` — typecheck, lint e testes automatizados passam

## Coverage Manifest

| PRD Acceptance Criterion | Covered by |
|---|---|
| Cancelar um evento publicado transforma confirmados em estornados e pendentes em cancelados em até 10 segundos (R11) | UI-CANCEL-01 |
| Depois que as respostas pendentes do gateway chegam, esses status não mudam (R11) | WRK-CANCEL-01 |
| O evento cancelado sai da vitrine, recusa compras e não pode ser editado, republicado nem cancelado de novo (R02, R11) | UI-CANCEL-02, UI-CANCEL-03 |
| Um rascunho não pode ser cancelado (R11) | UI-CANCEL-04 |
| Um evento cancelado tem zero vagas disponíveis (R05) | SVC-SEATS-01 |
| F02 → F06: cancelar pela página de gestão bloqueia novas edições do evento e o remove da vitrine (R04, R11) | UI-CANCEL-02, UI-CANCEL-03 |
| F03 → F06: um ingresso pendente no momento do cancelamento continua cancelado depois que a resposta do gateway chega (R08, R11) | WRK-CANCEL-01 |

## Service

**Verification mode:** Invocar no processo a função de contagem de vagas (consumidores: API de parceiros e painel); verificar os valores devolvidos.

### Vagas

#### `SVC-SEATS-01` — nenhuma disponível
- given: um evento cancelado pela página de gestão, lotação 5
- when: ler as vagas dele
- then:
  - disponíveis é 0
  - ocupadas é 0

## UI

**Verification mode:** Operar as páginas num navegador; verificar texto visível e status dos ingressos gravados.

### Cancelar

**Common given:** o organizador A está na página de gestão de um evento publicado.

#### `UI-CANCEL-01` — resolver ingressos
- given: (default), com os ingressos confirmado, pendente e recusado
- when: clicar em "Cancelar evento" e confirmar
- then:
  - em até 10 segundos o ingresso confirmado está `refunded`
  - o pendente está `cancelled`
  - o recusado continua `declined`
  - os compradores veem "estornado" e "cancelado" em "Meus ingressos"

#### `UI-CANCEL-02` — fora de venda
- given: (default), com a página do evento já aberta por um participante
- when: cancelar e então o participante enviar a compra
- then:
  - o evento não aparece em `/`
  - a compra mostra "Evento indisponível"
  - nenhum ingresso é criado

#### `UI-CANCEL-03` — sem mais ações
- given: (default), com o formulário de edição já aberto em outra aba
- when: cancelar, depois enviar o formulário antigo e pedir publicar e cancelar de novo
- then:
  - a página de gestão mostra cancelado sem editar, publicar ou cancelar
  - o formulário antigo mostra "Evento cancelado" e não salva nada
  - publicar e cancelar são recusados

#### `UI-CANCEL-04` — rascunho
- given: organizador A na página de gestão do rascunho
- when: fazer POST da ação de cancelar
- then:
  - 409 e o evento continua rascunho
  - não há botão "Cancelar evento"

## Worker

**Verification mode:** Disparar a entrada; observar o estado gravado após o processamento.

### Cancelar

#### `WRK-CANCEL-01` — resposta atrasada ignorada
- given: um evento cancelado enquanto um ingresso `4000000000000003` estava pendente
- when: passam 45 segundos da compra
- then:
  - o ingresso continua `cancelled`
  - o ingresso estornado continua `refunded`
