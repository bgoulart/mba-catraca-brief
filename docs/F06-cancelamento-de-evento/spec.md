# F06. Cancelamento de Evento — Especificação Técnica

## 1. Visão Técnica

**O quê:** cancelamento irreversível de um evento publicado, com a resolução dos seus ingressos.

**Por quê:** o evento e todos os ingressos precisam mudar juntos e resistir a vendas simultâneas e respostas atrasadas do gateway.

**Incluído:** F06 do PRD. **Excluído:** estorno real, notificações.

## 2. Impacto na Arquitetura

```mermaid
graph TD
  M["seção da página de gestão: cancelar"] --> R["routes/cancellation"]
  R --> C["domain/cancellation"]
  C --> DB["PostgreSQL"]
```

## 3. Decisões Técnicas

| Decisão | Escolha | Alternativa considerada | Custo aceito |
|---|---|---|---|
| Tempo | Síncrono, uma transação; concluído antes da resposta, bem dentro dos 10 s | Job em segundo plano | A requisição faz todo o trabalho; sem estado parcial |
| Corrida com compra | Travar primeiro a linha do evento, o mesmo lock da compra | Lock de tabela | A compra commita antes (e é resolvida) ou enxerga `cancelled` |
| Corrida com o gateway | Um comando: `SET status = CASE status WHEN 'confirmed' THEN 'refunded' ELSE 'cancelled' END WHERE event_id = ? AND status IN ('pending','confirmed')` | Dois updates | Uma liquidação no meio não escapa |

## 4. Visão de Componentes

| Arquivo | Novo/Alterado | Propósito |
|---|---|---|
| `src/domain/cancellation.ts` | Novo | `cancelEvent(eventId, ownerId)` |
| `src/web/routes/cancellation.ts` | Novo | Página de confirmação e envio |
| `src/web/management/sections/cancel.ts` | Novo | Botão para eventos publicados |
| `src/web/management/sections/index.ts`, `src/app.ts` | Alterado | Uma linha em cada |
| `src/web/management/sections/details.ts` | Alterado | Sem editar nem publicar quando cancelado (se a F02 ainda não ocultar) |

## 5. Contratos de API

| Método | Caminho | Sucesso | Falha |
|---|---|---|---|
| GET | `/organizador/eventos/:id/cancelar` | página de confirmação | 404 não dono |
| POST | `/organizador/eventos/:id/cancelar` | 303 para a página de gestão | 404 não dono; 409 se não publicado |

## 6. Modelo de Dados

Sem mudanças. As cobranças do gateway permanecem; a liquidação não encontra ingresso pendente.

## 7. Estratégia de Testes

| Arquivo de teste | Funções de teste |
|---|---|
| `tests/integration/cancellation.test.ts` | confirmed→refunded, pending→cancelled, declined inalterado; resposta atrasada ignorada; rascunho recusado; segundo cancelamento recusado; compra concorrendo com cancelamento não deixa pendente nem confirmado; edição após cancelar recusada |

## Premissas

- Ingressos recusados mantêm o status.
