# Simulador de preço: qtd. negociada, qtd. bonificada e verba por unidade na grade

**Data:** 02/12/2026. **Pedido de:** Gabriel. **Tamanho:** mudança pequena (só tela; nenhuma conta
muda). **Branch:** `feat/calculadora-preco-rtc`. **Situação:** implementada em 02/12/2026, sem commit; falta o print. **Base:** specs 2026-11-27-simulador-calculadora-rtc
e 2026-12-01-simulador-totais-da-negociacao.

## O pedido
No grupo **Compra** da grade — hoje só o "Custo de compra" é editável — entram, editáveis na célula
como no quadro do produto: **Qtd. negociada**, **Qtd. bonificada** e **Verba (R$/un)** (Gabriel:
"verba por unidade"). A verba em % e a base NET/GROSS continuam só no quadro.

## Como fica
- **Colunas:** Custo de compra · Qtd. negociada · Qtd. bonificada · Verba (R$/un), nessa ordem, no
  mesmo fundo do grupo Compra. O título do grupo passa a cobrir as 4.
- **Mesma edição do quadro:** os três valores são os campos da Reforma da linha
  (`ajuste.reforma.qtdComprada`, `qtdBonificada`, `verbaFixa`). Editar na grade ou no quadro dá o
  mesmo resultado e um aparece no outro. O preço depois da reforma da linha recalcula na hora, como
  com o custo.
- **Digitação:** a célula guarda o texto enquanto a pessoa digita; vale a mesma leitura do quadro
  (`lerCampoDaReforma`: vírgula decimal, fracionado vale, negativo não). Texto inválido fica marcado
  em vermelho e não é gravado. Vazio apaga o campo (volta ao padrão: zero). Esc limpa, como no custo.
- **Família do fornecedor:** ao gravar a qtd. negociada, a família do produto (`codFornecPrinc ??
  codFornec`) vai junto no ajuste, como o quadro faz — sem ela o produto não entra nos totais.
- **Totais da negociação:** com bonificação total (ou verba total) na família, a célula da Qtd.
  bonificada (ou da Verba) fica **bloqueada**, mostra a parte do produto (a divisão) e a dica diz de
  onde vem — igual ao quadro.
- **Linha simulada:** qualquer um dos três diferente de zero marca a linha como simulada (já é a regra
  de hoje para os campos da Reforma).
- **Produto novo:** as três células ficam vazias (ele fica fora da Reforma).
- **Faixas de cor:** as 3 colunas novas vêm antes da Entrada; as faixas andam 3 colunas em
  `globals.css` (12–17 → 15–20, 18–20 → 21–23, 21–26 → 24–29, nos dois temas) e o título dos grupos
  ganha +3.

- **Teclado (pedido depois, 02/12/2026):** o Tab passa só pelos campos de digitação, e do último
  desce ao custo da linha de baixo; o ↺ e o título do produto saem do Tab; **F2** num campo da linha
  abre o quadro do produto.

## Validação
- Teste sem banco (sp30): ler e gravar os três campos no ajuste (texto → número, vazio apaga,
  inválido não grava), a família junto com a qtd. negociada, e a célula bloqueada com total.
- sp13, sp21, sp24, sp28 e sp29 continuam passando.
- Print do Gabriel com a Leitura ampliada (as colunas e as faixas de cor no lugar).

## Fora do escopo
- Verba (%) e Base da verba na grade.
- "Bonificação gera crédito?" na grade (continua no quadro).
