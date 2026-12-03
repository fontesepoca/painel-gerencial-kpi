# Simulador de preço: tela cheia da grade

**Data:** 03/12/2026. **Pedido de:** Gabriel ("num monitor maior, não temos a opção de Expandir a
tela igual ao DRE"). **Tamanho:** mudança pequena (só tela; nenhuma conta, nenhuma consulta muda).
**Branch:** `feat/calculadora-preco-rtc`. **Situação:** aprovada e implementada em 03/12/2026. **Revista no mesmo dia** pela spec
`2026-12-03-simulador-cartao-do-resultado`: a tela cheia passou a levar o cartão do resultado
inteiro (barra + grade), o botão alterna como o do DRE e o botão azul do canto da grade saiu.

## O pedido
Trazer para o simulador o "Tela cheia" do DRE (`BotaoExpandir` e `.tabela-expandida` em
`app/dre-gerencial/page.tsx` e `app/globals.css`): a grade ocupa a janela inteira e sai do limite de
largura da página (`max-w-[110rem]`, ~1.760px), que num monitor grande sobra como faixa vazia.

## Abordagens
- **A. Só a grade vai para a tela cheia, como no DRE (escolhida pelo Gabriel).** O cartão de cima
  (filtros, busca, Salvar, Filtros, paginação) fica atrás; para usá-lo, volta-se ao normal.
- B. Os dois cartões juntos. Descartada: o Gabriel preferiu a forma do DRE.

## Como fica
- **O botão "Tela cheia" fica lá em cima, na linha de ações, depois do "Filtros"** (Gabriel,
  03/12/2026, depois de ver o print: "precisa ficar como uma opção lá em cima, igual o DRE"), com o
  ícone de cantos E o texto, no estilo dos outros botões da linha. Só com consulta.
  *Primeira versão (trocada no mesmo dia):* só o ícone, no canto do cabeçalho da grade — discreto
  demais, o Gabriel não o achou.
- **Para voltar:** com a tela cheia ligada, a linha de ações fica atrás da grade; por isso aparece,
  SÓ nesse estado, um botão azul de cantos para dentro no lado direito do canto do cabeçalho da
  grade ("Voltar ao normal (Esc)"). Ou o Esc.
- **Expandida:** a grade (com a tela de espera por cima dela) cobre a janela inteira, sem canto
  arredondado, sem borda e sem sombra, como no DRE. A rolagem não vaza para a página atrás.
- **Esc volta ao normal**, menos com um quadro aberto (produto, cenários, Limpar) ou com o painel
  de colunas aberto: o Esc fecha só ele.
- **O quadro do produto, os de cenários e Limpar e o painel de colunas** abrem por cima da tela
  cheia (os quadros são `<dialog>`; o painel vai para o `body` e vem depois no documento).
- **Tab, F2, edição na grade, setinhas dos grupos e o painel de colunas** funcionam igual.
- **Não fica guardada:** a cada visita a tela volta ao normal (nada no navegador).
- Funciona nos dois temas e na leitura ampliada (só posição e borda mudam; cores não).

## Como se faz
- `app/simulador-preco/page.tsx`: o estado `expandida` e o Esc com a guarda (`dialog[open]` e o
  painel de colunas aberto); passa `expandida` e `onAlternarExpandida` à `TabelaSimulador`. O estado
  fica na página porque a tabela nasce de novo a cada página/busca (`key`).
- `TabelaSimulador.tsx`: a classe `tabela-expandida` no invólucro e o botão no canto.
- `globals.css`: reaproveita `.tabela-expandida` do DRE; acrescenta fundo e zera a borda e o
  arredondado da `.tabela-rolagem` dentro dela (no simulador a borda está na área que rola, não no
  cartão).

## Validação
- tsc e eslint limpos; os testes do simulador continuam passando.
- Gabriel, na tela: expandir num monitor grande, editar um preço, abrir o F2 e o painel de colunas,
  Esc com e sem quadro aberto, nos dois temas.
