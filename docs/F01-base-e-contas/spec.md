# F01. Base e Contas — Especificação Técnica

## 1. Visão Técnica

**O quê:** estrutura da aplicação, banco, migrações, seed, cadastro/login/logout, proteção por papel, comandos de subir, derrubar e gates, e documentos de entrada dos agentes. Esta spec também fixa a arquitetura que todas as features seguintes adotam.

**Por quê:** todas as outras features dependem de um runtime, um banco e uma única forma de subir, testar e avaliar o produto.

**Incluído:** tudo da F01 no PRD. **Excluído:** eventos, ingressos, API de parceiros.

## 2. Impacto na Arquitetura

Um processo Node serve as páginas HTML renderizadas no servidor, a API de parceiros e o worker do gateway. O PostgreSQL é o único serviço com estado. Ambos rodam em Docker Compose.

```mermaid
graph TD
  B["Navegador"] --> W["rotas web (formulários HTML)"]
  P["Parceiro"] --> A["API de parceiros"]
  W --> D["serviços de domínio"]
  A --> D
  G["worker do gateway"] --> D
  D --> DB["PostgreSQL"]
```

**Convenções do projeto (valem para F02–F07)**

- `src/domain/` contém as regras de negócio e o SQL; as rotas só leem a entrada, chamam o domínio e renderizam. Os dois canais de venda chamam as mesmas funções.
- Funções de domínio que alteram várias linhas recebem um cliente de transação.
- Cada grupo de rotas é um arquivo em `src/web/routes/` ou `src/api/`, registrado por uma linha em `src/app.ts`.
- O HTML é produzido por funções de template em TypeScript que escapam todo valor interpolado.
- Migrações são arquivos SQL numerados, aplicados na inicialização, em ordem, uma vez.
- Testes ficam em `tests/unit/` e `tests/integration/` e rodam contra um PostgreSQL real.
- Dinheiro é inteiro em centavos. Tempo é `timestamptz`; entrada e exibição usam o fuso fixo `America/Sao_Paulo`.
- IDs são strings aleatórias com prefixo (`usr_`, `evt_`, `tkt_`).

## 3. Decisões Técnicas

| Decisão | Escolha | Alternativa considerada | Custo aceito |
|---|---|---|---|
| Runtime | Node 24 LTS + TypeScript, em containers | Python ou Go | Uma linguagem para app e testes |
| Camada web | Fastify com formulários renderizados no servidor | SPA em React | Sem interatividade no cliente, que o brief não pede |
| Banco | PostgreSQL 17 com `pg` e SQL puro | SQLite; um ORM | R07 precisa de lock de linha; SQL escrito à mão |
| Sessões | Token aleatório na tabela `sessions`, cookie `catraca_session` `HttpOnly`, `SameSite=Lax` | JWT | Uma consulta por requisição; logout revoga de fato |
| Senhas | `scrypt` do `node:crypto` com salt por usuário | bcrypt, argon2 | Sem dependência nativa |
| Testes | Vitest | Jest | — |

## 4. Visão de Componentes

| Arquivo | Novo/Alterado | Propósito |
|---|---|---|
| `package.json`, `tsconfig.json`, `eslint.config.js`, `vitest.config.ts`, `Dockerfile` | Novo | Build, lint, testes |
| `docker-compose.yml` | Novo | `app` (porta 3000) e `db` (volume nomeado), health checks, valores padrão de ambiente |
| `docker-compose.test.yml` | Novo | Projeto `catraca-test`: banco efêmero e executor de testes, sem portas publicadas |
| `scripts/up.sh`, `scripts/down.sh`, `scripts/gates.sh` | Novo | Subir e esperar ficar saudável; derrubar os dois projetos compose; rodar typecheck, lint e testes em containers |
| `src/server.ts`, `src/app.ts`, `src/config.ts` | Novo | Inicialização (migrar, seed, escutar), registro de rotas, ambiente |
| `src/db/pool.ts`, `src/db/migrate.ts`, `src/db/seed.ts` | Novo | Conexão e `withTransaction`, executor de migrações, seed idempotente |
| `src/db/migrations/001_accounts.sql` | Novo | `users`, `sessions` |
| `src/domain/users.ts`, `src/domain/sessions.ts` | Novo | Cadastro, verificação de senha, ciclo de sessão |
| `src/web/layout.ts`, `src/web/guards.ts`, `src/web/routes/auth.ts`, `src/web/routes/home.ts`, `src/web/routes/organizer.ts` | Novo | Casca das páginas, `requireOrganizer`, páginas de conta, páginas provisórias da vitrine e da área de organizador |
| `AGENTS.md`, `CLAUDE.md`, `README.md`, `docs/brief.md` | Novo/Alterado | Entrada dos agentes (CLAUDE.md só aponta para ele); README de entrega; o brief vai para `docs/brief.md` |

## 5. Contratos de API

Rotas de formulário HTML (sem JSON).

| Método | Caminho | Campos | Sucesso | Falha |
|---|---|---|---|---|
| GET/POST | `/cadastro` | name, email, password | 303 para `/`, cookie de sessão | 422 formulário com mensagens |
| GET/POST | `/entrar` | email, password | 303 para `/` (participante) ou `/organizador` | 401 "E-mail ou senha inválidos" |
| POST | `/sair` | — | 303 para `/`, sessão removida | — |
| GET | `/organizador*` | — | só organizador | visitante 303 para `/entrar`; participante 403 |
| GET | `/health` | — | 200 `{"ok":true}` | 503 |

## 6. Modelo de Dados

**`users`**: `id` text PK; `role` text (`organizer`, `participant`); `name` text(1–100); `email` text, único, em minúsculas; `password_hash` text; `created_at` timestamptz.

**`sessions`**: `token_hash` text PK; `user_id` FK `users` com on delete cascade; `expires_at` timestamptz (7 dias).

**Seed** (upsert por e-mail): organizador A `organizador-a@catraca.test`, organizador B `organizador-b@catraca.test`, participante `participante@catraca.test`, senha `catraca123`. Chave de parceiro local padrão: `catraca-partner-key-local` (`PARTNER_API_KEY`).

## 7. Estratégia de Testes

| Arquivo de teste | Funções de teste |
|---|---|
| `tests/integration/auth.test.ts` | cadastra e entra; rejeita e-mail duplicado; rejeita senha errada; logout revoga a sessão; participante recebe 403 e visitante é redirecionado na área de organizador |
| `tests/integration/seed.test.ts` | seed duas vezes resulta em três contas |

## Premissas

- O repositório está vazio, então toda convenção acima é uma escolha inicial baseada no padrão do ecossistema Node.
- Ainda não havia gates detectáveis; o único gate é `./scripts/gates.sh`, criado por esta feature.
- Produto e API de parceiros compartilham `http://localhost:3000`.
