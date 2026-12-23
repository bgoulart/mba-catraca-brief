# Contract: API de Parceiros

*Gerado pelo spec-writer. Edições manuais são sobrescritas na regeneração.*

## Prerequisites

Estas condições descrevem o ambiente em que os itens deste contrato são exercitados. Produzi-las faz parte da entrega da feature. Depois de entregue, qualquer condição ausente interrompe a execução dos itens até ser restaurada.

**Runtime services:**
- produto subido com `./scripts/up.sh`

**Persistent state:**
- contas da seed da F01
- eventos do organizador A, criados do zero para cada item com o estado e a lotação que ele declara
- um evento no estado `cancelled`. Used by: API-PURCHASE-03

**Configuration:**
- URL base `http://localhost:3000`; chave de parceiro `catraca-partner-key-local`

## Quality gates

Cada gate precisa passar para a feature ser considerada pronta.

- **gates** — `./scripts/gates.sh` — typecheck, lint e testes automatizados passam

## Coverage Manifest

| PRD Acceptance Criterion | Covered by |
|---|---|
| As três rotas devolvem exatamente os campos, status HTTP e códigos de erro do contrato | API-LIST-01, API-PURCHASE-01, API-TICKET-01 |
| Cada uma das três rotas responde 401 `unauthorized` sem chave e com chave errada | API-AUTH-01 |
| Um evento em rascunho não aparece na listagem e um publicado aparece com `priceCents` e `availableSeats` corretos (R02, R05) | API-LIST-01 |
| Um cartão "123" responde 422 `invalid_request`; um ingresso desconhecido responde 404 `ticket_not_found` | API-PURCHASE-02, API-TICKET-02 |
| Comprar evento rascunho, desconhecido ou cancelado responde 404 `event_not_available`; evento lotado responde 409 `sold_out` (R07) | API-PURCHASE-03, API-PURCHASE-04 |
| Em duas rodadas, cada uma em um evento novo de 5 lugares, 30 compras simultâneas dão exatamente 5 respostas 202 e 25 respostas 409 (R07) | API-PURCHASE-05 |
| F02 → F04: um evento criado e publicado na área de organizador aparece na listagem de parceiros com o mesmo nome, data de início e preço (R02) | API-LIST-02 |
| F03 → F04: uma compra de parceiro cria um ingresso cujo código e status, lidos pela API, seguem a resposta do gateway, e reduz `availableSeats` (R06, R08) | API-TICKET-01 |

## HTTP API

**Verification mode:** Enviar requisições HTTP com curl; verificar status, corpo e, quando declarado, respostas posteriores.

### Autenticação

#### `API-AUTH-01` — chave obrigatória
- given: o produto está rodando
- when: chamar cada uma das três rotas sem `X-Api-Key` e com o valor `errada`
- then:
  - as seis respondem 401 com `{"error":"unauthorized"}`
  - nenhum ingresso é criado

### Listagem

#### `API-LIST-01` — formato e visibilidade
- given: um evento em rascunho e um publicado com lotação 2 e preço R$ 100,00
- when: GET `/api/partner/events`
- then:
  - 200 com um array JSON
  - o item publicado tem exatamente `id`, `name`, `startsAt`, `priceCents` 10000, `availableSeats` 2
  - o rascunho não aparece

#### `API-LIST-02` — vindo da área do organizador
- given: um evento criado e publicado pelas páginas do organizador
- when: GET `/api/partner/events`
- then:
  - o nome é o do formulário
  - `startsAt` traz a mesma data e hora local com offset `-03:00`
  - `priceCents` corresponde ao preço digitado

### Compra

#### `API-PURCHASE-01` — aceita
- given: um evento publicado com vagas
- when: POST com e-mail válido e cartão `4000000000000001`
- then:
  - 202 com exatamente `ticketId`, `code`, `status` "pending"
  - os três são strings

#### `API-PURCHASE-02` — corpo inválido
- given: um id de evento desconhecido
- when: POST com `"cardNumber":"123"`, depois sem e-mail, depois com o corpo `{`
- then:
  - cada um responde 422 `{"error":"invalid_request"}`
  - nenhum ingresso é criado

#### `API-PURCHASE-03` — evento indisponível
- given: um rascunho, o evento cancelado e um id desconhecido
- when: POST de um corpo válido em cada um
- then:
  - cada um responde 404 `{"error":"event_not_available"}`

#### `API-PURCHASE-04` — evento lotado
- given: um evento publicado com lotação 1 e um ingresso pendente
- when: POST de um corpo válido
- then:
  - 409 `{"error":"sold_out"}`

#### `API-PURCHASE-05` — rajada
- given: um evento publicado novo com lotação 5; depois um segundo, também novo
- when: 30 POSTs paralelos em cada (`xargs -P 30`)
- then:
  - cada rodada dá exatamente 5 respostas 202 e 25 respostas 409
  - a listagem mostra `availableSeats` 0 logo após cada rodada

### Ingresso

#### `API-TICKET-01` — segue o gateway
- given: um evento publicado com lotação 2
- when: comprar com o cartão `4000000000000001` e fazer GET do ingresso na hora e após 5 segundos
- then:
  - o corpo tem exatamente `ticketId`, `code`, `eventId`, `status`, `checkedIn` false
  - `code` é o mesmo da resposta da compra
  - o status passa de `pending` para `confirmed`
  - a listagem mostra `availableSeats` 1

#### `API-TICKET-02` — desconhecido
- given: não existe o ingresso `tkt_inexistente`
- when: fazer GET nele
- then:
  - 404 `{"error":"ticket_not_found"}`
