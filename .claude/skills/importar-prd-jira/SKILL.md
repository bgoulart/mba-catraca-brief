---
name: importar-prd-jira
description: Importa para o Jira a estrutura gerada por prd-writer e spec-writer, dentro de um épico que o usuário informa (o épico nunca é criado pela skill): o PRD vira a descrição do épico, cada wave vira uma task (com o resumo das features da wave) e cada feature F0X vira uma subtask da task da wave, com descrição (resumo do spec, critérios de aceite, fases do plan, links para os docs, dependências), labels, prioridade e links de dependência. Reaproveita e atualiza o que já existe e cria só o que falta. Use quando o usuário chamar /importar-prd-jira ou pedir para "importar o PRD para o Jira", "criar tasks e subtasks no Jira" a partir de uma pasta de docs e de um épico existente.
---

# Importar PRD para o Jira

Lê a pasta de docs gerada por `prd-writer` e `spec-writer` e cria (ou atualiza) no Jira, **dentro de um épico que o usuário informa**:

| Docs | Jira |
|---|---|
| PRD | **Épico existente**, informado pelo usuário (nunca é criado; só a **descrição** é preenchida com o PRD) |
| Wave (onda de execução) | **Task**, filha do épico, com o resumo das features da wave na descrição |
| Feature F0X | **Subtask**, filha da task da wave |

A hierarquia é sempre **Épico → Task (wave) → Subtask (feature)**. Esta skill não usa Story.

O épico é **obrigatório** e **sempre passado pelo usuário**: esta skill nunca cria o épico. Ver [Entrada](#entrada).

É o passo que antecede `/implementar-epico`, que depois encontra tudo no Jira por código e nome, usando o mesmo épico. Esta skill **só escreve no Jira**: não altera arquivos do repositório, não grava arquivo de estado, não faz commit, push nem PR.

## Visão geral do fluxo

Os blocos correspondem aos passos abaixo.

```mermaid
flowchart TD
    E["Entrada<br/>pasta dos docs e épico do Jira<br/>(pergunta a pasta se faltar)"]
    EE{"Épico foi passado?"}
    EQ["Pergunta o épico ao usuário"]
    ER{"O usuário tem<br/>o épico?"}
    ES(["Não é possível continuar<br/>sem o épico<br/>a skill não cria o épico<br/>não escreve nada no Jira"])
    P1["Passo 1 — Valida a pasta<br/>PRD, prd_progress.json e subpastas F0X<br/>com spec.md, plan.md e contract.md<br/>se faltar algo: PARA e avisa, sem escrever no Jira"]
    P2["Passo 2 — Lê os docs<br/>PRD → descrição do épico<br/>wave → task (com resumo das features)<br/>F0X → subtask (resumo, critérios de aceite,<br/>fases do plan, dependências, caminhos dos docs)<br/>labels e prioridade"]
    P3["Passo 3 — Confere o Jira<br/>épico existe e é do tipo Epic<br/>tipos de issue do projeto<br/>(Task e Subtask devem existir)<br/>nomes de prioridade<br/>tipo de link de dependência"]
    P4["Passo 4 — Procura o que já existe<br/>dentro do épico informado<br/>por código (F01) e depois por nome<br/>classifica: criar, atualizar, igual ou ambíguo<br/>(inclui a descrição do épico)"]
    P5["Passo 5 — Mostra o plano<br/>tabela com ações, avisos e totais<br/>ESPERA o ok do usuário<br/>(resolve os itens ambíguos)"]
    P6["Passo 6 — Escreve no Jira<br/>0. descrição do épico (PRD)<br/>1. tasks das waves, sob o épico<br/>2. subtasks das features, sob a task da wave<br/>3. links 'is blocked by' entre as features"]
    P7["Passo 7 — Relatório<br/>chaves criadas, atualizadas e iguais<br/>falhas e pendências"]
    FIM(["Fim"])

    E --> EE
    EE -- sim --> P1
    EE -- não --> EQ --> ER
    ER -- sim, informa a chave --> P1
    ER -- não --> ES
    P1 --> P2 --> P3 --> P4 --> P5 --> P6 --> P7 --> FIM
    P3 -. épico não existe ou não é Epic .-> ES
```

## Regras

- Tudo que for escrito no Jira (títulos, descrições, comentários) fica em **português do Brasil**. Termos técnicos e identificadores (`F01`, nomes de endpoints, `API-CREATE-01`) ficam como estão nos docs. Não traduza nem invente conteúdo: copie e resuma do que está nos docs.
- **Nunca crie o épico.** Do épico informado, a skill altera **somente a descrição** (com o PRD, passo 6) e nada mais: título, status, labels e prioridade ficam como estão. Se a descrição já tiver conteúdo escrito à mão, preserve-o (ver passo 4).
- Nenhuma issue (épico, task de wave ou subtask de feature) pode ficar só com título: toda descrição criada ou atualizada é preenchida conforme o passo 2.
- **Nunca** apague issues, comentários, links ou labels existentes.
- **Nada é escrito no Jira antes do ok do usuário** (passo 5).
- Escreva só no Jira. Nada no Linear.

## Entrada

Texto livre: o caminho da pasta dos docs (ex.: `docs/cadastro-colaborador`) e a chave do épico do Jira (padrão `ABC-123`). Exemplo: `/importar-prd-jira docs/cadastro-colaborador GRH-10`. O projeto Jira é o do épico: não peça a chave do projeto.

- Faltou a pasta dos docs → pergunte ao usuário (só isso, nesta mensagem).
- **O épico é obrigatório.** Sem ele o fluxo não continua:
  1. **Épico passado** → continue.
  2. **Épico não passado** → **pergunte** a chave do épico ao usuário. Não siga adiante enquanto não houver resposta.
  3. **Perguntou e o usuário não tem o épico** (diz que não existe, não sabe a chave ou não responde com uma chave) → **pare**: informe que não é possível continuar sem o épico e que ele precisa ser criado antes, no Jira. Não crie o épico por conta própria e não escreva nada no Jira.

Pergunte só o que faltar, **uma pergunta por vez**: faça a primeira, espere a resposta e só então faça a seguinte. Nunca junte a pasta dos docs e o épico na mesma mensagem. Ordem: primeiro a pasta dos docs, depois o épico.

## Passo 1 — Validar a pasta

A pasta precisa conter:

- o PRD (`*-prd.md`);
- `prd_progress.json` (campos por feature: `name`, `priority`, `wave`, `dependencies`);
- subpastas `F<N>-*`, cada uma com `spec.md`, `plan.md` e `contract.md`.

Se faltar **qualquer** arquivo, em qualquer feature: **pare e avise** o que falta e sugira `prd-writer` (PRD) ou `spec-writer` (spec/plan/contract). Não importe só o que está completo e não escreva nada no Jira.

## Passo 2 — Ler os docs

Monte, a partir dos docs, a estrutura em memória (nada é escrito ainda):

**Épico:** é o épico existente, informado pelo usuário; não é criado, e só a descrição é preenchida.
- Descrição: o **PRD inteiro** (`*-prd.md`), seções 1 a 9, em markdown, na ordem do arquivo, sem reescrever nem resumir (títulos, tabelas e checklists incluídos).
- Blocos ` ```mermaid ` ficam de fora (o Jira não renderiza); a informação já está nas tabelas e listas ao redor.
- Limite de 32.000 caracteres na descrição. Se o PRD passar disso, avise no plano e proponha cortar as seções menos úteis ao desenvolvedor (por exemplo "Público-Alvo" e "Perfil Comportamental"), nunca as de Funcionalidades e Critérios de Aceite.

**Tasks (waves)**
- As waves vêm do campo `wave` de cada feature em `prd_progress.json`; a seção "Ondas de Execução" do PRD descreve o objetivo de cada uma.
- Título: `Wave N — <tema>`, onde `<tema>` é o resumo curto das features da wave.
- Descrição, em markdown:
  1. **Objetivo** da wave.
  2. **Features desta wave**: uma subseção `### F0X — nome (CHAVE-JIRA)` por feature, com prioridade e dependências e 3–5 bullets resumindo o que a feature entrega (endpoints, regras principais, códigos de erro relevantes), tirados de "Funcionalidades" do PRD. A chave Jira da feature só existe depois de criada: na criação da task da wave deixe sem chave e preencha ao fim do passo 6 (ou use só `F0X — nome`).
  3. **Ordem de execução**: depois de qual wave começa, o que pode rodar em paralelo e o que depende desta.

**Subtasks (features)** — uma por subpasta `F0X`
- Título: `F0X — <nome da feature>`.
- Descrição, nesta ordem:
  1. **Resumo**: 2–4 frases tiradas da seção da feature em "Funcionalidades" do PRD ou da "Visão Técnica Geral" do `spec.md`.
  2. **Critérios de aceite**: os critérios da feature na seção "Critérios de Aceite" do PRD, como checklist.
  3. **Fases de implementação**: as fases do `plan.md` (`Fase N: nome`), em lista numerada. As fases **não** viram subtasks.
  4. **Dependências e ordem**: wave, prioridade e as features de que depende (`F01`, `F02`).
  5. **Documentos**: caminhos relativos no repositório de `spec.md`, `plan.md` e `contract.md` (ex.: `docs/cadastro-colaborador/F02-cadastro-de-colaborador/spec.md`), em texto, sem URL.
- **Labels**: o nome da pasta do PRD (ex.: `cadastro-colaborador`), `wave-N` e o código da feature em minúsculas (`f02`). Labels não podem ter espaços.
- **Prioridade**: do campo `priority` de `prd_progress.json`: `1` → Highest, `2` → High, `3` → Medium, `4` → Low.
- **Dependências**: o campo `dependencies` de `prd_progress.json`.

## Passo 3 — Conferir o Jira

Use o conector Atlassian disponível na sessão (buscar issue, buscar por JQL, criar issue, editar issue, criar link entre issues). Se alguma operação não for uma ferramenta direta, use `discover` e o `execute*` do conector. Obtenha o `cloudId` uma única vez.

1. Busque o **épico** pela chave informada. Se a chave não existir ou a issue não for do tipo `Epic`, **pare e avise**, como no caso de usuário sem épico (a skill não cria o épico). O projeto Jira é o projeto do épico.
2. Descubra os tipos de issue disponíveis nesse projeto. Os nomes podem estar localizados (ex.: `Tarefa` = Task); use o nome exato do projeto. As waves são **Task** (filhas do épico) e as features são **Subtask** (`subtask: true`, filhas da task da wave). Se faltar Task ou Subtask, **pare e avise**.
3. Confirme os **nomes de prioridade** disponíveis no projeto. Se algum do mapeamento não existir, use o mais próximo e avise no plano.
4. Descubra o tipo de link de dependência (`Blocks` / "is blocked by") em `getIssueLinkTypes`. Se não existir, avise e pule os links.

## Passo 4 — Procurar o que já existe

Para cada item, busque por JQL **dentro do épico informado** e classifique:

- **Descrição do épico:** vazia → **Criar** (preencher); já igual ao PRD → **Igual**; com texto diferente → **Atualizar**, preservando o texto existente numa seção `Notas existentes` no fim.
- **Task da wave:** filha do épico, com `Wave N` no título.
- **Feature (Subtask):** filha das tasks de wave do épico, pelo **código** (`F01`) no título; se não achar, pelo **nome** da feature. A busca é por código e nome, não só por label.

Classifique cada item em:
- **Criar**: não existe.
- **Atualizar**: existe, e título, descrição, labels ou prioridade diferem do que os docs dizem.
- **Igual**: existe e já bate com os docs.
- **Ambíguo**: mais de um candidato. **Não escolha**: liste os candidatos no plano e pergunte ao usuário no passo 5.

Atualizar significa **sobrescrever o título, a descrição, a prioridade e acrescentar labels** (labels existentes ficam). Se a descrição existente tiver conteúdo que não vem dos docs (por exemplo, texto escrito à mão), preserve esse texto: coloque-o numa seção `Notas existentes` no fim da nova descrição.

## Passo 5 — Mostrar o plano e esperar o ok

Mostre uma tabela única:

| Nível | Item | Ação | Chave existente | Observação |
|---|---|---|---|---|

com a descrição do épico, cada task de wave, cada subtask de feature e cada link de dependência, mais os itens ambíguos e os avisos (prioridade substituída, tipo de link ausente, PRD acima do limite de caracteres...). Termine com o total: `X a criar, Y a atualizar, Z iguais`.

**Espere o ok do usuário** antes de escrever qualquer coisa. Aceite ajustes (por exemplo, escolher entre candidatos ambíguos) e reapresente o plano se ele mudar.

## Passo 6 — Escrever no Jira

Siga esta ordem, porque cada nível precisa do anterior:

0. **Épico:** atualize só a descrição, com o PRD (passo 2). Use o formato markdown do conector.
1. **Tasks das waves:** crie ou atualize cada uma, com `parent` = épico informado e a descrição com o resumo das features (passo 2).
2. **Features:** crie ou atualize cada uma como **Subtask**, com `parent` = task da wave, descrição, labels e prioridade. Se o Jira recusar o `parent`, não mude o tipo por conta própria: pare e pergunte ao usuário.
3. **Links de dependência:** para cada dependência `F0X` depende de `F0Y`, crie o link "F0X is blocked by F0Y" entre as features (a feature bloqueadora é a `inwardIssue`, a bloqueada é a `outwardIssue`). Antes de criar, confira se o link já existe; não duplique.
4. **Chaves nas tasks das waves:** com as chaves das subtasks criadas, atualize a descrição de cada task de wave para incluir `(CHAVE-JIRA)` ao lado de `F0X`.

Se uma chamada falhar, registre o erro, **continue com os itens independentes** e reporte a falha no fim. Não repita uma criação sem antes buscar de novo, para não duplicar issues.

## Passo 7 — Relatório

Mostre:

| Nível | Chave | Título | Resultado |
|---|---|---|---|

com `criado`, `atualizado`, `igual` ou `falhou (motivo)` para o épico (descrição), cada task de wave, subtask de feature e link. Lembre que o `/implementar-epico` deve receber a chave do mesmo épico, e informe o que ficou pendente (itens ambíguos não resolvidos, links não criados, falhas).
