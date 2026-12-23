# F03. Compra de Ingressos e Gateway de Pagamento — Especificação Técnica

## 1. Visão Técnica

**O quê:** a operação única de compra usada pelos dois canais, o gateway simulado, seu worker e "Meus ingressos".

**Por quê:** R07 e R11 são garantidas aqui pela forma como as linhas são travadas e atualizadas, não por verificações nas telas.

**Incluído:** F03 do PRD. **Excluído:** rotas de parceiro (F04), check-in (F05), cancelamento (F06).

## 2. Impacto na Arquitetura

```mermaid
graph TD
  V["compra na vitrine"] --> P["domain/purchase"]
  X["API de parceiros (F04)"] --> P
  P --> DB["PostgreSQL"]
  P --> G["domain/gateway: agenda cobrança"]
  K["worker do gateway"] --> DB
  K --> S["domain/settlement"]
  S --> DB
```

## 3. Decisões Técnicas

| Decisão | Escolha | Alternativa considerada | Custo aceito |
|---|---|---|---|
| Nunca vender a mais (R07) | Uma transação: travar a linha do evento com `FOR UPDATE`, checar estado, contar ocupadas, inserir ingresso e cobrança. Read Committed, então a contagem roda depois do lock e enxerga as vendas já commitadas | Serializable com retentativas; contador com update condicional | Compras de um evento entram em fila; sem retentativa, sem divergência |
| Resposta assíncrona (R06, R08) | Linha em `gateway_charges` com vencimento e resultado; worker consulta a cada 500 ms com `FOR UPDATE SKIP LOCKED` | Timers em memória | Até 500 ms a mais; sobrevive a reinício |
| Resposta atrasada (R11) | A liquidação é `UPDATE … WHERE id = ? AND status = 'pending'` | Ler e depois gravar | Atômico contra o cancelamento |
| Atrasos | Cartões de 2–5 s: aleatório 2000–4000 ms; de 30–40 s: 31000–38000 ms; multiplicado por `GATEWAY_DELAY_SCALE` (padrão 1) | Atrasos fixos | A folga mantém a resposta dentro da faixa |
| Dados do cartão | Resultado e atraso definidos na compra; número não é guardado | Guardar o número | Nada sensível persistido |

## 4. Visão de Componentes

| Arquivo | Novo/Alterado | Propósito |
|---|---|---|
| `src/db/migrations/003_purchases.sql` | Novo | Estender `tickets`, criar `gateway_charges` |
| `src/domain/purchase.ts` | Novo | `purchaseTicket` |
| `src/domain/tickets.ts` | Novo | `getTicket`, `listByParticipant`, `findByCode` |
| `src/domain/gateway.ts` | Novo | Interface `PaymentGateway` e resultado/atraso simulados |
| `src/domain/settlement.ts` | Novo | `settle(ticketId, approved)` |
| `src/worker/gateway-worker.ts` | Novo | Processar cobranças vencidas |
| `src/web/routes/purchase.ts` | Novo | Envio da compra, "Meus ingressos" |
| `src/web/routes/storefront.ts`, `src/server.ts`, `src/config.ts` | Alterado | Formulário / estado esgotado; iniciar worker; escala de atraso |

## 5. Contratos de API

| Método | Caminho | Campos | Sucesso | Falha |
|---|---|---|---|---|
| POST | `/eventos/:id/comprar` | cardNumber | 303 `/meus-ingressos` | 422 "Cartão inválido: informe 16 dígitos"; 409 "Ingressos esgotados"; 404 "Evento indisponível" |
| GET | `/meus-ingressos` | — | ingressos próprios: evento, status, código | visitante vai para `/entrar` |

**Contrato de domínio fornecido** (consumidor: F04):
`purchaseTicket({ eventId, buyer: {userId} | {email}, cardNumber })` devolve `{ ok: true, ticket }` ou `{ ok: false, reason: 'invalid_card' | 'event_not_available' | 'sold_out' }`, verificados nessa ordem. O canal decorre do tipo de comprador.
`Ticket { id, code, eventId, status, channel, buyerUserId, buyerEmail, priceCents, checkedInAt }`.

Rótulos: pending→pendente, confirmed→confirmado, declined→recusado, cancelled→cancelado, refunded→estornado.

## 6. Modelo de Dados

**`tickets`** ganha: `code` text(8) único not null; `channel` text check (`storefront`,`partner`); `buyer_user_id` FK `users` null; `buyer_email` text not null; `price_cents` int not null; `checked_in_at` timestamptz null. A migração antes apaga linhas sem dados de venda (nenhuma pode ser real antes desta feature).

**`gateway_charges`**: `ticket_id` PK FK `tickets`; `approve` boolean; `due_at` timestamptz; `processed_at` timestamptz null. Índice parcial em `due_at` onde `processed_at is null`.

Alfabeto do código: `23456789ABCDEFGHJKMNPQRSTUVWXY`, criptograficamente aleatório, com nova tentativa em violação de unicidade.

## 7. Estratégia de Testes

| Arquivo de teste | Funções de teste |
|---|---|
| `tests/unit/gateway.test.ts` | resultado e faixa de atraso por final de cartão |
| `tests/integration/purchase.test.ts` | pendente ocupa vaga; recusa libera; preço é copiado; rascunho e cancelado recusados |
| `tests/integration/concurrency.test.ts` | 30 compras paralelas em lotação 5 dão exatamente 5 ingressos, repetido 10 vezes; compra concorrendo com redução de lotação nunca vende a mais |
| `tests/integration/settlement.test.ts` | liquidação ignora não pendentes; cobranças vencidas processadas após reinício do worker |

## Premissas

- Organizadores não compram; o formulário aparece só para participantes.
- `GATEWAY_DELAY_SCALE` menor que 1 é usado só pelos testes automatizados.
