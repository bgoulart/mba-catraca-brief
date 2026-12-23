# F04. API de Parceiros — Especificação Técnica

## 1. Visão Técnica

**O quê:** as três rotas JSON fixas para sistemas parceiros.

**Por quê:** o avaliador opera o produto por elas; precisam reutilizar as regras de compra da vitrine.

**Incluído:** F04 do PRD. **Excluído:** qualquer regra de negócio ou tabela nova.

## 2. Impacto na Arquitetura

```mermaid
graph TD
  P["Parceiro"] --> K["verificação do X-Api-Key"]
  K --> R["rotas api/partner"]
  R --> E["domain/events, seats"]
  R --> B["domain/purchase, tickets"]
```

## 3. Decisões Técnicas

| Decisão | Escolha | Alternativa considerada | Custo aceito |
|---|---|---|---|
| Checagem da chave | Hook no escopo `/api/partner`, antes dos erros de leitura do corpo; comparação em tempo constante | Checagem por rota | A ordem "chave primeiro" vale em todas as rotas |
| Erros | Handler próprio do escopo: toda falha vira `{"error":code}`, inclusive JSON ilegível e content type errado → 422 | Padrões do framework | O contrato fixo nunca é quebrado |
| Compra | Chama `purchaseTicket` com `{email}` | Insert separado | R07 garantida uma única vez |

## 4. Visão de Componentes

| Arquivo | Novo/Alterado | Propósito |
|---|---|---|
| `src/api/partner.ts` | Novo | Rotas, hook da chave, validação, serialização |
| `src/app.ts`, `src/config.ts` | Alterado | Registrar o escopo; `PARTNER_API_KEY` |
| `README.md` | Alterado | Chave, URL base, exemplos |

## 5. Contratos de API

Todas as rotas: cabeçalho `X-Api-Key`; 401 `{"error":"unauthorized"}`.

**GET `/api/partner/events`** → 200
```json
[{"id":"evt_8f2k","name":"Jazz no Porão","startsAt":"2026-12-05T21:00:00-03:00","priceCents":10000,"availableSeats":2}]
```

**POST `/api/partner/events/{eventId}/purchases`** com `{"buyerEmail":"ana@example.com","cardNumber":"4000000000000001"}` → 202
```json
{"ticketId":"tkt_51xq","code":"K7Q2M9XA","status":"pending"}
```

| Ordem | HTTP | `error` | Quando |
|---|---|---|---|
| 1 | 422 | `invalid_request` | corpo ilegível, campo ausente ou não string, e-mail mal formado, cartão sem 16 dígitos |
| 2 | 404 | `event_not_available` | evento desconhecido, rascunho ou cancelado |
| 3 | 409 | `sold_out` | sem vagas |

**GET `/api/partner/tickets/{ticketId}`** → 200
```json
{"ticketId":"tkt_51xq","code":"K7Q2M9XA","eventId":"evt_8f2k","status":"confirmed","checkedIn":false}
```
Id desconhecido → 404 `{"error":"ticket_not_found"}`.

## 6. Modelo de Dados

Sem mudanças.

## 7. Estratégia de Testes

| Arquivo de teste | Funções de teste |
|---|---|
| `tests/integration/partner-api.test.ts` | formatos exatos das respostas; 401 em todas as rotas; precedência de erros; rascunho oculto; 30 requisições paralelas dão 5×202 e 25×409 |

## Premissas

- Campos JSON extras são ignorados.
- A listagem é ordenada pela data de início.
