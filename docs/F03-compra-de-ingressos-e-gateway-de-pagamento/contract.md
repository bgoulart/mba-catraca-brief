# Contract: Compra de Ingressos e Gateway de Pagamento

*Gerado pelo spec-writer. Edições manuais são sobrescritas na regeneração.*

## Prerequisites

Estas condições descrevem o ambiente em que os itens deste contrato são exercitados. Produzi-las faz parte da entrega da feature. Depois de entregue, qualquer condição ausente interrompe a execução dos itens até ser restaurada.

**Runtime services:**
- produto subido com `./scripts/up.sh`; um navegador para os itens de UI; o banco acessível por `docker compose exec`

**Persistent state:**
- contas da seed da F01
- eventos publicados do organizador A, criados do zero para cada item com a lotação que o item declara, preço R$ 100,00, data no mês seguinte
- um evento em rascunho e um cancelado do organizador A. Used by: SVC-PURCHASE-02

**Configuration:**
- modo padrão do gateway (`GATEWAY_DELAY_SCALE` não definido)

## Quality gates

Cada gate precisa passar para a feature ser considerada pronta.

- **gates** — `./scripts/gates.sh` — typecheck, lint e testes automatizados passam

## Coverage Manifest

| PRD Acceptance Criterion | Covered by |
|---|---|
| Uma compra na vitrine com cartão final 0001 nasce pendente, fica confirmada em até 5 segundos e aparece em "Meus ingressos" com evento, status e código (R06, R08, R09) | UI-BUY-01 |
| Um ingresso pendente ocupa vaga; a recusa marca "recusado" e libera a vaga (R05, R06, R08) | UI-BUY-02 |
| A resposta da compra chega antes da resposta do gateway para cartão final 0003 ou 0004 (R06) | UI-BUY-03 |
| Sem vagas, a vitrine mostra "Ingressos esgotados" (R07) | UI-BUY-04 |
| 30 operações de compra simultâneas em um evento de 5 lugares criam exatamente 5 ingressos, em pelo menos 5 rodadas seguidas (R07) | SVC-PURCHASE-01 |
| Um cartão sem 16 dígitos não cria ingresso | UI-BUY-05 |
| Todos os códigos de ingresso são únicos (R09) | SVC-PURCHASE-03 |
| Um ingresso pendente ainda recebe a resposta do gateway depois que o produto reinicia (R08) | WRK-SETTLE-01 |
| F01 → F03: um ingresso comprado por um participante recém-cadastrado aparece em "Meus ingressos" dele e de nenhum outro participante (R09) | UI-BUY-06 |
| F02 → F03: a compra guarda o preço atual do evento, respeita a lotação e é recusada para rascunho; uma mudança de preço posterior não altera o valor guardado (R02, R03) | SVC-PURCHASE-02, SVC-PURCHASE-04 |

## Service

**Verification mode:** Invocar `purchaseTicket` no processo (consumidor: a API de parceiros) contra o banco em execução; verificar o resultado e as linhas gravadas.

### Compra

#### `SVC-PURCHASE-01` — concorrência
- given: um evento publicado novo com lotação 5, repetido por 5 rodadas
- when: 30 compras são invocadas ao mesmo tempo
- then:
  - exatamente 5 têm sucesso
  - 25 devolvem `sold_out`
  - existem exatamente 5 ingressos para o evento

#### `SVC-PURCHASE-02` — evento indisponível
- given: o rascunho e o evento cancelado
- when: comprar em cada um
- then:
  - ambos devolvem `event_not_available`
  - nenhum ingresso é gravado

#### `SVC-PURCHASE-03` — códigos únicos
- given: os ingressos produzidos por SVC-PURCHASE-01
- when: os códigos são comparados
- then:
  - não há dois iguais
  - cada um tem 8 caracteres sem 0, 1, I, L, O ou Z

#### `SVC-PURCHASE-04` — preço fotografado
- given: um evento publicado a R$ 100,00 com um ingresso comprado
- when: o preço muda para R$ 150,00 e outro ingresso é comprado
- then:
  - o primeiro ingresso mantém 10000 centavos
  - o segundo guarda 15000 centavos

## UI

**Verification mode:** Operar as páginas num navegador; verificar texto visível e navegação, recarregando para ver status novos.

### Comprar

**Common given:** um participante está logado.

#### `UI-BUY-01` — compra aprovada
- given: (default), em um evento publicado com vagas
- when: comprar com o cartão `4000000000000001`
- then:
  - "Meus ingressos" mostra nome do evento, status "pendente" e um código
  - recarregando em até 5 segundos, aparece "confirmado"

#### `UI-BUY-02` — recusa libera a vaga
- given: (default), em um evento publicado com lotação 1
- when: comprar com o cartão `4000000000000002`
- then:
  - enquanto pendente, a página do evento mostra "Ingressos esgotados"
  - em até 5 segundos o ingresso mostra "recusado"
  - a página do evento volta a oferecer a compra

#### `UI-BUY-03` — sem esperar o gateway
- given: (default), em um evento publicado com vagas
- when: comprar com o cartão `4000000000000003`
- then:
  - a resposta chega em menos de 2 segundos
  - o ingresso mostra "pendente"
  - em até 40 segundos mostra "confirmado"

#### `UI-BUY-04` — esgotado
- given: (default), com a página do evento aberta enquanto há vagas, e a última vaga então tomada por outro participante
- when: enviar a compra
- then:
  - aparece "Ingressos esgotados"
  - nenhum ingresso é adicionado

#### `UI-BUY-05` — cartão inválido
- given: (default), em um evento publicado
- when: enviar o cartão "123"
- then:
  - aparece "Cartão inválido: informe 16 dígitos"
  - nenhum ingresso é criado

#### `UI-BUY-06` — só os próprios ingressos
- given: um participante recém-cadastrado e o participante da seed
- when: o novo compra e depois cada um abre "Meus ingressos"
- then:
  - o participante novo vê o ingresso
  - o participante da seed não vê

## Worker

**Verification mode:** Disparar a entrada; observar o estado gravado após o processamento.

### Liquidar

#### `WRK-SETTLE-01` — sobrevive ao reinício
- given: um ingresso pendente comprado com o cartão `4000000000000003`
- when: reiniciar o container da aplicação antes do vencimento da resposta
- then:
  - em até 45 segundos da compra o ingresso está `confirmed`
