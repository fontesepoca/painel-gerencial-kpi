# Simulador de preço: encolher e expandir os grupos Entrada, Custo, Saída e Preço

**Data:** 02/12/2026. **Pedido de:** Gabriel ("sanfonar" as colunas). **Tamanho:** mudança pequena (só
tela; nenhuma conta muda). **Branch:** `feat/calculadora-preco-rtc`. **Situação:** aprovada em
02/12/2026 ("Pode prosseguir").

## O pedido
Uma setinha no título dos grupos **Entrada**, **Custo**, **Saída** e **Preço** da grade: um clique
encolhe o grupo, outro expande. Serve para caber mais da grade na tela sem perder o fio da conta.

## Como fica
- **Encolhido, o grupo mostra só a coluna-resumo:** Entrada → Totalizador, Custo → Totalizador,
  Saída → Totalizador (o preço futuro), Preço → Preço final. A cadeia continua legível.
- **A setinha** fica no título do grupo (▾ aberto, ▸ encolhido). É um botão com `aria-expanded`,
  **fora do Tab** (o Tab da grade só anda pelos campos de digitação, 02/12/2026).
- **Começa tudo aberto** a cada vez que a tela abre. Nada fica guardado no navegador (regra do
  Gabriel).
- **Estoque, Compra e Reforma** não encolhem (fora do pedido).
- **A coluna do produto também encolhe** (pedido seguinte, 02/12/2026): a setinha fica no título
  "Produto" (linha de cima do cabeçalho). Encolhida, fica o código com o fornecedor e a filial; some
  o nome, que passa a aparecer na dica do produto. Nenhuma coluna some (é a mesma célula fixa), e os
  `colSpan` não mudam. Classe `recolhe-produto` no globals.css.

## Abordagens
1. **Esconder por CSS (escolhida).** As células continuam na página, escondidas com `display:none`
   por classe na tabela (`recolhe-entrada`…), pelas mesmas posições das faixas de cor
   (Entrada 15–20, Custo 21–23, Saída 24–29, Preço 30–31). Como as células ficam lá, a contagem do
   `nth-child` das faixas não muda. As linhas nem re-renderizam: só a classe da tabela troca. O
   `colSpan` do título do grupo, do título "Produtos novos/da consulta" e do respiro diminui junto
   (senão o navegador cria colunas fantasmas).
2. **Não desenhar as células.** Exigiria trocar as faixas de cor de posição para classe, nos dois
   temas, e passar o estado a cada linha. Mais trabalho e mais risco, sem ganho.

## Detalhes
- A coluna-resumo que sobra ganha a divisória forte de início de bloco (a do IPI, que some).
- As contas de colunas (quantas cada grupo ocupa, quantas somem) ficam numa função pura em
  `lib/gruposRecolhiveis.ts`, com teste sem banco (sp31).

## Validação
- sp31: colunas por grupo aberto/encolhido e o total de colunas escondidas.
- tsc e eslint limpos; sp28, sp29 e sp30 continuam passando.
- Print do Gabriel com a Leitura ampliada, nos dois temas, com grupos encolhidos.

## Fora do escopo
- Guardar a escolha entre visitas.
- Encolher Estoque, Compra e Reforma.
