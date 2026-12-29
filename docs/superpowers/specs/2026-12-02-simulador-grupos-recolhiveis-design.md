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

- **Mudou em 29/12/2026 (Gabriel):** a grade abre com Identificação, Estoque, Entrada, Custo, Saída e Reforma encolhidos.
  Vendas, Compra e Preço abrem inteiros. O que a pessoa abrir continua aberto ao trocar de página, buscar ou consultar de novo
  (o estado saiu da grade e foi para a página). Continua sem guardar nada no navegador: ao sair da tela, volta ao início.
- **Também em 29/12/2026 (Gabriel):** a Reforma passou para antes do Preço e, recolhida, fica com a **Alíquota efetiva** (CBS % +
  IBS %). O GROSS depois reforma, que ficava, virou "Preço sugerido sistema" e foi para a aba Preço,
  onde é a última coluna e a que fica com o Preço recolhido.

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

## Identificação e Estoque (03/12/2026)
Gabriel: o grupo da Curva ABC "não tem a setinha para encolher… não tem nem nome". Ele ganhou o
título "Identificação" (o mesmo do painel de colunas) e a setinha; encolhido, fica a **Curva ABC**
(a primeira; o título abrevia para "Ident.", para não alargar a coluna). O **Estoque** também
ganhou a setinha e fica com o **Estoque disp.** (a última). **Compra** (Gabriel, no mesmo dia: "O
de compra não tem também"): encolhida, fica o **custo de compra** (a primeira); somem as
quantidades e a verba. **Reforma** (Gabriel, no mesmo dia): encolhida, fica o **GROSS depois
reforma** (posição 40, no meio do grupo — `fica` aceita a posição exata); o título encolhido fica só
"Reforma", sem o cenário, para não alargar a coluna (o cenário segue no selo e na dica). Agora todos
os grupos encolhem.

## O quadradinho no lugar da setinha (03/12/2026)
Gabriel pediu um ícone "mais visual e intuitivo" que a setinha ▾/▸ (que lembra lista abrindo para
baixo). Opções: quadradinho −/+ do "Agrupar" do Excel, setas horizontais para dentro/fora, ícone de
sanfona. **Escolhido: o quadradinho** ("Pode ser o quadradinho"), antes do nome do grupo: "−"
encolhe, "+" mostra de volta. A borda é a cor cheia do grupo (verde Entrada, vermelha Custo, azul
Saída, primária Compra, positiva Preço, cinza nos neutros e no Produto) e fica azul ao passar o
mouse. Tamanho em `em`, para crescer com a leitura ampliada. As dicas não mudam. Testes: sp31 (os sete grupos) e sp32 (o que esconde e a divisória).

## "+/−" de todos (03/12/2026)
Gabriel: "adicione o + ao lado do filtro de colunas, para expandir todos ou reduzir todos de uma
vez". Um botão no canto da grade, ao lado do de colunas, com o mesmo quadradinho: com tudo aberto
mostra "−" e encolhe todos os grupos E o nome do produto; com qualquer um encolhido mostra "+" e
abre tudo. `alternarTodos` em `lib/gruposRecolhiveis.ts` (sp31). *Decisão minha:* o nome do produto
entra junto, por ser a coluna que mais ocupa.
