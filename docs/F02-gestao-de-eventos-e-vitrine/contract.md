# Contract: Gestão de Eventos e Vitrine

*Gerado pelo spec-writer. Edições manuais são sobrescritas na regeneração.*

## Prerequisites

Estas condições descrevem o ambiente em que os itens deste contrato são exercitados. Produzi-las faz parte da entrega da feature. Depois de entregue, qualquer condição ausente interrompe a execução dos itens até ser restaurada.

**Runtime services:**
- produto subido com `./scripts/up.sh`; um navegador para os itens de UI

**Persistent state:**
- contas da seed da F01: organizador A, organizador B e o participante
- um evento de A com lotação 3 e 2 ingressos ocupando vagas (um `pending`, um `confirmed`). Used by: UI-EVENT-CAPACITY-01

**Configuration:**
- endereço do produto `http://localhost:3000`; fuso `America/Sao_Paulo`

## Quality gates

Cada gate precisa passar para a feature ser considerada pronta.

- **gates** — `./scripts/gates.sh` — typecheck, lint e testes automatizados passam

## Coverage Manifest

| PRD Acceptance Criterion | Covered by |
|---|---|
| Criar ou editar evento com data de início no passado é rejeitado; lotação menor que 1 ou preço zero ou menor é rejeitado (R01) | UI-EVENT-CREATE-02, UI-EVENT-CREATE-03, UI-EVENT-EDIT-01 |
| Um evento novo é rascunho e não aparece na vitrine; depois de publicado, aparece (R02) | UI-EVENT-CREATE-01, UI-EVENT-PUBLISH-01 |
| Com mais vagas ocupadas que o novo valor, reduzir a lotação é rejeitado; aumentar é aceito (R03) | UI-EVENT-CAPACITY-01 |
| Cada evento tem uma URL própria de página de gestão com ações de editar e publicar (R04) | UI-EVENT-CREATE-01, UI-EVENT-PUBLISH-01 |
| O organizador B não lista os eventos do organizador A nem vê dados deles pela URL direta (R13) | UI-EVENT-OWNER-01 |
| F01 → F02: um evento criado pelo organizador A da seed pertence a A, aparece na lista de A e não na de B (R13) | UI-EVENT-OWNER-01 |

## UI

**Verification mode:** Operar as páginas num navegador ou enviar as mesmas requisições de formulário com sessão; verificar texto visível, status e navegação.

### Criar

**Common given:** o organizador A está logado.

#### `UI-EVENT-CREATE-01` — criar rascunho
- given: (default)
- when: enviar nome "Jazz no Porão", uma data no mês seguinte, local "Porão", lotação 2, preço "100,00"
- then:
  - a página de gestão abre numa URL própria do evento, com estado rascunho
  - a página oferece editar e publicar
  - um visitante deslogado não vê o evento em `/`

#### `UI-EVENT-CREATE-02` — data passada rejeitada
- given: (default)
- when: enviar o formulário com a data de ontem
- then:
  - aparece "A data de início precisa estar no futuro"
  - nenhum evento entra na lista de A

#### `UI-EVENT-CREATE-03` — números inválidos rejeitados
- given: (default)
- when: enviar lotação 0 e preço "0"
- then:
  - aparece uma mensagem ao lado de cada campo
  - nenhum evento é adicionado

### Editar

#### `UI-EVENT-EDIT-01` — data passada rejeitada na edição
- given: organizador A na página de gestão de um evento futuro próprio
- when: salvar uma data no passado
- then:
  - aparece "A data de início precisa estar no futuro"
  - a data guardada não muda

### Publicar

#### `UI-EVENT-PUBLISH-01` — publicar
- given: organizador A na página de gestão de um rascunho próprio
- when: clicar em publicar
- then:
  - o estado mostra publicado
  - um visitante deslogado vê nome, data, local e preço em `/`
  - publicar não é mais oferecido

### Lotação

#### `UI-EVENT-CAPACITY-01` — ocupação limita a lotação
- given: organizador A na página de gestão do evento com 2 vagas ocupadas
- when: salvar lotação 1 e depois salvar lotação 5
- then:
  - o primeiro salvamento mostra "A lotação não pode ser menor que as vagas ocupadas"
  - a lotação continua 3 após o primeiro
  - o segundo salvamento é aceito

### Posse

#### `UI-EVENT-OWNER-01` — outro organizador
- given: um evento criado pelo organizador A, e o organizador B logado
- when: abrir a lista de B e depois a URL de gestão do evento de A
- then:
  - o evento não está na lista de B e está na de A
  - a URL responde 404 sem nome, número ou ingresso do evento
  - um pedido de editar ou publicar feito por B não muda nada
