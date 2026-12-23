# Catraca

## 1. Resumo Executivo

A Catraca vende ingressos para eventos pequenos: shows em bar, workshops e meetups. Organizadores criam e operam os próprios eventos, participantes compram ingressos numa vitrine pública e sistemas parceiros vendem as mesmas vagas por uma API de parceiros. O pagamento passa por um gateway externo simulado, que responde de forma assíncrona.

O valor central é que os números continuam verdadeiros quando as features se encontram: um evento nunca vende mais vagas que a lotação, um evento cancelado não deixa ninguém entrar e estornos nunca contam como receita. Todo ingresso nasce pendente, ocupa uma vaga na hora e é resolvido depois pelo gateway.

Esta versão é um MVP que roda localmente a partir de um clone limpo com um único comando, com contas na seed e sem nenhuma chave de pagamento real. As mensagens da interface são em português, exatamente como citadas neste documento.

## 2. Problema e Oportunidade

### O Problema

**Venda acima da lotação sob carga**
- Uma tentativa anterior vendeu 112 ingressos para um show de 100 lugares num pico de vendas
- Dois compradores podem ler o mesmo "resta 1 vaga" e os dois conseguirem
- Cada ingresso a mais é uma pessoa barrada na porta

**Cancelamento que não se propaga**
- Um evento cancelado continuou deixando gente entrar no check-in
- Uma resposta atrasada do gateway pode devolver um ingresso cancelado para confirmado

**Valores errados**
- O painel do organizador somava estorno como receita
- Uma mudança de preço pode reescrever em silêncio o valor de vendas passadas

**Features que só funcionam sozinhas**
- Compra, check-in e cancelamento passaram isolados e falharam juntos
- Quem implementou cada parte a declarou pronta sem verificação independente

### A Oportunidade

- Lotação: a disponibilidade é verificada e reservada como uma única operação indivisível, provada por rajadas repetidas de compras simultâneas
- Cancelamento: cancelar um evento resolve todos os ingressos afetados, e só ingresso pendente aceita resposta do gateway
- Dinheiro: cada ingresso guarda o preço pago na compra, e a receita conta apenas ingressos confirmados
- Integração: cada dependência entre features tem o próprio critério de aceite, verificado por um avaliador que não escreveu o código

## 3. Público-Alvo

### Usuários Principais

**Visitante e Participante**
- Vê os eventos publicados sem login
- Cria uma conta com nome, e-mail e senha para comprar
- Precisa ver o status e o código de cada ingresso

**Organizador**
- Faz eventos pequenos e tem conta vinda da seed (não há cadastro próprio)
- Cria, publica, edita e cancela os próprios eventos
- Faz o check-in na porta e acompanha as vendas num painel

**Sistema Parceiro**
- Software externo que vende ingressos por uma API
- Autentica-se com uma chave de parceiro
- Precisa de um contrato estável: campos, status HTTP e códigos de erro

### Perfil de Comportamento

- Todos esperam que a compra seja respondida na hora, sem esperar o gateway
- Recarregar a página basta para ver um status novo; não se espera atualização em tempo real

## 4. Objetivos

### Objetivos do Produto

1. **Vender** ingressos sem nunca ultrapassar a lotação do evento
2. **Responder** toda compra sem esperar o gateway de pagamento
3. **Manter** ingressos e controle de entrada corretos após cancelamento e check-in
4. **Mostrar** a cada organizador números corretos apenas dos próprios eventos
5. **Rodar** o produto inteiro a partir de um clone limpo com um comando

### Métricas de Sucesso

| Objetivo | Métrica | Condição de medição |
|---|---|---|
| Vender | Exatamente 5 aceitas e 25 `sold_out` | 30 compras simultâneas em um evento novo de 5 lugares, em todas as rodadas |
| Responder | Ingresso pendente confirmado em até 5 segundos | Cartão final 0001, modo padrão do gateway |
| Manter | 100% dos ingressos pendentes e confirmados resolvidos em até 10 segundos, inalterados 45 segundos após a compra | Cancelamento com respostas do gateway ainda pendentes |
| Mostrar | 6 de 6 números do painel batem com os ingressos; 0 dado visível de evento de outro organizador | Fluxo completo do avaliador |
| Rodar | 1 comando para subir, 1 para derrubar, 1 para os gates | Clone limpo em máquina só com Docker, Git e Node.js LTS |

## 5. Histórias de Usuário

### F01. Base e Contas
- Como participante, quero criar uma conta com nome, e-mail e senha para comprar ingressos
- Como usuário, quero entrar e sair para que só eu veja meus ingressos
- Como organizador, quero entrar com uma conta da seed para acessar a área de organizador
- Como desenvolvedor ou avaliador, quero um comando que suba tudo com a seed para usar o produto sem passos extras

### F02. Gestão de Eventos e Vitrine
- Como organizador, quero criar um evento em rascunho para prepará-lo antes de vender
- Como organizador, quero que cada evento tenha sua página de gestão para operá-lo de um endereço
- Como organizador, quero publicar um evento para que ele apareça à venda
- Como organizador, quero editar lotação e preço para ajustar uma venda em andamento
- Como visitante, quero ver os eventos publicados para decidir o que comprar

### F03. Compra de Ingressos e Gateway de Pagamento
- Como participante, quero comprar um ingresso com cartão para garantir uma vaga
- Como participante, quero ver meus ingressos com evento, status e código para conseguir entrar
- Como sistema, quero aplicar a resposta do gateway depois para que o comprador nunca espere por ela
- Como sistema, quero reservar a vaga de forma atômica para que a lotação nunca seja ultrapassada

### F04. API de Parceiros
- Como sistema parceiro, quero listar os eventos à venda para oferecê-los
- Como sistema parceiro, quero comprar um ingresso para o e-mail de um comprador para vender vagas da Catraca
- Como sistema parceiro, quero consultar um ingresso para informar seu status

### F05. Check-in
- Como organizador, quero digitar um código e receber uma mensagem clara para saber se libero a entrada
- Como organizador, quero que um ingresso usado seja recusado para que um ingresso admita uma pessoa

### F06. Cancelamento de Evento
- Como organizador, quero cancelar um evento publicado para que ele pare de vender
- Como participante, quero ver meu ingresso como estornado ou cancelado para saber minha situação

### F07. Painel do Evento
- Como organizador, quero ver confirmados, pendentes, check-ins, vagas, receita e estornados para saber como vai meu evento

## 6. Funcionalidades

### F01. Base e Contas

**Fornece:**
- Contas de organizador: identificador, nome, e-mail (usado por F02)
- Contas de participante: identificador, nome, e-mail (usado por F03)

**Capacidades:**
- Cadastro de participante: nome (1 a 100 caracteres), e-mail (formato válido, único, sem diferenciar maiúsculas), senha (8 a 72 caracteres), armazenada com hash
- Dois papéis, organizador e participante. Organizador não se cadastra pelo produto
- A seed cria o organizador A, o organizador B e um participante, e pode rodar de novo sem erro nem duplicatas
- A área de organizador é fechada para participantes e visitantes (R13)
- Um comando sobe tudo com a seed; um derruba tudo que foi iniciado; um roda os gates com testes automatizados
- Exige apenas Docker, Git e Node.js LTS em Linux ou macOS
- `AGENTS.md` na raiz com os três comandos, regras do projeto e mapa dos artefatos; README com endereços, credenciais e chave de parceiro

**Experiência:**
- O cadastro já deixa o participante logado. Entrar e sair estão disponíveis em todas as páginas
- Visitante que abre um endereço de organizador vai para o login; participante recebe acesso negado. Nenhum vê dados de evento

**Tratamento de Erros:**
- E-mail já cadastrado: "E-mail já cadastrado", nenhuma conta criada
- E-mail ou senha errados: "E-mail ou senha inválidos", sem dizer qual
- Campo ausente ou inválido: mensagem ao lado do campo, nada é salvo
- Seed em banco já populado: termina com sucesso, dados inalterados

### F02. Gestão de Eventos e Vitrine

**Consome:**
- F01: contas de organizador (identificador) como donas dos eventos

**Fornece:**
- Registro do evento: identificador, dono, nome, data e hora de início, local, lotação, preço, estado (rascunho, publicado, cancelado) (usado por F03, F04, F05, F06, F07)
- Página de gestão do evento, com URL própria, onde outras ações e painéis são colocados (usada por F05, F06, F07)

**Capacidades:**
- Campos: nome (1 a 120 caracteres), data e hora de início (no futuro, ao criar e editar), local (1 a 200 caracteres), lotação (inteiro, 1 a 100.000), preço em reais (maior que zero, duas casas) (R01)
- Todo evento nasce como rascunho. Só evento publicado e não cancelado aparece na vitrine e aceita compras (R02)
- A lotação nunca pode ficar menor que as vagas ocupadas, que são os ingressos pendentes mais os confirmados (R03, R05)
- Mudança de preço vale só para compras feitas depois (R03)
- Evento cancelado não pode ser editado nem publicado
- Cada organizador lista, abre e altera só os próprios eventos, inclusive por URL direta (R13)

**Experiência:**
- A área de organizador lista os próprios eventos com o estado e um formulário "novo evento". Salvar abre a página de gestão (R04)
- A página de gestão oferece editar e, para rascunhos, publicar
- A vitrine lista os eventos publicados com nome, data, local e preço; visitantes veem sem login

**Tratamento de Erros:**
- Data no passado: "A data de início precisa estar no futuro", nada é salvo
- Lotação menor que as vagas ocupadas: "A lotação não pode ser menor que as vagas ocupadas", nada é salvo
- Lotação ou preço inválidos: mensagem ao lado do campo, nada é salvo
- URL de evento de outro organizador: página "não encontrado", sem nome, número ou ingresso do evento

### F03. Compra de Ingressos e Gateway de Pagamento

**Consome:**
- F01: contas de participante (identificador) para vincular ingressos da vitrine
- F02: registro do evento (identificador, lotação, preço, estado)

**Fornece:**
- Operação de compra: identificador do evento, comprador (participante ou e-mail), número do cartão; devolve o ingresso ou o motivo da recusa (evento indisponível, esgotado) (usada por F04)
- Registros de ingresso: identificador, código, evento, comprador, canal de venda (vitrine, parceiro), status, preço pago, hora do check-in (usados por F04, F05, F06, F07)
- Vagas ocupadas e disponíveis por evento (usadas por F04, F07)

**Capacidades:**
- Um ingresso por compra (R06)
- O ingresso nasce pendente, ocupa vaga imediatamente e a resposta não espera o gateway (R06)
- Status: pendente (pending), confirmado (confirmed), recusado (declined), cancelado (cancelled), estornado (refunded). Check-in não é status
- Vagas ocupadas = pendentes + confirmados; disponíveis = lotação menos ocupadas, e zero em evento cancelado (R05)
- As vagas ocupadas nunca passam da lotação, mesmo com compras, edições de lotação ou cancelamento simultâneos (R07)
- Código único por ingresso: 8 caracteres com dígitos e letras maiúsculas, sem 0, 1, I, L, O e Z (R09)
- O preço pago é copiado do evento no momento da compra
- O número do cartão precisa ter exatamente 16 dígitos; senão a compra é rejeitada antes de existir ingresso. O número completo não é armazenado
- Gateway simulado padrão, pelo final do cartão: 0001 aprovado em 2 a 5 s; 0002 recusado em 2 a 5 s; 0003 aprovado em 30 a 40 s; 0004 recusado em 30 a 40 s; qualquer outro recusado em 2 a 5 s
- Aprovação marca confirmado; recusa marca recusado e libera a vaga. A resposta só é aplicada a ingresso ainda pendente (R08, R11)
- Respostas em aberto sobrevivem ao reinício do produto
- Os atrasos podem ser encurtados por configuração em ambientes de teste; o padrão segue a lista acima

**Experiência:**
- O participante abre um evento publicado, digita o cartão e confirma; o app vai para "Meus ingressos" mostrando o ingresso como pendente
- "Meus ingressos" lista cada ingresso próprio com evento, status e código; recarregar mostra status novos (R09)
- Sem vagas, a página do evento mostra "Ingressos esgotados" no lugar do formulário, e uma tentativa atrasada recebe a mesma mensagem (R07)
- O visitante vê um link para entrar no lugar do formulário

**Tratamento de Erros:**
- Cartão sem 16 dígitos: "Cartão inválido: informe 16 dígitos", nenhum ingresso criado
- Sem vagas: "Ingressos esgotados", nenhum ingresso criado
- Evento rascunho, cancelado ou inexistente: "Evento indisponível", nenhum ingresso criado
- Resposta do gateway para ingresso que não está mais pendente: ignorada, status inalterado

### F04. API de Parceiros

**Consome:**
- F02: registro do evento (identificador, nome, data e hora de início, preço, estado)
- F03: operação de compra; registros de ingresso (identificador, código, evento, status, hora do check-in); vagas disponíveis

**Fornece:**
- Ingressos do canal parceiro: comprados pela API, com e-mail do comprador e sem conta de participante (usados por F07)

**Capacidades:**
- Toda rota exige o cabeçalho `X-Api-Key`; sem ele ou com chave inválida responde 401 `{"error":"unauthorized"}`. IDs são strings
- `GET /api/partner/events`: 200 com os eventos publicados e não cancelados, cada um com `id`, `name`, `startsAt` (ISO 8601 com offset), `priceCents`, `availableSeats` (R02, R05)
- `POST /api/partner/events/{eventId}/purchases` com `{"buyerEmail","cardNumber"}`: 202 `{"ticketId","code","status":"pending"}` (R06)
- Erros de compra, verificados nesta ordem depois da chave: 422 `invalid_request` (campo faltando, e-mail mal formado, cartão sem 16 dígitos, corpo ilegível); 404 `event_not_available` (inexistente, rascunho ou cancelado); 409 `sold_out` (R07)
- `GET /api/partner/tickets/{ticketId}`: 200 `{"ticketId","code","eventId","status","checkedIn"}` para ingressos de qualquer canal; 404 `{"error":"ticket_not_found"}`
- Ingressos de parceiro contam na lotação, painel, check-in e cancelamento exatamente como os da vitrine

**Experiência:**
- Apenas requisições e respostas JSON; erros são sempre `{"error":"<código>"}`
- A chave de parceiro e a URL base estão documentadas no README

**Tratamento de Erros:**
- Sem chave ou com chave errada em qualquer das três rotas: 401, nada é lido nem gravado
- Corpo inválido: 422, nenhum ingresso criado
- Evento indisponível: 404; evento lotado: 409; nenhum ingresso criado
- Ingresso desconhecido: 404 `ticket_not_found`

### F05. Check-in

**Consome:**
- F02: registro do evento (identificador, dono, estado); página de gestão
- F03: registros de ingresso (código, evento, status, hora do check-in)

**Fornece:**
- Hora do check-in gravada no ingresso (usada por F07)

**Capacidades:**
- O organizador digita um código na página de gestão do próprio evento (R10, R13)
- A primeira situação verdadeira define a mensagem (R10):
  1. O código não existe ou é de outro evento: "Ingresso inválido para este evento"
  2. O evento está cancelado: "Evento cancelado"
  3. O ingresso não está confirmado: "Ingresso não confirmado"
  4. O ingresso já passou pelo check-in: "Ingresso já utilizado"
  5. Nenhuma das anteriores: "Entrada liberada"
- Só "Entrada liberada" registra o check-in; tentativas simultâneas do mesmo código liberam a entrada uma única vez
- O código digitado ignora espaços nas pontas e diferença entre maiúsculas e minúsculas

**Experiência:**
- Um campo e um botão; a mensagem aparece na mesma página e o campo é limpo para o próximo código
- O campo continua disponível em eventos cancelados e a lista acima se aplica

**Tratamento de Erros:**
- Código vazio: "Informe o código do ingresso"
- Código desconhecido ou de outro evento: "Ingresso inválido para este evento", sem revelar nada sobre o outro evento
- Evento de outro organizador: sem formulário de check-in e sem dados

### F06. Cancelamento de Evento

**Consome:**
- F02: registro do evento (identificador, dono, estado); página de gestão
- F03: registros de ingresso (evento, status)

**Fornece:**
- Estado cancelado do evento e ingressos resolvidos, estornados e cancelados (usado por F07)

**Capacidades:**
- Só um evento publicado pode ser cancelado, pelo dono, e é irreversível (R11)
- O evento sai da vitrine e da listagem de parceiros, não vende mais e não pode ser editado nem republicado (R11)
- Em até 10 segundos, ingressos confirmados viram estornados e pendentes viram cancelados (R11)
- Respostas do gateway que chegam depois não mudam nada (R11)
- Uma compra simultânea ao cancelamento é recusada ou resolvida por ele; nenhum ingresso fica pendente ou confirmado
- As vagas disponíveis passam a zero (R05)

**Experiência:**
- Botão "Cancelar evento" na página de gestão de um evento publicado, com confirmação avisando que não pode ser desfeito
- Depois de cancelar, a página mostra o evento como cancelado, sem ações de editar, publicar ou cancelar

**Tratamento de Erros:**
- Cancelar um rascunho ou evento já cancelado: recusado, nada muda
- Edição enviada de uma página aberta antes do cancelamento: "Evento cancelado", nada é salvo
- Falha no meio da operação: nem o evento nem os ingressos mudam; o organizador pode tentar de novo

### F07. Painel do Evento

**Consome:**
- F02: registro do evento (lotação, estado); página de gestão
- F03: registros de ingresso (status, preço pago, canal de venda); vagas disponíveis
- F04: ingressos do canal parceiro
- F05: hora do check-in nos ingressos
- F06: estado cancelado do evento; status estornado e cancelado dos ingressos

**Capacidades:**
- Seis números, contando vendas da vitrine e de parceiros (R12):
  - Confirmados: ingressos confirmados, inclusive os que já fizeram check-in
  - Pendentes: ingressos pendentes
  - Check-ins: ingressos confirmados que fizeram check-in
  - Vagas disponíveis: lotação menos vagas ocupadas; zero se cancelado (R05)
  - Receita: soma do preço pago pelos ingressos confirmados, no formato "R$ 0,00"
  - Estornados: ingressos estornados

**Experiência:**
- O painel fica na página de gestão e é calculado a cada carregamento

## 7. Fora de Escopo

**Ambiente**
- Deploy ou qualquer ambiente além do local

**Pagamentos e comunicação**
- Gateway de pagamento real, e-mail e notificações

**Interface**
- App mobile, qualidade visual, atualização em tempo real, fuso horário além de um fuso fixo

**Contas**
- Cadastro de organizador pelo produto, recuperação de senha, edição de conta

**Ingressos**
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência de ingresso pelo participante, desfazer check-in, despublicar ou excluir evento

## 8. Grafo de Dependências

| # | Feature | Prioridade | Dependências |
|---|---------|------------|--------------|
| F01 | Base e Contas | 1 | Nenhuma |
| F02 | Gestão de Eventos e Vitrine | 1 | F01 |
| F03 | Compra de Ingressos e Gateway de Pagamento | 1 | F01, F02 |
| F04 | API de Parceiros | 1 | F02, F03 |
| F05 | Check-in | 1 | F02, F03 |
| F06 | Cancelamento de Evento | 1 | F02, F03 |
| F07 | Painel do Evento | 1 | F02, F03, F04, F05, F06 |

### Foundation Features
Estas features montam a infraestrutura compartilhada do projeto. Num projeto novo, são implementadas em sequência, antes de qualquer feature que dependa delas:
- **F01 Base e Contas** — estrutura da aplicação, banco, autenticação, seed, comandos de subir, derrubar e gates, e `AGENTS.md`

### Execution Waves
Features da mesma wave podem ser feitas em paralelo. Uma wave só começa depois que todas as features das anteriores estiverem prontas.

**Nota:** features de fundação não rodam em paralelo num projeto novo, mesmo que apareçam juntas numa wave — elas compartilham arquivos de estrutura e são implementadas em sequência até a base existir.

- **Wave 1**: F01
- **Wave 2**: F02
- **Wave 3**: F03
- **Wave 4**: F04, F05, F06
- **Wave 5**: F07

### Níveis de prioridade
- **1** = Essencial — o produto não funciona sem ela
- **2** = Importante — acréscimo significativo de valor
- **3** = Desejável — melhoria incremental

```mermaid
graph TD
  F01[Base] --> F02[Eventos]
  F01 --> F03[Compra]
  F02 --> F03
  F02 --> F04[API Parceiros]
  F03 --> F04
  F02 --> F05[Check-in]
  F03 --> F05
  F02 --> F06[Cancelamento]
  F03 --> F06
  F02 --> F07[Painel]
  F03 --> F07
  F04 --> F07
  F05 --> F07
  F06 --> F07
```

## 9. Critérios de Aceite

### F01. Base e Contas
- [ ] Em um clone limpo, o único comando de subida deixa o produto acessível, com a seed carregada e sem nenhum outro passo
- [ ] O comando de derrubar não deixa nenhuma porta do produto respondendo nem container do projeto rodando
- [ ] Subir de novo depois de derrubar funciona, a seed roda de novo sem erro e as credenciais da seed continuam funcionando
- [ ] O comando de gates roda testes automatizados e passa na main
- [ ] O produto sobe e roda sem nenhuma chave de pagamento real
- [ ] O `AGENTS.md` da raiz lista os comandos de subir, derrubar e gates e o mapa dos artefatos
- [ ] Um participante novo se cadastra, sai e entra; um e-mail duplicado é rejeitado
- [ ] Senha errada é rejeitada com "E-mail ou senha inválidos"
- [ ] Participantes e visitantes não abrem nenhum endereço da área de organizador (R13)

### F02. Gestão de Eventos e Vitrine
- [ ] Criar ou editar evento com data de início no passado é rejeitado; lotação menor que 1 ou preço zero ou menor é rejeitado (R01)
- [ ] Um evento novo é rascunho e não aparece na vitrine; depois de publicado, aparece (R02)
- [ ] Com mais vagas ocupadas que o novo valor, reduzir a lotação é rejeitado; aumentar é aceito (R03)
- [ ] Cada evento tem uma URL própria de página de gestão com ações de editar e publicar (R04)
- [ ] O organizador B não lista os eventos do organizador A nem vê dados deles pela URL direta (R13)

### F03. Compra de Ingressos e Gateway de Pagamento
- [ ] Uma compra na vitrine com cartão final 0001 nasce pendente, fica confirmada em até 5 segundos e aparece em "Meus ingressos" com evento, status e código (R06, R08, R09)
- [ ] Um ingresso pendente ocupa vaga; a recusa marca "recusado" e libera a vaga (R05, R06, R08)
- [ ] A resposta da compra chega antes da resposta do gateway para cartão final 0003 ou 0004 (R06)
- [ ] Sem vagas, a vitrine mostra "Ingressos esgotados" (R07)
- [ ] 30 operações de compra simultâneas em um evento de 5 lugares criam exatamente 5 ingressos, em pelo menos 5 rodadas seguidas (R07)
- [ ] Um cartão sem 16 dígitos não cria ingresso
- [ ] Todos os códigos de ingresso são únicos (R09)
- [ ] Um ingresso pendente ainda recebe a resposta do gateway depois que o produto reinicia (R08)

### F04. API de Parceiros
- [ ] As três rotas devolvem exatamente os campos, status HTTP e códigos de erro do contrato
- [ ] Cada uma das três rotas responde 401 `unauthorized` sem chave e com chave errada
- [ ] Um evento em rascunho não aparece na listagem e um publicado aparece com `priceCents` e `availableSeats` corretos (R02, R05)
- [ ] Um cartão "123" responde 422 `invalid_request`; um ingresso desconhecido responde 404 `ticket_not_found`
- [ ] Comprar evento rascunho, desconhecido ou cancelado responde 404 `event_not_available`; evento lotado responde 409 `sold_out` (R07)
- [ ] Em duas rodadas, cada uma em um evento novo de 5 lugares, 30 compras simultâneas dão exatamente 5 respostas 202 e 25 respostas 409 (R07)

### F05. Check-in
- [ ] Um ingresso confirmado mostra "Entrada liberada" uma vez e depois "Ingresso já utilizado" (R10)
- [ ] Um ingresso pendente ou recusado mostra "Ingresso não confirmado" (R10)
- [ ] Um código desconhecido, ou de outro evento, mostra "Ingresso inválido para este evento" (R10)
- [ ] Em um evento cancelado, um ingresso daquele evento mostra "Evento cancelado" (R10)
- [ ] Dois check-ins simultâneos do mesmo código liberam a entrada só uma vez

### F06. Cancelamento de Evento
- [ ] Cancelar um evento publicado transforma confirmados em estornados e pendentes em cancelados em até 10 segundos (R11)
- [ ] Depois que as respostas pendentes do gateway chegam, esses status não mudam (R11)
- [ ] O evento cancelado sai da vitrine, recusa compras e não pode ser editado, republicado nem cancelado de novo (R02, R11)
- [ ] Um rascunho não pode ser cancelado (R11)
- [ ] Um evento cancelado tem zero vagas disponíveis (R05)

### F07. Painel do Evento
- [ ] Com 3 ingressos confirmados comprados a R$ 100,00, R$ 100,00 e R$ 150,00, a receita é "R$ 350,00" (R03, R12)
- [ ] Ingressos recusados e pendentes não somam na receita (R12)
- [ ] Um ingresso com check-in conta em Confirmados e em Check-ins (R12)
- [ ] Após o cancelamento com um ingresso estornado, o painel mostra Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita "R$ 0,00", Estornados 1 (R05, R12)

### Integração entre Features
- [ ] F01 → F02: um evento criado pelo organizador A da seed pertence a A, aparece na lista de A e não na de B (R13)
- [ ] F01 → F03: um ingresso comprado por um participante recém-cadastrado aparece em "Meus ingressos" dele e de nenhum outro participante (R09)
- [ ] F02 → F03: a compra guarda o preço atual do evento, respeita a lotação e é recusada para rascunho; uma mudança de preço posterior não altera o valor guardado (R02, R03)
- [ ] F02 → F04: um evento criado e publicado na área de organizador aparece na listagem de parceiros com o mesmo nome, data de início e preço (R02)
- [ ] F03 → F04: uma compra de parceiro cria um ingresso cujo código e status, lidos pela API, seguem a resposta do gateway, e reduz `availableSeats` (R06, R08)
- [ ] F02 → F05: o check-in na página de gestão aceita códigos só daquele evento e só do dono (R04, R10, R13)
- [ ] F03 → F05: um ingresso comprado e confirmado pelo fluxo de compra recebe "Entrada liberada" com o código mostrado ao comprador (R09, R10)
- [ ] F02 → F06: cancelar pela página de gestão bloqueia novas edições do evento e o remove da vitrine (R04, R11)
- [ ] F03 → F06: um ingresso pendente no momento do cancelamento continua cancelado depois que a resposta do gateway chega (R08, R11)
- [ ] F02 → F07: o painel aparece na página de gestão, é visível só para o dono e reflete uma edição de lotação em Vagas disponíveis (R04, R12, R13)
- [ ] F03 → F07: após compras reais, todos os números batem com os status e preços pagos dos ingressos (R12)
- [ ] F04 → F07: compras de parceiro contam no painel, podem fazer check-in e são estornadas ou canceladas pelo cancelamento como as da vitrine (R11, R12)
- [ ] F05 → F07: cada check-in liberado soma 1 em Check-ins; um recusado não soma (R10, R12)
- [ ] F06 → F07: após o cancelamento o painel conta estornos em Estornados e não em Receita, a listagem de parceiros omite o evento, a compra de parceiro responde `event_not_available` e o check-in mostra "Evento cancelado" (R10, R11, R12)
