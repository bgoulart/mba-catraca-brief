# Catraca

Venda de ingressos para eventos pequenos: shows em bar, workshops e meetups. MVP construído por agentes a partir do [brief](docs/brief.md).

**Estado:** a base e as contas (F01) e a gestão de eventos com a vitrine (F02) estão implementadas. Compra, API de parceiros, check-in, cancelamento e painel chegam nas features F03 a F07. O estado de cada uma está em [`docs/prd_progress.json`](docs/prd_progress.json).

## Como rodar

Pré-requisitos: Linux ou macOS com Docker (e Compose), Git e Node.js LTS. Porta 3000 livre. Nenhum arquivo `.env` e nenhuma chave de pagamento.

```sh
./scripts/up.sh      # sobe app e banco, com a seed, e espera ficarem saudáveis
./scripts/down.sh    # derruba tudo que foi iniciado (os dados do banco são mantidos)
./scripts/gates.sh   # typecheck, lint e testes automatizados, em containers
```

## Endereços

| O quê | Endereço |
|---|---|
| Produto (`$WEB`) | `http://localhost:3000` |
| API de parceiros (`$API`) | `http://localhost:3000` (rotas em `/api/partner`, entregues pela F04) |

## Credenciais

| Conta | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador-a@catraca.test` | `catraca123` |
| Organizador B | `organizador-b@catraca.test` | `catraca123` |
| Participante | `participante@catraca.test` | `catraca123` |

Chave de parceiro local (`$KEY`, cabeçalho `X-Api-Key`): `catraca-partner-key-local`. Pode ser trocada pela variável de ambiente `PARTNER_API_KEY`.

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| PRD | [`docs/prd.md`](docs/prd.md) |
| Brief | [`docs/brief.md`](docs/brief.md) |
| Arquivo de estado | [`docs/prd_progress.json`](docs/prd_progress.json) |
| Instruções dos agentes | [`AGENTS.md`](AGENTS.md) |

Cada pasta de feature tem `spec.md`, `plan.md`, `contract.md` e, depois de avaliada, os relatórios `eval-report-<data>.md`:

- [F01. Base e Contas](docs/F01-base-e-contas/)
- [F02. Gestão de Eventos e Vitrine](docs/F02-gestao-de-eventos-e-vitrine/)
- [F03. Compra de Ingressos e Gateway de Pagamento](docs/F03-compra-de-ingressos-e-gateway-de-pagamento/)
- [F04. API de Parceiros](docs/F04-api-de-parceiros/)
- [F05. Check-in](docs/F05-check-in/)
- [F06. Cancelamento de Evento](docs/F06-cancelamento-de-evento/)
- [F07. Painel do Evento](docs/F07-painel-do-evento/)

PRs da wave paralela: ainda não abertos (a wave paralela é a F04, F05 e F06).

## Decisões

- **Stack:** Node 24 com TypeScript, Fastify com HTML renderizado no servidor e PostgreSQL 17 com SQL puro, tudo em Docker Compose. Uma linguagem só para app e testes; sem SPA, que o brief não pede; um banco com lock de linha, necessário para a lotação (R07). Senhas com `scrypt` do `node:crypto`; sessões em tabela, com cookie `HttpOnly`, para o logout revogar de fato.
- **R07 sob concorrência:** a documentar com a F03.
- **Resposta assíncrona do gateway:** a documentar com a F03.
- **Isolamento da avaliação:** cada feature é avaliada contra o seu contrato por um agente de contexto separado do implementador; os relatórios ficam na pasta da feature.
