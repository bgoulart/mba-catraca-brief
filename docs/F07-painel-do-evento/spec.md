# F07. Painel do Evento — Especificação Técnica

## 1. Visão Técnica

**O quê:** os seis números da R12 na página de gestão.

**Por quê:** é onde venda, check-in e cancelamento se encontram, por isso também carrega as verificações de integração de ponta a ponta.

**Incluído:** F07 do PRD. **Excluído:** histórico, gráficos, atualização ao vivo.

## 2. Impacto na Arquitetura

```mermaid
graph TD
  M["seção da página de gestão: painel"] --> D["domain/dashboard"]
  D --> S["domain/seats"]
  D --> DB["PostgreSQL"]
```

## 3. Decisões Técnicas

| Decisão | Escolha | Alternativa considerada | Custo aceito |
|---|---|---|---|
| Agregação | Uma consulta com `count(*) FILTER` e `sum(price_cents) FILTER (WHERE status = 'confirmed')` | Contadores armazenados | Retrato consistente; não diverge |
| Vagas disponíveis | `getSeatCounts` na mesma transação (repeatable read) | Recalcular | Uma única definição de R05 |

## 4. Visão de Componentes

| Arquivo | Novo/Alterado | Propósito |
|---|---|---|
| `src/domain/dashboard.ts` | Novo | `getDashboard(eventId)` |
| `src/web/management/sections/dashboard.ts` | Novo | Seis números rotulados |
| `src/web/management/sections/index.ts` | Alterado | Uma linha |

## 5. Contratos de API

Sem rotas novas; o painel faz parte de `GET /organizador/eventos/:id`, sob a checagem de dono da F02. Rótulos, exatamente: Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita, Estornados. A receita é formatada como `R$ 350,00`.

| Número | Definição |
|---|---|
| Confirmados | status `confirmed` |
| Pendentes | status `pending` |
| Check-ins | `confirmed` com `checked_in_at` |
| Vagas disponíveis | R05 |
| Receita | soma de `price_cents` dos `confirmed` |
| Estornados | status `refunded` |

## 6. Modelo de Dados

Sem mudanças.

## 7. Estratégia de Testes

| Arquivo de teste | Funções de teste |
|---|---|
| `tests/integration/dashboard.test.ts` | status misturados e dois preços; com check-in conta duas vezes; evento cancelado zera |
| `tests/integration/flow.test.ts` | o fluxo do avaliador de `docs/brief.md`, passos 2–16, por HTTP com atrasos do gateway reduzidos |

## Premissas

- O teste de fluxo completo fica aqui porque esta é a única feature que depende de todas as outras.
