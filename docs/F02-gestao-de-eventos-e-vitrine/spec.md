# F02. Gestão de Eventos e Vitrine — Especificação Técnica

## 1. Visão Técnica

**O quê:** criar/editar/publicar evento, lista e página de gestão do organizador, vitrine pública e contagem de vagas.

**Por quê:** venda, check-in, cancelamento e painel leem o registro do evento e a página de gestão construídos aqui.

**Incluído:** F02 do PRD, mais a tabela `tickets` mínima para contar vagas ocupadas (R05) e já fazer a R03 valer. **Excluído:** compra (F03), cancelamento (F06).

## 2. Impacto na Arquitetura

```mermaid
graph TD
  O["rotas do organizador"] --> E["domain/events"]
  S["rotas da vitrine"] --> E
  E --> C["domain/seats"]
  E --> DB["PostgreSQL"]
  C --> DB
```

Segue as convenções da F01.

**Pontos de extensão para a wave 4:** a página de gestão renderiza uma lista ordenada de módulos de seção em `src/web/management/sections/`. Uma feature posterior adiciona um arquivo e uma linha em `sections/index.ts`, sem editar a página. Isso evita conflito entre F05 e F06.

## 3. Decisões Técnicas

| Decisão | Escolha | Alternativa considerada | Custo aceito |
|---|---|---|---|
| Edição simultânea a uma compra | Lock da linha do evento (`SELECT … FOR UPDATE`) antes de ler a ocupação e gravar | Coluna de versão otimista | Serializa as escritas por evento |
| Contagem de vagas | Sempre calculada a partir de `tickets` | Coluna contadora | Uma consulta por leitura; não diverge |
| Verificação de dono | Toda consulta filtra por `owner_id`; sem resultado é 404 | 403 | Não revela que o evento existe (R13) |

## 4. Visão de Componentes

| Arquivo | Novo/Alterado | Propósito |
|---|---|---|
| `src/db/migrations/002_events.sql` | Novo | `events`, `tickets` mínima |
| `src/domain/events.ts` | Novo | Validação, criar, atualizar, publicar, listar por dono, listar à venda, buscar do dono |
| `src/domain/seats.ts` | Novo | `getSeatCounts(db, eventId)` → occupied, available |
| `src/web/routes/organizer.ts` | Alterado | Lista, novo, página de gestão, editar, publicar |
| `src/web/routes/storefront.ts` | Novo | `/` e `/eventos/:id` (substitui `home.ts`) |
| `src/web/management/page.ts`, `sections/index.ts`, `sections/details.ts` | Novo | Página de gestão por seções |

## 5. Contratos de API

| Método | Caminho | Campos | Sucesso | Falha |
|---|---|---|---|---|
| GET | `/`, `/eventos/:id` | — | só eventos publicados | 404 no detalhe de rascunho ou cancelado |
| GET | `/organizador` | — | eventos próprios e link "novo evento" | proteção da F01 |
| GET/POST | `/organizador/eventos/novo` | name, startsAt, venue, capacity, price | 303 para a página de gestão | 422 com mensagens |
| GET | `/organizador/eventos/:id` | — | página de gestão | 404 "Evento não encontrado" |
| POST | `/organizador/eventos/:id/editar` | mesmos campos | 303 | 422; 409 "Evento cancelado" |
| POST | `/organizador/eventos/:id/publicar` | — | 303 | 404; 409 se não for rascunho |

`startsAt` vem de `datetime-local` e é lido em `America/Sao_Paulo`. `price` aceita `100`, `100,00` ou `100.00` e é guardado em centavos.

**Contrato de domínio fornecido:** `Event { id, ownerId, name, startsAt, venue, capacity, priceCents, state }`, `state ∈ draft|published|cancelled`; `getSeatCounts` devolve `{ occupied, available }`, com `available = 0` quando cancelado.

## 6. Modelo de Dados

**`events`**: `id` text PK; `owner_id` FK `users`; `name` text(1–120); `starts_at` timestamptz; `venue` text(1–200); `capacity` int check 1–100000; `price_cents` int check > 0; `state` text check (`draft`,`published`,`cancelled`) default `draft`; `created_at`. Índice em `owner_id` e em `state`.

**`tickets`** (estendida pela F03): `id` text PK; `event_id` FK `events`; `status` text check (`pending`,`confirmed`,`declined`,`cancelled`,`refunded`); `created_at`. Índice em `(event_id, status)`.

## 7. Estratégia de Testes

| Arquivo de teste | Funções de teste |
|---|---|
| `tests/unit/event-validation.test.ts` | rejeita data passada, lotação 0, preço 0; lê os formatos de preço |
| `tests/integration/events.test.ts` | rascunho oculto até publicar; lotação não cai abaixo das ocupadas; outro organizador recebe 404 ao ver, editar e publicar |

## Premissas

- A tabela `tickets` mínima é criada aqui, uma feature antes do que a posse dos dados no PRD sugere, para que R03 e a contagem de vagas sejam verificáveis sem a F03.
- Eventos já iniciados continuam listados enquanto publicados; o brief não pede que sejam ocultados.
- "Cancelado" é um estado definido aqui e gravado só pela F06.
