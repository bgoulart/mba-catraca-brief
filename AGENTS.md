# AGENTS.md

Catraca: venda de ingressos para eventos pequenos (vitrine, área de organizador e API de parceiros). Documentação, interface e commits em português (pt-BR).

## Comandos

Rodar na raiz do repositório. Precisam apenas de Docker com Compose, Git e Node.js LTS; não há arquivo `.env`.

| Ação | Comando |
|---|---|
| Subir o produto (app e banco, com seed) | `./scripts/up.sh` |
| Derrubar tudo (produto e testes) | `./scripts/down.sh` |
| Rodar os gates (typecheck, lint e testes) | `./scripts/gates.sh` |

- O produto fica em `http://localhost:3000`; a saúde, em `/health`.
- `down.sh` mantém o volume do banco. Para começar do zero: `docker compose down --volumes`.
- O ambiente não exige variáveis. `PARTNER_API_KEY` troca a chave de parceiro e `GATEWAY_DELAY_SCALE` encurta os prazos do gateway em testes; sem elas, valem os padrões do `README.md`.
- O `up.sh` reconstrói a imagem; rode-o de novo depois de alterar o código.
- Os gates usam o projeto compose `catraca-test`, com banco efêmero e sem portas. Não rode duas execuções ao mesmo tempo, nem de worktrees diferentes: elas dividem o mesmo projeto. O mesmo vale para o produto (projeto `catraca`, porta 3000).

## Regras do projeto

- `src/domain/` contém as regras de negócio e o SQL delas; as rotas só leem a entrada, chamam o domínio e renderizam. Os dois canais de venda chamam as mesmas funções. Fora do domínio, só consultam o banco a infraestrutura (`src/db/`, `/health`) e o worker do gateway, que escolhe e marca as cobranças vencidas.
- Funções de domínio que alteram várias linhas recebem um cliente de transação (`withTransaction` em `src/db/pool.ts`).
- Cada grupo de rotas é um arquivo em `src/web/routes/` ou `src/api/`, registrado por uma linha em `src/app.ts`.
- HTML só pela tag `html` de `src/web/html.ts`, que escapa todo valor interpolado.
- Tudo sob `/organizador` já é fechado a visitantes e participantes (`requireOrganizer`). A posse do evento (R13) é conferida no domínio.
- Migrações são arquivos SQL numerados em `src/db/migrations/`, aplicados na inicialização, em ordem, uma vez. Não altere uma migração já integrada.
- A seed (`src/db/seed.ts`) precisa poder rodar de novo sem erro.
- Testes ficam em `tests/unit/` e `tests/integration/` e rodam contra um PostgreSQL real.
- Toda venda passa por `purchaseTicket`. Quem grava com base na contagem de vagas (compra, edição de lotação, cancelamento) trava antes a linha do evento com `SELECT … FOR UPDATE` (R07).
- Status de ingresso só sai de `pending` pela liquidação (`settle`) ou pelo cancelamento; a liquidação não muda ingresso que já saiu de `pending` (R11).
- Dinheiro é inteiro em centavos. Tempo é `timestamptz`; entrada e exibição usam o fuso fixo `America/Sao_Paulo`.
- IDs são strings aleatórias com prefixo (`usr_`, `evt_`, `tkt_`), geradas por `newId`.
- Quem implementa uma feature não a avalia. Relatório de avaliação commitado não se altera.

## Mapa dos artefatos

| Artefato | Caminho |
|---|---|
| Visão geral, endereços, credenciais e decisões | `README.md` |
| Brief (regras R01–R13 e fluxo do avaliador) | `docs/brief.md` |
| PRD (features, dependências, waves, critérios) | `docs/prd.md` |
| Arquivo de estado do projeto | `docs/prd_progress.json` |
| Pastas das features | `docs/F<NN>-<nome>/` |
| Spec, plano e contrato de cada feature | `spec.md`, `plan.md`, `contract.md` na pasta da feature |
| Relatórios de avaliação | `eval-report-<data>.md` na pasta da feature |
| Diários de orquestração | `orchestration-<data>.md` na pasta da feature |
| Skills dos agentes | `.claude/skills/` |

## Código

| Caminho | Conteúdo |
|---|---|
| `src/server.ts`, `src/app.ts`, `src/config.ts` | Inicialização, registro de rotas, ambiente |
| `src/db/` | Conexão, migrações, seed |
| `src/domain/` | Contas, sessões, eventos, vagas, compra, gateway, liquidação, check-in, cancelamento e painel |
| `src/api/partner.ts` | API de parceiros, sob `/api/partner` |
| `src/worker/gateway-worker.ts` | Liquida as cobranças vencidas do gateway simulado |
| `src/web/` | Layout, guardas e rotas HTML |
| `src/web/management/` | Página de gestão do evento. Cada bloco é um módulo em `sections/`, listado em `sections/index.ts` |
| `tests/` | Testes unitários e de integração; `tests/fixtures/` tem estados prontos em SQL; `tests/integration/flow.test.ts` percorre o fluxo do avaliador por HTTP |
