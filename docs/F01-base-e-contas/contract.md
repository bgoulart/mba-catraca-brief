# Contract: Base e Contas

*Gerado pelo spec-writer. Edições manuais são sobrescritas na regeneração.*

## Prerequisites

Estas condições descrevem o ambiente em que os itens deste contrato são exercitados. Produzi-las faz parte da entrega da feature. Depois de entregue, qualquer condição ausente interrompe a execução dos itens até ser restaurada.

**Runtime services:**
- Docker com Compose, Git e Node.js LTS na máquina; um navegador para os itens de UI
- porta 3000 livre

**Persistent state:**
- `organizador-a@catraca.test`, `organizador-b@catraca.test` (organizadores) e `participante@catraca.test` (participante) existem, senha `catraca123`

**Configuration:**
- endereço do produto `http://localhost:3000`; sem chave de pagamento e sem arquivo `.env`

## Quality gates

Cada gate precisa passar para a feature ser considerada pronta.

- **gates** — `./scripts/gates.sh` — typecheck, lint e testes automatizados passam

## Coverage Manifest

| PRD Acceptance Criterion | Covered by |
|---|---|
| Em um clone limpo, o único comando de subida deixa o produto acessível, com a seed carregada e sem nenhum outro passo | CLI-ENV-01 |
| O comando de derrubar não deixa nenhuma porta do produto respondendo nem container do projeto rodando | CLI-ENV-02 |
| Subir de novo depois de derrubar funciona, a seed roda de novo sem erro e as credenciais da seed continuam funcionando | CLI-ENV-03 |
| O comando de gates roda testes automatizados e passa na main | CLI-GATES-01 |
| O produto sobe e roda sem nenhuma chave de pagamento real | CLI-ENV-01 |
| O `AGENTS.md` da raiz lista os comandos de subir, derrubar e gates e o mapa dos artefatos | CLI-DOCS-01 |
| Um participante novo se cadastra, sai e entra; um e-mail duplicado é rejeitado | UI-ACCOUNT-01, UI-ACCOUNT-02 |
| Senha errada é rejeitada com "E-mail ou senha inválidos" | UI-ACCOUNT-03 |
| Participantes e visitantes não abrem nenhum endereço da área de organizador (R13) | UI-ACCESS-01, UI-ACCESS-02 |

## CLI

**Verification mode:** Rodar o comando num shell na raiz do repositório; verificar código de saída, saída e estado resultante do sistema.

### Ambiente

#### `CLI-ENV-01` — subir de um clone limpo
- given: um clone novo sem `.env` e sem volume do projeto
- when: `./scripts/up.sh`
- then:
  - código de saída 0
  - `http://localhost:3000/` responde 200
  - cada conta da seed consegue entrar

#### `CLI-ENV-02` — derrubar tudo
- given: o produto está rodando
- when: `./scripts/down.sh`
- then:
  - nada responde na porta 3000
  - `docker ps` não lista nenhum container do projeto, inclusive os de teste

#### `CLI-ENV-03` — subir de novo
- given: o produto foi subido e depois derrubado
- when: `./scripts/up.sh`
- then:
  - código de saída 0 sem erro de seed
  - cada conta da seed existe exatamente uma vez e consegue entrar

### Gates

#### `CLI-GATES-01` — gates passam
- given: um checkout limpo
- when: `./scripts/gates.sh`
- then:
  - código de saída 0
  - a saída informa pelo menos um teste automatizado executado

### Documentos

#### `CLI-DOCS-01` — porta de entrada dos agentes
- given: a raiz do repositório
- when: ler `AGENTS.md` e `CLAUDE.md`
- then:
  - `AGENTS.md` cita os comandos de subir, derrubar e gates
  - `AGENTS.md` mapeia PRD, pastas das features, arquivo de estado e relatórios
  - `CLAUDE.md` aponta para `AGENTS.md`

## UI

**Verification mode:** Operar as páginas num navegador; verificar o texto visível e a navegação.

### Contas

#### `UI-ACCOUNT-01` — cadastrar, sair, entrar
- given: não há conta para `nova@catraca.test`
- when: cadastrar "Nova" com esse e-mail e senha `segredo123`, sair, entrar de novo
- then:
  - o cadastro deixa o usuário logado
  - sair remove o estado logado
  - o segundo login funciona

#### `UI-ACCOUNT-02` — e-mail duplicado
- given: `participante@catraca.test` existe
- when: cadastrar com `Participante@catraca.test`
- then:
  - aparece "E-mail já cadastrado"
  - nenhuma conta é criada

#### `UI-ACCOUNT-03` — senha errada
- given: visitante anônimo na página de login
- when: enviar `participante@catraca.test` com senha `errada000`
- then:
  - aparece "E-mail ou senha inválidos"
  - o visitante continua deslogado

### Acesso

#### `UI-ACCESS-01` — visitante
- given: visitante anônimo
- when: abrir `/organizador`
- then:
  - a página de login é exibida
  - nenhum dado de organizador vem na resposta

#### `UI-ACCESS-02` — participante
- given: `participante@catraca.test` está logado
- when: abrir `/organizador`
- then:
  - status 403 com página de acesso negado
