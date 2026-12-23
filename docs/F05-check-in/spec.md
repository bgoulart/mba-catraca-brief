# F05. Check-in — Especificação Técnica

## 1. Visão Técnica

**O quê:** entrada do código na página de gestão, com as mensagens ordenadas da R10.

**Por quê:** um ingresso precisa admitir uma pessoa só, mesmo com dois operadores ao mesmo tempo.

**Incluído:** F05 do PRD. **Excluído:** desfazer check-in; o cancelamento em si (F06).

## 2. Impacto na Arquitetura

```mermaid
graph TD
  M["seção da página de gestão: check-in"] --> R["routes/checkin"]
  R --> C["domain/checkin"]
  C --> DB["PostgreSQL"]
```

Adiciona um módulo de seção no ponto de extensão da F02.

## 3. Decisões Técnicas

| Decisão | Escolha | Alternativa considerada | Custo aceito |
|---|---|---|---|
| Entrada dupla | `UPDATE … SET checked_in_at = now() WHERE id = ? AND status = 'confirmed' AND checked_in_at IS NULL`; zero linhas → reler e escolher a mensagem | Travar e depois checar | Sem lock; uma leitura a mais no conflito |
| Evento cancelado | O campo continua visível; vale a ordem da R10 | Substituir o campo | Um único caminho de código |

## 4. Visão de Componentes

| Arquivo | Novo/Alterado | Propósito |
|---|---|---|
| `src/domain/checkin.ts` | Novo | `checkIn(eventId, code)` → chave da mensagem |
| `src/web/routes/checkin.ts` | Novo | Proteção de dono, envio do formulário |
| `src/web/management/sections/checkin.ts` | Novo | Campo e mensagem de resultado |
| `src/web/management/sections/index.ts`, `src/app.ts` | Alterado | Uma linha em cada |

## 5. Contratos de API

**POST `/organizador/eventos/:id/checkin`**, campo `code` (sem espaços nas pontas, em maiúsculas). Sucesso 200: página de gestão com a mensagem. Evento de outro organizador: 404.

| Ordem | Condição | Mensagem |
|---|---|---|
| — | vazio | Informe o código do ingresso |
| 1 | não há ingresso com esse código neste evento | Ingresso inválido para este evento |
| 2 | evento cancelado | Evento cancelado |
| 3 | status diferente de `confirmed` | Ingresso não confirmado |
| 4 | já fez check-in | Ingresso já utilizado |
| 5 | caso contrário | Entrada liberada |

## 6. Modelo de Dados

Sem mudanças; grava `tickets.checked_in_at`.

## 7. Estratégia de Testes

| Arquivo de teste | Funções de teste |
|---|---|
| `tests/integration/checkin.test.ts` | cada mensagem na ordem; código de outro evento; 10 check-ins paralelos liberam uma vez; não dono recebe 404 |

## Premissas

- O estado cancelado é lido do registro do evento; esta feature não depende da F06.
