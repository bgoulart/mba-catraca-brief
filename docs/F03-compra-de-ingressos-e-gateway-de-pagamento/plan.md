# Plano de Implementação: Compra de Ingressos e Gateway de Pagamento

**Pré-requisitos:**
- F01 e F02 entregues

### Etapa 1: Venda

**1. Esquema** - Adicionar a migração de compras.

**2. Operação de compra** - Implementar a compra transacional com lock, compartilhada pelos dois canais, com as consultas de ingresso.

### Etapa 2: Pagamento

**3. Gateway simulado e liquidação** - Implementar os resultados por cartão e a liquidação condicional.

**4. Worker** - Processar cobranças vencidas continuamente e após reinícios.

### Etapa 3: Páginas

**5. Vitrine e ingressos** - Adicionar o formulário de compra, o estado esgotado e "Meus ingressos".
