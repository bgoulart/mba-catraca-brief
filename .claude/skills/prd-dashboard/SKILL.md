---
name: prd-dashboard
description: Abre numa nova aba do Chrome o painel de status do PRD em andamento (waves, features, ciclos, falhas, diários e relatórios), lendo docs/**/prd_progress.json e se atualizando a cada 1 segundo. Use quando o usuário chamar /prd-dashboard ou pedir o painel, dashboard, status ou andamento das waves/features de um PRD.
---

# Painel do PRD em andamento

Abre o painel num servidor local (Python 3, só biblioteca padrão) e numa nova aba do Chrome. Tudo desta skill mora nesta pasta; ela só **lê** `docs/**/prd_progress.json`, os diários `orchestration-*.md`, os relatórios `eval-report-*.md` e os `.md` das features.

## Como executar

Rode, com o diretório base desta skill (informado no cabeçalho da skill):

```bash
python3 "<diretório base desta skill>/scripts/launch.py" $ARGUMENTS
```

Os argumentos são opcionais:

| Argumento | Efeito |
|---|---|
| (nenhum) | abre o PRD **em andamento** |
| `multi-tenancy` | abre o PRD cuja pasta contém esse texto |
| `--no-open` | sobe o servidor e só mostra o endereço |
| `--dry-run` | não sobe nem abre nada, só mostra o que faria |
| `--root <pasta>` | projeto a usar (por padrão sobe a partir do diretório atual até achar `docs/`) |

Depois de rodar, responda em no máximo 3 linhas: o endereço do painel, qual PRD foi aberto com quantas features concluídas e, se houver, quais falharam. Não repita a saída inteira. Se o comando falhar, mostre a mensagem de erro dele.

## Qual PRD é o "em andamento"

Vence o primeiro grupo que tiver algum PRD; dentro do grupo, o de atividade mais recente:

1. tem feature `implementing`, `implemented`, `fail` ou `pr-blocked`;
2. já tem feature `done`, mas ainda sobra trabalho;
3. ainda não começou;
4. está todo `done`.

A página segue esse PRD sozinha. Se o usuário escolher outro no seletor do topo, a escolha vale só para aquela aba.

## O seletor de PRD

A skill **sempre lê a pasta `docs/` do projeto em que foi chamada**: ela sobe a partir do diretório atual até achar uma pasta com `docs/**/prd_progress.json` e usa só essa. Não lê pastas de outros projetos.

O **seletor do topo** da página é montado sozinho com todos os PRDs dessa `docs/`, ou seja, cada pasta que tem um `prd_progress.json` dentro (até 4 níveis). Fica sempre visível, mesmo com um PRD só, e o que está em andamento vem marcado. Um PRD novo aparece no seletor assim que o arquivo existir, sem configurar nada.

## Como funciona

- `scripts/launch.py` acha a raiz do projeto, garante o servidor e abre o Chrome. Se o servidor desse projeto já estiver rodando, só abre outra aba.
- `scripts/server.py` serve a página e a API em `127.0.0.1` (porta entre 47000 e 47999, fixa por projeto). Encerra sozinho após 10 minutos sem nenhuma aba aberta. Só atende `Host` `127.0.0.1`/`localhost` e só entrega `.md` e `.json` de dentro de `<projeto>/docs`.
- `scripts/prd_lib.py` lê os arquivos e escolhe o PRD em andamento.
- `assets/index.html` é a página: mapa das waves com as dependências, painel lateral por feature (linha do tempo de ciclos, `spec`/`plan`/`contract`/relatórios em markdown, diagramas mermaid em tela cheia).
- Os diagramas mermaid carregam a biblioteca do CDN jsdelivr; sem internet eles aparecem como código.

## Parar o servidor

Ele se encerra sozinho. Para parar na hora: `pkill -f "prd-dashboard/scripts/server.py"`.
