# Catraca

Venda de ingressos para eventos pequenos: shows em bar, workshops e meetups. MVP construído por agentes a partir do [brief](docs/brief.md).

O MVP está completo: contas, gestão de eventos e vitrine, compra com gateway de pagamento simulado, API de parceiros, check-in, cancelamento e painel do evento (F01 a F07). O status de cada feature e o relatório de avaliação mais recente estão em [`docs/prd_progress.json`](docs/prd_progress.json).

## Como rodar

Pré-requisitos: Linux ou macOS com Docker (e Compose), Git e Node.js LTS. Porta 3000 livre. Nenhum arquivo `.env` e nenhuma chave de pagamento.

```sh
./scripts/up.sh      # sobe app e banco, com a seed, e espera ficarem saudáveis
./scripts/down.sh    # derruba tudo que foi iniciado (os dados do banco são mantidos)
./scripts/gates.sh   # typecheck, lint e testes automatizados, em containers
```

Para apagar também os dados e recomeçar do zero: `docker compose down --volumes`. Depois de alterar o código, rode `./scripts/up.sh` de novo, que reconstrói a imagem.

## Endereços

| O quê | Endereço |
|---|---|
| Produto (`$WEB`) | `http://localhost:3000` |
| API de parceiros (`$API`) | `http://localhost:3000` (rotas em `/api/partner`) |

## Credenciais

| Conta | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador-a@catraca.test` | `catraca123` |
| Organizador B | `organizador-b@catraca.test` | `catraca123` |
| Participante | `participante@catraca.test` | `catraca123` |

Chave de parceiro local (`$KEY`, cabeçalho `X-Api-Key`): `catraca-partner-key-local`. Pode ser trocada pela variável de ambiente `PARTNER_API_KEY`.

## API de parceiros

URL base: `http://localhost:3000`, rotas sob `/api/partner`. Toda requisição leva o cabeçalho `X-Api-Key` (localmente, `catraca-partner-key-local`).

```sh
API=http://localhost:3000
KEY=catraca-partner-key-local

# Eventos à venda (200)
curl -H "X-Api-Key: $KEY" $API/api/partner/events
# [{"id":"evt_…","name":"Jazz no Porão","startsAt":"2027-02-05T21:00:00-03:00","priceCents":10000,"availableSeats":2}]

# Comprar para um e-mail (202); o ingresso nasce pendente
curl -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
  -d '{"buyerEmail":"ana@example.com","cardNumber":"4000000000000001"}' \
  $API/api/partner/events/<eventId>/purchases
# {"ticketId":"tkt_…","code":"K7Q2M9XA","status":"pending"}

# Consultar um ingresso (200)
curl -H "X-Api-Key: $KEY" $API/api/partner/tickets/<ticketId>
# {"ticketId":"tkt_…","code":"K7Q2M9XA","eventId":"evt_…","status":"confirmed","checkedIn":false}
```

Erros respondem `{"error":"<código>"}`:

| HTTP | `error` | Quando |
|---|---|---|
| 401 | `unauthorized` | chave ausente ou errada, em qualquer rota |
| 422 | `invalid_request` | compra com corpo ilegível ou que não é JSON, campo ausente, e-mail mal formado ou cartão sem 16 dígitos |
| 404 | `event_not_available` | compra em evento desconhecido, rascunho ou cancelado |
| 409 | `sold_out` | compra em evento sem vagas |
| 404 | `ticket_not_found` | consulta de ingresso desconhecido |

Na compra, os erros são verificados na ordem da tabela.

## Gateway simulado

O resultado depende do final do número do cartão (16 dígitos; o número não é armazenado).

| Final | Resposta | Prazo |
|---|---|---|
| `0001` | aprovado | 2 a 5 s |
| `0002` | recusado | 2 a 5 s |
| `0003` | aprovado | 30 a 40 s |
| `0004` | recusado | 30 a 40 s |
| qualquer outro | recusado | 2 a 5 s |

Em ambientes de teste, a variável `GATEWAY_DELAY_SCALE` multiplica os prazos (`GATEWAY_DELAY_SCALE=0.1 ./scripts/up.sh`). Sem ela, vale a tabela.

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| PRD | [`docs/prd.md`](docs/prd.md) |
| Brief | [`docs/brief.md`](docs/brief.md) |
| Arquivo de estado | [`docs/prd_progress.json`](docs/prd_progress.json) |
| Instruções dos agentes | [`AGENTS.md`](AGENTS.md) |
| Skills dos agentes (implementar, avaliar, corrigir) | [`.claude/skills/`](.claude/skills/) |

Cada pasta de feature tem `spec.md`, `plan.md`, `contract.md`, os relatórios de avaliação `eval-report-<data>.md` e os diários de orquestração `orchestration-<data>.md`:

- [F01. Base e Contas](docs/F01-base-e-contas/)
- [F02. Gestão de Eventos e Vitrine](docs/F02-gestao-de-eventos-e-vitrine/)
- [F03. Compra de Ingressos e Gateway de Pagamento](docs/F03-compra-de-ingressos-e-gateway-de-pagamento/)
- [F04. API de Parceiros](docs/F04-api-de-parceiros/)
- [F05. Check-in](docs/F05-check-in/)
- [F06. Cancelamento de Evento](docs/F06-cancelamento-de-evento/)
- [F07. Painel do Evento](docs/F07-painel-do-evento/)

### Wave paralela

F04, F05 e F06 (wave 4 do PRD) foram implementadas ao mesmo tempo, cada uma na própria branch, e integradas à `main` por PRs:

| Feature | PR |
|---|---|
| F04. API de Parceiros | <https://github.com/bgoulart/mba-catraca-brief/pull/4> |
| F05. Check-in | <https://github.com/bgoulart/mba-catraca-brief/pull/5> |
| F06. Cancelamento de Evento | <https://github.com/bgoulart/mba-catraca-brief/pull/6> |

O primeiro commit de cada PR é anterior ao último commit dos outros dois. Os conflitos que surgiram na integração foram resolvidos na branch da feature, e os relatórios mais recentes da F05 e da F06 avaliam o código já com o merge da `main`.

## Decisões

### Stack e por quê

Node 24 com TypeScript, Fastify com HTML renderizado no servidor e PostgreSQL 17 com SQL puro, tudo em Docker Compose.

- Uma linguagem só para o app e os testes, e a máquina de quem avalia precisa apenas de Docker, Git e Node.js.
- Sem SPA: o brief não pede atualização em tempo real nem avalia o visual.
- PostgreSQL dá lock de linha, necessário para a lotação (R07), e SQL puro deixa esse lock visível no código.
- Senhas com `scrypt` do `node:crypto`; sessões em tabela, com cookie `HttpOnly`, para o logout revogar de fato.

### Como a R07 foi garantida sob concorrência

Os dois canais vendem pela mesma função, `purchaseTicket` (`src/domain/purchase.ts`). Numa única transação, ela trava a linha do evento com `SELECT … FOR UPDATE`, confere o estado, conta as vagas ocupadas (pendentes mais confirmados) e só então insere o ingresso. A edição de lotação e o cancelamento travam a mesma linha. Compras de um evento entram em fila e, em Read Committed, a contagem roda depois do lock e enxerga o que a fila já gravou.

Alternativas descartadas: Serializable, que exigiria repetir transações, e um contador na linha do evento, que poderia divergir dos ingressos.

A prova está em `tests/integration/concurrency.test.ts`: 30 compras simultâneas, cada uma com sua conexão, em 5 lugares dão exatamente 5 ingressos em 10 rodadas seguidas, e compras concorrendo com a redução de lotação nunca vendem a mais. Sem o `FOR UPDATE`, os dois testes falham (uma execução chegou a vender 23 onde cabem 5). A rajada também é exercitada pela API em `tests/integration/partner-api.test.ts` e em `tests/integration/flow.test.ts`, que percorre o fluxo do avaliador (passos 2 a 16) por HTTP.

### Como a resposta assíncrona do gateway foi implementada

A compra grava, na mesma transação do ingresso pendente, uma linha em `gateway_charges` com o resultado simulado e o vencimento, e responde sem esperar. Um worker dentro do app (`src/worker/gateway-worker.ts`) consulta a cada 500 ms as cobranças vencidas com `FOR UPDATE SKIP LOCKED` e liquida cada uma em uma transação. Como o estado está no banco, e não em timers na memória, respostas em aberto sobrevivem ao reinício. A liquidação é um `UPDATE … WHERE status = 'pending'`: uma resposta atrasada não muda ingresso que já saiu de pendente, por exemplo por cancelamento (R11).

### Como a avaliação foi isolada do implementador

Quem implementa não avalia. A skill [`implement-and-evaluate`](.claude/skills/implement-and-evaluate/SKILL.md) orquestra cada feature e não edita código: a implementação (`implement-feature`), a avaliação (`evaluator`) e a correção (`fix-runner`) rodam cada uma em um subagente novo, de contexto vazio. O avaliador parte do contrato e do produto em execução, não do relato do implementador, e exercita cada item (HTTP, navegador, banco).

Cada avaliação gera um relatório novo, com data, commit avaliado, ferramenta, modelo e veredito por item com evidência. Relatório commitado não é alterado: item reprovado, ou merge que muda o código, leva a uma nova avaliação.
