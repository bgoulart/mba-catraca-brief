# Plano de Implementação: Base e Contas

**Pré-requisitos:**
- Docker com Compose, Git, Node.js LTS na máquina
- Nenhum arquivo `.env` é necessário; os padrões ficam nos arquivos compose

### Etapa 1: Estrutura

**1. Projeto e containers** - Criar o projeto TypeScript, o Dockerfile e os arquivos compose descritos na spec.

**2. Comandos** - Escrever os scripts de subir, derrubar e gates para funcionarem a partir de um clone limpo.

### Etapa 2: Persistência e contas

**3. Camada de banco** - Adicionar conexão, helper de transação, executor de migrações, migração de contas e seed idempotente.

**4. Contas e acesso** - Implementar cadastro, login, logout, sessões e a proteção da área de organizador, com o layout e as páginas provisórias.

### Etapa 3: Documentos de agentes e entrega

**5. Documentação** - Mover o brief para `docs/brief.md`, escrever o `AGENTS.md`, o `CLAUDE.md` que aponta para ele e o README de entrega com comandos, endereços e credenciais.
