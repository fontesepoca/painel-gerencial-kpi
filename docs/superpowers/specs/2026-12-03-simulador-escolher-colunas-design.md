# Simulador de preço: escolher as colunas da grade (como o botão do canto da 9815)

**Data:** 03/12/2026. **Pedido de:** Gabriel (print da 9815: o botão antes da planilha onde o
comprador marca os campos que quer ver). **Tamanho:** mudança média, só tela; nenhuma conta muda.
**Branch:** `feat/calculadora-preco-rtc`. **Situação:** aprovada em 03/12/2026.

## O pedido
- Um botão no **canto da grade** que abre a lista de **todas as colunas**, cada uma com caixa de
  marcar, e "Todas". O comprador escolhe o que vê.
- O menu **Filtros** fica só com o que decide quais produtos vêm: **Curva ABC** e **Incluir fora de
  linha** (Gabriel: "pode manter o giro junto do fora de linha"). Os "Exibir Classe Trib / CST /
  NCM" saem dele: viram opções do botão novo.
- **"CL. giro est." passa a "Curva ABC"**, na grade e no Filtros (onde era "Giro").

## Como fica
- **O botão** (ícone de colunas) fica no canto do cabeçalho, à esquerda do "▾ Produto". Com coluna
  escondida, mostra quantas. O painel abre por cima da grade (fora da área que rola, para não ser
  cortado), largo, **em colunas por grupo e sem barra de rolagem**; fecha com clique fora ou Esc.
- **Grupos no painel:** Produto (Código — sempre, não sai —, Nome, Filial), Identificação (Curva
  ABC, CL. comiss., Classe Trib, CST, NCM · Trib), Estoque, Vendas (com os meses), Compra, Entrada,
  Custo, Saída, Preço e Reforma. O título do grupo marca ou desmarca o grupo inteiro.
- **O título do grupo se destaca dos itens (Gabriel, 03/12/2026, "sem a contagem"):** fonte maior
  que a dos itens (a da tabela, em negrito, sem maiúsculas), sobre a faixa clara do grupo, com uma
  **barra de 3px na cor cheia** à esquerda — verde na Entrada, vermelha no Custo, azul na Saída, a
  primária na Compra, a positiva no Preço e cinza nos neutros. As cores cheias são tokens novos do
  `globals.css` (`--faixa-verde-cheia`, `--faixa-vermelha-cheia`, `--faixa-azul-cheia`), nos dois
  temas. Sem o contador "x de y".
- **"Todas"** no alto: marca tudo de volta.
- **O "Nome" é o mesmo do "▾ Produto"**: desmarcar um é encolher o outro.
- **A setinha de encolher** dos grupos continua e soma: esconde as colunas do grupo menos a que
  fica, por cima do que foi escolhido. Grupo com todas as colunas escondidas some (título junto);
  volta pelo painel.
- **A divisória forte** de início de grupo vai para a primeira coluna À VISTA do grupo.
- **Dentro da visita, a escolha continua** ao trocar de página, buscar ou consultar de novo (Gabriel, 29/12/2026).
- **A Situação RFB já vem desmarcada** (Gabriel, 29/12/2026). O número azul do botão não a conta: só o que a pessoa escondeu.
- **A cada visita tudo o mais volta à vista** (nada no navegador). Guardar a escolha por usuário, como a
  9815, pediria tabela nova no servidor — fora deste trabalho.

## Abordagens
1. **Uma regra de CSS montada pela tela (escolhida).** Um catálogo das colunas (posição nth-child,
   grupo, nome) em `lib/colunasDaGrade.ts`; a tela junta o que o painel esconde com o que a setinha
   encolhe, gera um `<style>` com `display:none` por posição e a divisória da primeira à vista de
   cada grupo. As células continuam na página: as faixas de cor e as linhas não mudam (nem
   re-renderizam). As regras fixas `recolhe-<grupo>` e `oculta-*` do `globals.css` saem — viram
   casos da regra montada.
2. **Não desenhar as células escondidas.** Exigiria passar a escolha a cada célula das ~45 colunas
   e trocar as faixas por classe. Mais código e mais risco.

## Validação
- sp32 (sem banco): o catálogo (41 colunas, posições 2–42 contínuas, grupos), as posições
  escondidas (painel + setinha), o colSpan de cada grupo, a primeira à vista e o CSS gerado.
- sp31 ajustado (o Filtros só conta Curva ABC e fora de linha).
- tsc e eslint limpos; os outros testes do simulador continuam passando.
- Print do Gabriel: painel aberto; grade com colunas escondidas no meio de um grupo e com um grupo
  inteiro escondido.
