# Contract: Check-in

*Gerado pelo spec-writer. Edições manuais são sobrescritas na regeneração.*

## Prerequisites

Estas condições descrevem o ambiente em que os itens deste contrato são exercitados. Produzi-las faz parte da entrega da feature. Depois de entregue, qualquer condição ausente interrompe a execução dos itens até ser restaurada.

**Runtime services:**
- produto subido com `./scripts/up.sh`; um navegador

**Persistent state:**
- contas da seed da F01
- dois eventos publicados do organizador A, E1 e E2, cada um com ingressos comprados pela vitrine: um `confirmed`, um `pending`, um `declined`
- um evento do organizador A no estado `cancelled` com um ingresso. Used by: UI-CHECKIN-04

**Configuration:**
- modo padrão do gateway

## Quality gates

Cada gate precisa passar para a feature ser considerada pronta.

- **gates** — `./scripts/gates.sh` — typecheck, lint e testes automatizados passam

## Coverage Manifest

| PRD Acceptance Criterion | Covered by |
|---|---|
| Um ingresso confirmado mostra "Entrada liberada" uma vez e depois "Ingresso já utilizado" (R10) | UI-CHECKIN-01 |
| Um ingresso pendente ou recusado mostra "Ingresso não confirmado" (R10) | UI-CHECKIN-02 |
| Um código desconhecido, ou de outro evento, mostra "Ingresso inválido para este evento" (R10) | UI-CHECKIN-03 |
| Em um evento cancelado, um ingresso daquele evento mostra "Evento cancelado" (R10) | UI-CHECKIN-04 |
| Dois check-ins simultâneos do mesmo código liberam a entrada só uma vez | UI-CHECKIN-05 |
| F02 → F05: o check-in na página de gestão aceita códigos só daquele evento e só do dono (R04, R10, R13) | UI-CHECKIN-03, UI-CHECKIN-06 |
| F03 → F05: um ingresso comprado e confirmado pelo fluxo de compra recebe "Entrada liberada" com o código mostrado ao comprador (R09, R10) | UI-CHECKIN-01 |

## UI

**Verification mode:** Operar a página de gestão num navegador ou enviar as mesmas requisições de formulário com a sessão do organizador; verificar a mensagem exibida.

### Check-in

**Common given:** o organizador A está na página de gestão de E1.

#### `UI-CHECKIN-01` — libera uma vez
- given: (default), com o código que o comprador vê em "Meus ingressos" do ingresso confirmado
- when: enviá-lo duas vezes, a segunda em minúsculas e com espaços nas pontas
- then:
  - primeira: "Entrada liberada"
  - segunda: "Ingresso já utilizado"

#### `UI-CHECKIN-02` — não confirmado
- given: (default)
- when: enviar o código pendente (enquanto ainda pendente) e o código recusado
- then:
  - ambos mostram "Ingresso não confirmado"

#### `UI-CHECKIN-03` — inválido para o evento
- given: (default)
- when: enviar `ZZZZZZZZ` e depois o código confirmado de E2
- then:
  - ambos mostram "Ingresso inválido para este evento"
  - o ingresso de E2 continua sem check-in

#### `UI-CHECKIN-04` — evento cancelado
- given: organizador A na página de gestão do evento cancelado
- when: enviar o código do ingresso dele
- then:
  - "Evento cancelado"

#### `UI-CHECKIN-05` — simultâneo
- given: um ingresso confirmado ainda não usado
- when: enviar 10 requisições de check-in para ele ao mesmo tempo
- then:
  - exatamente uma resposta mostra "Entrada liberada"
  - as outras nove mostram "Ingresso já utilizado"

#### `UI-CHECKIN-06` — só o dono
- given: o organizador B está logado
- when: fazer POST de check-in em E1 com um código válido
- then:
  - 404 sem dados de E1
  - o ingresso continua sem check-in
