# Divergências de valores entre o simulador web e a 9815 (aba Pré-Compra)

Documento único e vivo, no molde do [DIVERGENCIAS.md da 9815](../9815-dre-gerencial/DIVERGENCIAS.md).
Toda diferença numérica entre o que o simulador mostra ou grava e o que a rotina 9815 mostra ou grava
na pré-compra tem de estar aqui, com três coisas: a medida, o motivo e a decisão registrada. O que
não estiver aqui é defeito, não escolha.

**Última revisão:** 23/12/2026.

---

## Índice

| # | Divergência | O que muda | Tamanho | Situação |
|---|---|---|---|---|
| [1](#1-o-iva-e-as-alíquotas-do-st-de-entrada-vêm-do-pcest--10122026) | IVA e alíquotas do ST de entrada | o ST de entrada e o NET de cada item, na tela e no pré-pedido gravado | 66632 F7: 3,404001 na 9815, 0 aqui; 66633 F7: 1,084772 na 9815, 0 aqui | **a pedido do gestor** em 10/12/2026; vale para a gravação (Gabriel, 11/12/2026) |
| [2](#2-o-pré-pedido-é-gravado-de-uma-vez--11122026) | Quando o pré-pedido é gravado | nada no WinThor | 15.734 cabeçalhos sem item na 9815 | decisão do Gabriel, 11/12/2026 |
| [3](#3-nroitem-de-1-a-n--11122026) | Numeração dos itens (`NROITEM`) | nada no WinThor | — | decisão do Gabriel, 11/12/2026 |
| [4](#4-texto-da-obs4--09122026) | Texto da `OBS4` | nada: ninguém lê a `OBS4` | — | Gabriel, 09/12/2026 (D6) |
| [5](#5-não-troca-o-plano-padrão-do-fornecedor--09122026) | `PCFORNEC.CODPARCELA` | o plano padrão do fornecedor não muda | — | Gabriel, 09/12/2026 (D8) |
| [6](#6-qt_sugerida-nula--09122026) | `QT_SUGERIDA` | a STP não marca nada pela sugestão | −326 no 44263; −16 no 44229 | Gabriel, 09/12/2026 (D10) |
| [7](#7-st-sempre-calculado-sem-guia-e-sem-pauta--11122026) | `TIPOCALCST`, ST por guia e pauta | nada: o `PRNET` não muda | 2.765 itens da 9815 com guia ou pauta | proposta aprovada na spec, 11/12/2026 (D16) |
| [8](#8-a-exportação-não-apaga-as-sugestões-órfãs--11122026) | Limpeza das sugestões órfãs antes de exportar | as órfãs da 9815 ficam | — | spec da etapa 3, 11/12/2026 (D5) |
| [9](#9-a-exportação-trava-o-pré-pedido--11122026) | Trava e posição conferida na exportação | nada; impede a exportação dupla | — | spec da etapa 3, 11/12/2026 (D12) |
| [10](#10-número-da-sugestão-com-nova-tentativa--11122026) | `ORA-00001` no número da sugestão | nada | — | spec da etapa 3, 11/12/2026 (D13) |
| [11](#11-liberado-com-sugestão-não-é-exportado--11122026) | Pré-pedido Liberado que já tem sugestão | não exporta; o comprador confere na 220 | 0 casos hoje (sp56, bloco 3) | Gabriel, 11/12/2026 (D17) |
| [16](#16-a-venda-do-mês-vem-do-data-mart-como-na-9815--15122026-refeita-em-17122026) | Venda do mês e G. Mês: o data mart da 9815, sem o filtro de comprador; Disp desconta o bloqueado | a grade e o papel | 65118 F7: Cob 6,48 (era 6,71 pelo `PCEST`) | Gabriel, 15/12 e 17/12/2026 |
| [17](#17-um-plano-de-pagamento-por-filial--16122026) | Plano de pagamento por filial | a 9815 mostra só o plano do cabeçalho (o da menor filial) | nenhum número muda | Gabriel, 16/12/2026 (spec P1–P9) |
| [18](#18-prazo-por-filial-na-impressão-do-pré-pedido--17122026) | Prazo na folha do pré-pedido | a barra "FIL:" de cada filial mostra o prazo dela, quando as filiais têm planos diferentes | nenhum número muda | Gabriel, 17/12/2026 |
| [19](#19-o-furo-sai-do-papel-e-a-cobertura-no-ritmo-entra-no-lugar--17122026) | Furo no Relatório Pré-Compra | só o papel: a linha 2 da coluna Res troca o Furo pela Cobe.R | nenhum: o Furo dá sempre 0 na 9815 | Gabriel, 17/12/2026 |
| [20](#20-o-custo-médio-das-3-últimas-entradas--18122026) | Custo médio na grade, opção das 3 últimas entradas | só uma coluna da grade, se o comprador escolher; nenhuma conta | 31960 F7: 75,05 (Winthor) e 81,05 (3 entradas) | decisão do Gabriel, 18/12/2026 |
| [21](#21-os-meses-de-estoque-no-resumo-do-fornecedor--18122026) | Meses de estoque (R$ e quantidade) no resumo do fornecedor | só o papel: duas colunas a mais no Resumo de Verbas / Estoque | a 9815 calcula os meses em R$ e não imprime; os meses em quantidade não existem nela | Gabriel, 18/12/2026 (R2) |
| [22](#22-as-contas-da-9815-copiadas-no-resumo-do-fornecedor--18122026) | Contas da 9815 que parecem defeito, no resumo do fornecedor | nenhuma: copiadas de propósito | F7 out/26 em produção: 459.224,19 com CKT nas contas, 457.862,68 sem CKT no RL(Fat) | regra de 27/08/2026; spec de 18/12/2026 |
| [23](#23-o-st-do-relatório-pré-compra-é-o-da-última-entrada--23122026) | %ST no Relatório Pré-Compra | só o papel: o % passa a ser o da ST entrada da grade, com o valor ao lado (ST ult ent) | fornecedor 234, homologação: 309 de 649 linhas; 66633 F24: "-" antes, 15,21% agora | Gabriel, 23/12/2026 |
| [24](#24-a-oferta-que-vale-hoje-uma-só-e-até-o-último-dia--23122026) | Preço oferta na grade e no papel | só a coluna nova; nenhuma conta | 38834 F7: ofertas de 81,50 e 91,50, sai 91,50 | Gabriel, 23/12/2026 |
| [25](#25-caixa-fechada-na-quantidade-negociada--28122026) | Quantidade negociada em caixa fechada | o que se pode digitar; nenhum número gravado muda | 25 unidades com caixa de 24: recusadas aqui | Gabriel, 28/12/2026 |
| [26](#26-entrada-custo-e-saída-com-a-conta-da-reforma--28122026) | Entrada, Custo e Saída da grade | a grade mostra os números do quadro do produto | 65118 F7: CMV de 7,6550 para 7,5950 | Gabriel, 28/12/2026 |
| [27](#27-crédito-de-cbs-e-ibs-sem-o-st-e-o-ipi--28122026) | Base do crédito de CBS e IBS | o crédito sai sobre a base da nota do fornecedor | 65118 F25: GROSS depois reforma de 9,0672 para 9,0781 | Ian Barbosa, pelo Gabriel, 28/12/2026 |
| [28](#28-alterar-o-pré-pedido-devolve-o-que-foi-negociado--30122026) | Alterar o pré-pedido | preço digitado, verba, bonificação e cenário voltam como foram negociados | — | Gabriel, 29/12/2026 |
| [29](#29-bonificação-e-verba-na-folha-do-pré-pedido--30122026) | Bonificação e verba na folha do pré-pedido | só o papel: BONIFICAÇÃO (un., R$, %) e VERBA no lugar de Din e Merc | 44274: 72 un, R$ 468,00 e verba de R$ 543,60, onde saía 0,00 | Gabriel, 30/12/2026 |

---

## 1. O IVA e as alíquotas do ST de entrada vêm do PCEST — 10/12/2026

**A 9815:** tira o IVA e as alíquotas interna e externa (`PERCIVA`, `PERCALIQINT`, `PERCALIQEXT` do
item) da figura de **saída** da região: `PCTABPR.CODST → PCTRIBUT` (`IVA`, `ALIQICMS1`, `ALIQICMS2`).
No pré-pedido 44263, o 66632 da F7 foi gravado com 51,19 / 18 / 12 e ST 3,404001.

Ou seja, a 9815 usa a **fórmula do ST de entrada** com os **percentuais da figura de saída**. Os dois
STs que o gestor definiu são outros (Gabriel, 11/12/2026):

| ST | De onde vem | Conta | Onde aparece |
|---|---|---|---|
| **De entrada** | `PCEST`: `IVAULTENT`, `ALIQICMS1ULTENT`, `ALIQICMS2ULTENT` | `custo × ((1 + IVA) × int − ext)`, a fórmula do gestor | simulador (coluna ST entrada), carrinho, termo e **pré-pedido gravado** (`VLST`) |
| **De saída** | `PCTABPR.VLST`, valor pronto | nenhuma | simulador (coluna ST saída), carrinho e termo. **Não** vai para o pré-pedido |

O número da 9815 não bate com nenhum dos dois: no 66632 F7, entrada 0, saída 3,581023, 9815 3,404001.

**O simulador:** tira os mesmos três percentuais da **última entrada** do produto na filial:
`PCEST.IVAULTENT`, `ALIQICMS1ULTENT` e `ALIQICMS2ULTENT`. A fórmula é a mesma da 9815:
`C × (1 + IVA) × int − C × ext` sobre o custo não digitado, e `(N + IPI) × (1 + IVA) × int − N × ext`
sobre o NET digitado.

**Por quê:** decisão do gestor, trazida pelo Gabriel em 10/12/2026: "as alíquotas vêm da PCEST".
A figura de saída da região "realmente não é pra ter" ST, porque quando a compra tem ST a venda
dentro do estado não tem.

**Medida (sp48, bloco 8, homologação, 10/12/2026):**

| Produto | `PCEST` (última entrada) | ST aqui | Figura da região | ST na 9815 |
|---|---|---|---|---|
| 65120 F25 | 58,72 · 25 · 12 | 1,223655 (= o do gestor) | — | — |
| 66632 F7 | 0 · 0 · 0 | 0 | 51,19 · 18 · 12 | 3,404001 (pré-pedido 44263) |
| 35728 F7 | 65 · 18 · 12 | conta sobre o custo | sem ST | 0 (pré-pedido 44248) |
| 66633 F7 | 0 · 0 · 0 | 0 (pré-pedido web 44266) | 51,19 · 18 · 12 | 1,084772 (pré-pedidos 44229 e 44101) |

**Efeito:** muda o ST de entrada e o NET de cada item. O custo com ST de um produto não editado não
muda: é o `VLULTPCOMPRA`, como antes, e por isso o preço de venda dele não muda. Num produto com o NET
digitado, o custo da conta é `NET + ST entrada`, e por isso depende desta fonte.

**Na gravação do pré-pedido (Gabriel, 11/12/2026: "faça conforme o gestor informou"):** a regra vale
também para o `TAB_PRE_PEDIDO_ITEM`. A coluna `VLST` é o ST da compra, então é o ST de entrada:

| Coluna do item | A web grava | A 9815 grava |
|---|---|---|
| `PERCIVA`, `PERCALIQINT`, `PERCALIQEXT` | os do `PCEST` | os da figura de saída (`PCTRIBUT`) |
| `VLST` | ST de entrada pelo `PCEST`, 4 casas | ST pela figura de saída |
| `PRNET` | não digitado: `VLULTPCOMPRA − ST`; digitado: o NET | a mesma conta, com o ST dela |
| `PRCOMPRA` (= `PRFINAL`) | não digitado: `VLULTPCOMPRA + IPI` (**igual** à 9815); digitado: `NET + ST + IPI` (**difere**) | a mesma conta, com o ST dela |

Caso real (sp53, homologação, 11/12/2026), 66633 F7:

| | Web, 44266 (custo não digitado) | 9815, 44229 (NET 7,13 digitado) |
|---|---|---|
| IVA · int · ext | 0 · 0 · 0 | 51,19 · 18 · 12 |
| `VLST` | 0 | 1,0848 (7,13 × 1,5119 × 0,18 − 7,13 × 0,12) |
| `PRNET` | 7,125056 | 7,13 |
| `PRCOMPRA` | 7,125056 | 8,214772 |

O `PRNET`, que a exportação (etapa 3) manda à 220, fica quase igual; o `VLST` e o `PRCOMPRA`, não.

**Não usamos o `VLSTULTENT` pronto:** só 6.343 de 24.153 produtos (26%) fecham com a fórmula sobre
o `VLULTPCOMPRA` (sp48, 8b).

**Testes:** sp49 (a conta e a linha), sp5 (adaptação A13 da consulta), sp51 e sp52 (a conta da
gravação, igual na tela e na API) e sp53 (o pré-pedido gravado).

---

## 2. O pré-pedido é gravado de uma vez — 11/12/2026

**A 9815:** grava o cabeçalho e cada célula à medida que o comprador digita. Sobram cabeçalhos sem
item: 15.734 na posição `'L'` (SCHEMA_BANCO, pré-compra).

**O simulador:** grava o cabeçalho e todos os itens do fornecedor numa transação só, no fim, depois
de refazer a conta (D12). Se algo falha, não fica nada gravado.

**Efeito no WinThor:** nenhum. Só não há cabeçalho órfão.

---

## 3. NROITEM de 1 a n — 11/12/2026

**A 9815:** o `NROITEM` sobe a cada alteração do item. O 66632 do 44263 é o item 2.

**O simulador:** numera os itens de 1 a n, na ordem do carrinho.

**Efeito no WinThor:** nenhum.

---

## 4. Texto da OBS4 — 09/12/2026

**A 9815:** `9815 :: Pré-Pedido Nro. N`. **O simulador:** `Simulador web :: Pré-Pedido Nro. N` (D6).

**Efeito no WinThor:** nenhum: nada lê a `OBS4`. Serve para saber de onde o pré-pedido veio.

---

## 5. Não troca o plano padrão do fornecedor — 09/12/2026

**A 9815:** ao gravar, faz `UPDATE PCFORNEC SET CODPARCELA` com o plano escolhido.

**O simulador:** grava o plano só no pré-pedido (`CODPLPAG`); o quadro já vem com o plano do
fornecedor marcado (D5, D8). Não altera tabela `PC*`.

**Efeito no WinThor:** o plano padrão do fornecedor continua o mesmo.

---

## 6. QT_SUGERIDA nula — 09/12/2026

**A 9815:** calcula a quantidade sugerida (−326 no 66632 do 44263; −16 no 66633 do 44229).

**O simulador:** grava `QT_SUGERIDA` nula (D10). A sugestão não faz parte do simulador.

**Efeito no WinThor:** a STP não marca nada por causa da sugestão.

---

## 7. ST sempre calculado, sem guia e sem pauta — 11/12/2026

**A 9815:** usa `TIPOCALCST 'G'` (ST por guia), `VLST_FORANF` e pauta em 2.765 itens.

**O simulador:** sempre `TIPOCALCST 'N'`, `VLST_FORANF` e `VLPAUTA` 0, `PRFINAL = PRCOMPRA`
(D16, sp50).

**Efeito no WinThor:** nenhum: o `PRNET` não muda.

---

## 8. A exportação não apaga as sugestões órfãs — 11/12/2026

**A 9815:** antes de exportar, apaga da `PCSUGESTAOCOMPRAC` as sugestões sem item de **todos** os
pré-pedidos `'L'` (tracer de 08/12/2026), e dá `COMMIT` nisso antes de exportar.

**O simulador:** não apaga nada (D5). Escreve só as sugestões do pré-pedido exportado.

**Efeito no WinThor:** as órfãs que a 9815 deixar ficam até a 9815 exportar de novo. A web não
cria órfã: as sugestões e os itens entram na mesma transação.

---

## 9. A exportação trava o pré-pedido — 11/12/2026

**A 9815:** não trava o cabeçalho nem confere a posição dentro da transação.

**O simulador:** `SELECT … FOR UPDATE` no cabeçalho e só exporta o `'L'` (D7, D12). Uma segunda
exportação do mesmo pré-pedido espera a primeira e depois lê `'E'`.

**Efeito no WinThor:** nenhum, além de impedir duas sugestões para o mesmo pré-pedido.

---

## 10. Número da sugestão com nova tentativa — 11/12/2026

**A 9815:** `NUMSUGESTAO = MAX + ROWNUM`, sem nova tentativa.

**O simulador:** o mesmo número, com até 3 tentativas no `ORA-00001` (D13). Na 3ª, 409 "Nada foi
exportado; tente de novo".

**Efeito no WinThor:** nenhum.

---

## 11. Liberado com sugestão não é exportado — 11/12/2026

**A 9815:** um pré-pedido `'L'` com sugestão antiga (uma exportação que parou no meio) tem a órfã
apagada pela limpeza (8) e é exportado de novo. Se a sugestão antiga tiver itens, a limpeza não a
apaga, e o `INSERT` dos itens acha dois números para a mesma filial e falha. A sp56 (bloco 2) achou
pelo menos 20 pré-pedidos com várias sugestões na mesma filial, como o 44264 (4 na filial 7).

**O simulador:** não exporta e avisa com os números das sugestões que já existem (D17): "Confira na
220 antes de exportar de novo".

**Efeito no WinThor:** nenhum: a web não cria a segunda sugestão. Hoje não há nenhum Liberado com
sugestão (sp56, bloco 3).

---

## 12. A alteração só troca o antigo com o novo gravado — 14/12/2026

**A 9815:** clicar em editar já grava `'D'` no pré-pedido antigo. Quem desiste no meio deixa o antigo
`'D'` sem substituto.

**O simulador:** o antigo só vira `'D'` na mesma transação que grava o novo, depois da STP e antes
do único `COMMIT` (spec 2026-12-14, D9). Desistir não muda nada no banco. Um cancelamento ou uma
exportação do antigo ao mesmo tempo espera o `FOR UPDATE`, e quem chega depois recebe 409.

**Efeito no WinThor:** nenhum: não fica pré-pedido "em edição" para sempre.

---

## 13. Cancelar exige motivo — 14/12/2026

**A 9815:** dos 219 pré-pedidos cancelados na homologação, 10 não têm `MOTIVOPOS` (sp60, bloco 2).

**O simulador:** o motivo é obrigatório, texto livre de 1 a 200 caracteres, o tamanho da coluna (D5).

**Efeito no WinThor:** nenhum. O cancelamento mexe só no pré-pedido; o pedido já exportado se cancela
na 275.

---

## 14. A alteração reconsulta os preços de hoje — 14/12/2026

**A 9815:** a edição reabre a apuração da própria rotina.

**O simulador:** a alteração abre o simulador com os produtos do pré-pedido e as quantidades
gravadas. Verba, cenário e região voltavam no padrão (D7), porque o pré-pedido não gravava esses dados; desde
30/12/2026 a verba e o cenário voltam como foram negociados ([28](#28-alterar-o-pré-pedido-devolve-o-que-foi-negociado--30122026)).
Produto que não volta na consulta ou não pode entrar no carrinho aparece numa faixa, com o motivo (D8).

**O preço (Gabriel, 29/12/2026: "volte ao que o usuario escolheu"):** o NET que o comprador digitou
**volta**; o que veio do sistema é o de hoje. O pré-pedido não grava se o NET foi digitado, então a conta
do ST diz: no preço do sistema o ST é sobre o custo; no digitado, sobre o NET. Produto sem ST, ou que não
bate com nenhuma das duas, volta com o gravado. Todo preço diferente do de hoje aparece numa faixa, com os
dois valores e qual ficou. Medido em 29/12/2026: o 44268 tinha NET 20,00 no 55044 F7, e a alteração abria
com 19,182043 sem avisar. Spec `2026-12-29-simulador-alterar-com-as-escolhas-e-termo-gravado-design.md`,
etapa A; teste sp61, bloco 10.

**Efeito no WinThor:** o novo pré-pedido sai com o preço negociado no antigo, ou com o de hoje quando
ninguém o digitou.

---

## 15. A web não altera todo pré-pedido — 14/12/2026

**A 9815:** edita qualquer pré-pedido liberado (a medir).

**O simulador:** não altera pré-pedido com item numa filial que o usuário não acessa ou sem região
vinculada (D17), com bonificação, frete ou despesas gravados pela 9815, `TIPOCALCST` diferente de
`'N'`, ou produto repetido na mesma filial (D18). O botão fica desligado com o motivo; o caminho é
cancelar e gravar de novo. Cancelar continua valendo (D13).

**Efeito no WinThor:** nenhum: o novo nasceria sem esses itens ou valores.

---

## 16. A venda do mês vem do data mart, como na 9815 — 15/12/2026, refeita em 17/12/2026

**A 9815:** soma a `tab_ger_dm_fat_prod` por mês da data (`CONDVENDA IN (1,3,5,6,8)`), descontando a
devolução (`qde − qde_dev`) e filtrando `cod_comprador` = o comprador da sessão. G. Mês =
`round((mês−1 + mês−2 + mês−3) / 3, 2)`. Disponível = `QTESTGER − QTRESERV − QTINDENIZ`.

**O simulador (desde 17/12/2026, spec `2026-12-17-simulador-giro-e-cobertura-design.md`):** a grade e o
Relatório Pré-Compra somam o MESMO data mart, com a mesma regra (líquido, `CONDVENDA IN (1,3,5,6,8)`,
pela data da nota). Os números da venda e do G. Mês passam a ser os da 9815, com duas diferenças medidas
e aprovadas:

- **Sem o filtro de comprador (D6):** a venda do produto é do produto, venda quem vender. Na sp68 o
  filtro não pesou (um só comprador); com dois compradores no mesmo fornecedor, a 9815 mostra só a
  parte de quem emitiu.
- **O disponível desconta o bloqueado, não o indenizado (D4):** `QTESTGER − QTRESERV − QTBLOQUEADA`.
  O bloqueado não sai; o indenizado (avaria) já aparece à parte, na coluna Avar.

O mês atual vai **até ontem** (o data mart é carregado de noite), e o título da grade diz "até ontem".
O simulador também mostra duas coberturas que a 9815 não tem (a dos 3 meses fechados e a do ritmo do
mês pelos dias úteis da `PCDIASUTEIS`); as contas estão no
[RELATORIO_PRE_COMPRA.md, seção 6](RELATORIO_PRE_COMPRA.md#6-giro-e-cobertura-as-contas-e-por-que-são-as-certas).

**Em poucas palavras, por que trocamos:**
- **Por que usávamos o `PCEST`:** o próprio Winthor guarda nele a venda de cada mês pronta, em quatro
  colunas (`QTVENDMES` a `QTVENDMES3`). Bastava ler, sem somar nota nenhuma, e a grade já usava essas
  colunas.
- **O que deu errado:** essas colunas funcionam como uma fila que o Winthor empurra uma casa na virada do
  mês: o atual vira "mês passado", e assim por diante. Quando a virada roda atrasada, as vendas dos
  primeiros dias do mês novo ainda caem na casa do mês velho. Foi assim que 216 unidades do começo de
  setembro ficaram em agosto, e setembro saiu 25% menor no 65118/7. Além disso, as colunas não descontam
  a devolução.
- **Por que o data mart está certo:** soma nota por nota pela data da própria nota, como um
  `SUM(...) GROUP BY` mês da data, já descontando a devolução. Não depende de virada de mês. É a mesma
  fonte da 9815, e bateu exato com o `PCMOV` nos três meses fechados.
- **Na prática:** a cobertura do 65118/7 aparecia como 6,7 meses; a certa é 6,5.

**Antes (15/12 a 17/12/2026) era o `PCEST.QTVENDMESn`, e por que saiu:**
- **Homologação (sp68, 66632):** setembro deu 102 / 46 / 59 no data mart (F7 / F24 / F27) contra
  48 / 40 / 20 no `PCEST`.
- **Produção (sp74, 65118 na filial 7):** o `PCMOV` e o data mart batem entre si nos meses fechados
  (Nov 2.988, Out 1.392, Set 876, líquidos). O `PCEST` deu 3.012 / 1.404 / 660: setembro com 216 a menos
  (−25%).
- **A causa, vista na homologação:** Ago + Set somam 1.728 nas duas fontes, mas o `PCEST` põe 216 do
  começo de setembro em agosto. É a virada do mês do Winthor que rodou atrasada.
- O `QTVENDMES` também era bruto, com a devolução à parte em `QTDEVOLMESn`.
- **Efeito na cobertura do 65118/7:** 6,71 meses pelo `PCEST`; 6,48 pelo data mart, o mesmo número que
  o banco calcula (sp75).

**Efeito no WinThor:** nenhum: é leitura, só na tela e no papel.

---

## 17. Um plano de pagamento por filial — 16/12/2026

**A 9815:** guarda um plano por pré-pedido (`TAB_PRE_PEDIDO_CAB.CODPLPAG`), o mesmo para todas as
filiais.

**O simulador:** com mais de uma filial, o comprador escolhe um plano por filial. Cada um vai para a
`TAB_PRE_PEDIDO_PRAZO` (tabela nova do EPCTI, uma linha por filial, só `INSERT`), e o
`CODPLPAG` do cabeçalho recebe o plano da **menor filial** (ordem numérica: a 7 vem antes da 27), para
a 9815 e o job `ATUALIZA_VENC_PED_COMPRA` continuarem lendo um plano válido. Pré-pedido sem linhas na
tabela nova (os da 9815 e os da web de antes desta etapa) usa o plano do cabeçalho em todas as filiais.
Com uma filial, a tela é a de sempre.

**Por que fica assim:** cada filial pode negociar um prazo diferente com o fornecedor, e com um plano
só o das outras se perdia. Uma coluna no item foi descartada: a 9815 apaga e insere os itens, e o dado
sumiria (spec `2026-12-16-simulador-prazo-por-filial-design.md`, seção 4).

**Efeito no WinThor:** nenhum número muda. A 9815, ao abrir um pré-pedido da web com duas filiais,
mostra só o plano do cabeçalho (o da menor filial). A exportação não muda: a `PCSUGESTAOCOMPRAC` não
tem plano, e o prazo do pedido é definido na 220.

## 18. Prazo por filial na impressão do pré-pedido — 17/12/2026

**A 9815:** a folha do pré-pedido mostra um prazo só, o do cabeçalho (`TAB_PRE_PEDIDO_CAB.CODPLPAG`).

**O simulador:** a folha é a da 9815 (spec `2026-12-17-simulador-imprimir-pre-pedido-design.md`), com
uma diferença: quando as filiais têm planos diferentes na `TAB_PRE_PEDIDO_PRAZO` (entrada 17), a barra
"FIL:" de cada filial mostra o prazo dela. O cabeçalho continua com o prazo do cabeçalho, como a 9815.
Com um plano só (ou nenhuma linha na tabela nova), a folha é igual à da 9815. Filial sem linha usa o
prazo do cabeçalho.

**Por que fica assim:** sem o prazo da filial, o papel mandado ao fornecedor diria um prazo errado para
as outras filiais.

**Efeito nos números:** nenhum. Quantidades, preços e totais são os da 9815 (conferidos pela sp73 com a
foto do 44272).

---

## 19. O Furo sai do papel, e a cobertura no ritmo entra no lugar — 17/12/2026

**A 9815:** o Relatório Pré-Compra imprime o Furo na linha 2 da coluna Res. A conta do furo dá sempre
zero (ver o comentário no SQL).

**O simulador:** a linha 2 da coluna Res mostra a **Cobe.R**, a cobertura no ritmo do mês
([entrada 16](#16-a-venda-do-mês-vem-do-data-mart-como-na-9815--15122026-refeita-em-17122026)). A
Cobe (linha 1) fica só com a cobertura dos 3 meses fechados. "6,5 m · 4,3 m" na mesma célula media
16,4mm, e a coluna Cobe tem 9,8mm: a segunda conta sairia cortada. A folha já usa os 285mm, sem sobra.
No papel, "s/venda no mês" vira "s/vnd" (a coluna tem 10,5mm).

**Por que fica assim:** decisão do Gabriel, 17/12/2026. O Furo é uma coluna que sempre imprime 0; a
cobertura no ritmo é informação nova para a compra. Nenhuma largura muda.

**Efeito nos números:** nenhum. A grade não tem coluna de Furo; só o papel muda.

---

## 20. O custo médio das 3 últimas entradas — 18/12/2026

**A 9815:** mostra um custo médio só, o `PCEST.CUSTOFIN` (o C.Méd.F do Relatório Pré-Compra): o custo
médio do estoque, que anda a cada nota de entrada.

**O simulador:** a grade tem a coluna "Custo médio" ao lado do custo de compra, e a flag "Custo médio" do
formulário escolhe a fonte:
- **Custo médio do estoque** (até 18/12/2026, "Custo Fin"), o padrão das duas bases (`Bases.<base>.Regras.CustoMedioPadrao`): o mesmo
  `CUSTOFIN` da 9815. Nenhuma divergência.
- **Média das 3 últimas entradas**: a média ponderada pela quantidade do `PCMOV.CUSTOULTENTFIN` das 3
  últimas notas de compra da filial (`CODOPER = 'E'`, não canceladas). **Não existe na 9815.** O
  `PCMOV.CUSTOFIN` não serve: é o custo médio do estoque depois de cada nota (sp81, bloco 6).

**Por que fica assim:** decisão do Gabriel, 18/12/2026. O `CUSTOFIN` mistura o estoque antigo com as
compras novas e demora a mostrar um aumento do fornecedor; a média das últimas entradas mostra o custo
de compra de agora. Ex.: 31960 F7, `CUSTOFIN` 75,05 e as 3 últimas notas a 81,05 (+8%).

**Efeito nos números:** nenhum. A coluna só se mostra: preço, margem, Reforma, totais e o papel (o C.Méd.F
continua o `CUSTOFIN`) não usam o custo médio. Com a opção das 3 entradas, a página leva 0,24 s a mais
(sp81, bloco 5).

## 21. Os meses de estoque no resumo do fornecedor — 18/12/2026

**A 9815:** o resumo do fornecedor (depois do último produto do Relatório Pré-Compra) calcula os meses de
estoque em reais (`Meses_Est`, e `Meses_Est_Ger` no total) mas **não imprime**: o número só serve às contas
de estoque máximo.

**O simulador:** o Resumo de Verbas / Estoque ganha duas colunas depois de Pr.Venda, por filial e no total
(spec `2026-12-18-simulador-resumo-do-fornecedor-design.md`, R2):
- **Meses R$:** o `Meses_Est` da 9815, igual, com 1 casa: estoque a preço de venda ÷ média do
  faturamento **com CKT** dos 3 meses fechados (ver nº 22).
- **Meses Qtd:** disponível ÷ (venda dos 3 meses fechados ÷ 3), a conta da Meses de estoque pela média de 3 meses da grade, somada sobre
  todos os produtos do fornecedor na filial. O disponível vem do `PCEST`; a venda, do data mart
  `TAB_GER_DM_FAT_PROD`, com as condições de venda 1, 3, 5, 6 e 8. No total, Σ disponível ÷ (Σ venda ÷ 3).
- Sem venda nos 3 meses fechados: "s/venda", como a Cobe.

**Por que fica assim:** decisão do Gabriel, 18/12/2026: o comprador quer as duas leituras, "estoque e
R$". O número em reais diz quanto dinheiro está parado; o em quantidade, quanto tempo o estoque dura.

**Efeito nos números:** nenhum fora das duas colunas. A quantidade soma unidades de embalagens
diferentes, como a linha TOTAL FORNECEDOR da 9815 já faz; o gabarito avisa.

## 22. As contas da 9815 copiadas no resumo do fornecedor — 18/12/2026

**Regra:** a web produz os mesmos números da 9815, inclusive nos pontos que parecem defeito (27/08/2026).
O resumo do fornecedor copia estes, de propósito:

1. **O faturamento das contas é com CKT; o impresso é sem.** No SQL da 9815, `vlvendmes1` dentro dos
   `CASE` é a coluna da tabela (`VLVENDMES1`, com CKT), e não o apelido do `SELECT`
   (`VLVENDMES1_SEM_CKT AS vlvendmes1`): o Oracle não deixa usar o apelido na mesma lista. Por isso
   Meses R$, RL/Kg geral e %CKT dividem pelo faturamento com CKT, enquanto a coluna RL(Fat) mostra o sem
   CKT. Em produção, filial 7, outubro: 459.224,19 com CKT contra 457.862,68 sem.
2. **O %CKT do mês atual usa o DPK do mês anterior** (`peso_atual × DPK_ANT1`). DPK vazio vira 0,0000,
   como no PDF da homologação.
3. **O mês do Resumo Impostos sai do número do mês, sem o ano** (`TO_CHAR(DATA, 'MM')` comparado com o
   mês de hoje e os dois anteriores). Com a janela de 3 meses, nunca mistura anos.
4. **A junção com o cadastro de usuários** no Resumo Impostos deixa de fora as notas de RCA sem cadastro.
5. **%LB Min é 12 quando a margem está vazia.**
6. **A coluna PIS/COF do Resumo Impostos é só o PIS.** O SQL da 9815 calcula o PIS, o Cofins e a soma,
   mas o papel imprime o campo do PIS sob o rótulo "PIS/COF", e o %P/C é o do PIS. No PDF do 234, F7 ST
   outubro: 789 e 0,38% (o PIS + Cofins seria 4.423 e 2,13%). Copiamos o que o papel mostra.

**O que é relativo:** os meses do resumo são sempre o atual e os anteriores à data da emissão, como na
9815. Na homologação, cópia parada em outubro, novembro e dezembro saem zerados.

**Efeito nos números:** nenhum: é a 9815. Conferido contra o PDF do comprador 34 (fornecedor 234),
`referencia/9815-relatorio-pre-compra-234-2026-12-18.pdf`.

## 23. O %ST do Relatório Pré-Compra é o da última entrada — 23/12/2026

**A 9815:** o papel imprime o `PERCST` do cadastro de tributação (`PCTABTRIBENT`) e não mostra o valor do ST.

**O simulador:** o papel ganhou a **ST ult ent**, o valor por unidade da coluna ST entrada da grade, e o **%ST** ao lado
passou a ser o percentual dessa mesma conta: `(1 + IVA) × alíquota interna − alíquota externa`, com os percentuais da
última entrada (`PCEST`, [entrada 1](#1-o-iva-e-as-alíquotas-do-st-de-entrada-vêm-do-pcest--10122026)).

**Por que fica assim:** decisão do Gabriel, 23/12/2026. Com o `PERCST`, o papel mostraria um valor de ST com o % vazio ao
lado: no 48446 da F24, ST de 2,3370 e %ST "-", enquanto a grade diz 15,21%.

**Efeito nos números** (fornecedor 234, seis filiais, homologação, 23/12/2026; 649 linhas):

| O %ST do papel | Linhas |
|---|---|
| continua igual | 340 |
| era "-" e passa a ter o % da última entrada | 234 |
| tinha o % do cadastro e passa a "-": o produto não tem última compra nessa filial | 67 |
| tinha um % e passa a outro (48447 F12: 19,83 → 25,38) | 8 |

Nenhuma conta usava o `PERCST` (o ST que entra no preço é o da tabela de preço), e a grade já mostrava o % da última entrada.
A dica da coluna ST do grupo Preço, o único lugar da tela que ainda dizia o `PERCST`, passou a usar o mesmo %.

---

## 24. A oferta que vale hoje: uma só, e até o último dia — 23/12/2026

**A 9815:** busca o `PRECOFIXO` da `PCPRECOPROM` com `SYSDATE BETWEEN DTINICIOVIGENCIA AND DTFIMVIGENCIA`, na região e na filial.
O fim é gravado sem hora (00:00), então no último dia a oferta já não aparece. E, com duas ofertas valendo, a junção repete a
linha do produto.

**O simulador:** segue a consulta que o analista usa. `TRUNC(SYSDATE)` no lugar de `SYSDATE`: o último dia conta. Com mais de uma
oferta, sai a de **maior** preço, numa linha só.

**Por que fica assim:** decisão do Gabriel, 23/12/2026: "normalmente só temos um preço mesmo". A linha repetida contaria o
estoque e as vendas do produto duas vezes no TOTAL.

**Efeito nos números** (sp98, 23/12/2026): das 8.385 combinações de produto, região e filial com oferta, 6 têm duas, e em 4 os
preços diferem (1716 F24, 38834 F7, 59935 e 64173 F27). Nenhuma conta usa o preço oferta. A regra foi conferida na produção
em 28/12/2026 ([sp100](validacao/sp100_prova_da_oferta.sql)): nos quatro, saiu o maior preço.

**O que a regra não olha**, como a 9815: se a oferta é só de um cliente, supervisor ou ramo (`CODCLI`, `CODSUPERVISOR`,
`CODATIV`). Entre as 25.149 que valiam em 28/12/2026 nas seis filiais, nenhuma era assim. Se surgir uma, pode aparecer como a
oferta do produto.

**Zero não quer dizer que a filial não tem oferta**, e nisto o simulador é igual à 9815: só vale a oferta da região do
comprador. A F12 tinha 12.142 ofertas valendo em 28/12/2026, em oito regiões, nenhuma na 1. Quem tem a região 1 na F12 vê zero
em todos os produtos dela.

## 25. Caixa fechada na quantidade negociada — 28/12/2026

**A 9815:** nos tracers, grava a `QTPEDIDA` em unidades e não tem trava de quantidade quebrada: a consulta da impressão do
pré-pedido calcula a `qt_sug_cx`, que arredonda para cima a quantidade que não fecha a `QTUNITCX`.

**O simulador:** a Qtd. negociada só aceita múltiplo da caixa, na grade e no quadro do produto, e a nova coluna Caixas
negociadas faz a conversão, sempre com a `QTUNITCX` do cadastro. A quantidade também pode ser digitada em camadas (× lastro) ou em paletes (× `QTTOTPAL`), pelo cadastro da filial. O uso do `QTTOTPAL` como caixas por palete
está **em revisão**.

**Por que fica assim:** decisão do Gabriel, 28/12/2026: "não poderemos adicionar 25 unidades, pois a caixa tem 24". De 28 a
30/12/2026 a caixa podia ser trocada na tela; em 30/12/2026 ele pediu que ela fosse fixa. Se o vendedor informa outra caixa, o
cadastro muda primeiro.

**Efeito nos números:** nenhum. O pré-pedido continua gravado em unidades. O que não fecha a caixa de hoje reabre com a
quantidade como estava e o aviso na grade.

## 26. Entrada, Custo e Saída com a conta da Reforma — 28/12/2026

**O SQL original:** calcula ICMS, PIS, COFINS, CBS, custo, índice e CMV de antes da Reforma. Não conhece a bonificação nem a
verba, e a CBS da tabela de tributação entra cheia, dentro do índice.

**O simulador:** até 28/12/2026 os três grupos da grade mostravam essa conta, e o quadro do produto mostrava a da Reforma, com os
mesmos nomes de coluna. Agora a grade mostra os números do quadro. No grupo Custo, a Base CBS saiu (é igual ao Totalizador da
Entrada) e entraram o IBS e a Verba.

**Por que fica assim:** decisão do Gabriel, 28/12/2026: "Igual ao quadro".

**Efeito nos números**, medido na tela com o 65118 F7, 72.000 compradas + 10 bonificadas, cenário 2026, base de homologação:

| Coluna | Antes | Agora, igual ao quadro |
|---|---|---|
| ICMS da entrada | 1,8050 | 1,8047 |
| CBS do custo | 0,0487 (0,9%) | 0,0195 (0,36%, com a redução da Receita) |
| Totalizador do custo | 5,3661 | 5,3925 |
| Margem | 1,3013 | 1,2912 |
| ICMS da saída | 0,9186 | 0,9114 |
| CMV | 7,6550 | 7,5950 |

**O que não mudou:** o **Preço antes reforma** continua com a conta do SQL original (9,2525 no exemplo), e a Dif. (R$) e a Dif. (%)
continuam medidas contra ele. Por isso CMV + ST deixou de dar o Preço antes reforma. O GROSS depois reforma, o carrinho, o
pré-pedido e os impressos já usavam a conta certa para cada um e ficaram iguais. **Produto novo** continua com a conta de antes da
Reforma nos três grupos, como o quadro dele.

## 27. Crédito de CBS e IBS sem o ST e o IPI — 28/12/2026

**O SQL original e a planilha v3:** calculam o crédito sobre o custo com o ST de entrada e o IPI dentro, tirando só o ICMS, o PIS e a
COFINS de que há crédito.

**O simulador:** calcula sobre a base da nota do fornecedor, sem ST, IPI, ICMS, PIS e COFINS. Em produto com ST, sai também o ICMS do
próprio fornecedor, pela alíquota externa do ST. O ST e o IPI continuam no custo.

**Por que fica assim:** Ian Barbosa, 28/12/2026, pelo Gabriel: "o credito é o mesmo valor destacado na nota do fornecedor". O
crédito a mais deixava o custo e o preço de venda menores do que deveriam ser.

**Efeito nos números**, no 65118 F25 sem negociação, cenário 2026, base de homologação:

| | Antes | Agora |
|---|---|---|
| Base do crédito | 6,1999 | 3,9457 |
| Crédito de CBS + IBS | 0,0248 | 0,0158 |
| GROSS depois reforma | 9,0672 | 9,0781 |

Em 410 linhas da Colgate e da Reckitt (F7 e F25), antes de implementar:

| Linhas | 2026 | 2027 | 2033 |
|---|---|---|---|
| 216 com ST de entrada | média +0,17%, máx. +0,42% | média +2,05%, máx. +5,25% | média +4,62%, máx. +12,80% |
| 6 só com IPI | +0,06% | +0,64% | +1,72% |
| 188 sem ST e sem IPI | não mudam | não mudam | não mudam |

**O que não mudou:** o Totalizador da Entrada, o Preço antes reforma e o produto novo.

## 28. Alterar o pré-pedido devolve o que foi negociado — 30/12/2026

**A 9815:** ao editar um pré-pedido, reconsulta os produtos e mostra o preço de hoje. O preço digitado, a verba, a bonificação e o
cenário não voltam.

**A web:** grava com o pré-pedido, na `TAB_PRE_PEDIDO_TERMO`, o que o comprador escolheu. O "Alterar" devolve:

| Volta como foi negociado | Vem do cadastro de hoje |
|---|---|
| Custo NET digitado, mesmo diferente do de hoje | Custo NET que veio do sistema |
| bonificação, gera crédito, verba % e R$ | impostos que o comprador não trocou |
| IPI, ICMS, redução, PIS, COFINS, frete FOB, margem e ST de saída trocados | alíquotas da Reforma |
| cenário, parâmetros e condições do termo | |

A tela lista cada preço do pré-pedido diferente do de hoje, e diz qual ficou.

**Por que fica assim:** Gabriel, 29/12/2026: "volte ao que o usuario escolheu". Alterar a quantidade de um item não pode desfazer o
preço dos outros.

**O que não volta:**
- pré-pedido da 9815, ou de antes desta função: só o preço, deduzido pelo ST gravado. A tela avisa;
- região, com duas filiais ou mais: a consulta só aceita a do vínculo. A tela avisa se a gravada era outra;
- os Parâmetros salvos do comprador não mudam: os do pré-pedido valem só dentro da alteração.

**O termo pela consulta:** "Imprimir ▾ › Termo de negociação" imprime o termo gravado, com o número do pré-pedido e da filial
(`44272-F7`). Se a 9815 mudou os itens depois da gravação, não imprime, e diz por quê. A 9815 não tem esse termo.

## 29. Bonificação e verba na folha do pré-pedido — 30/12/2026

**A 9815:** o grupo BONIFIC tem duas colunas em R$, Din e Merc, de `BNFDIN` e `BNFMERC` da `TAB_PRE_PEDIDO_ITEM`. Não mostra
unidades nem %.

**A web:** grava essas colunas com 0, porque quem calcula e grava a bonificação é o WinThor, na 220 (D4, 08/12/2026). A folha
copiava a da 9815 e saía com 0,00 mesmo com bonificação negociada. Agora lê o termo gravado (`TAB_PRE_PEDIDO_TERMO`):

| Grupo | Coluna | Conta |
|---|---|---|
| BONIFICAÇÃO | Un. | bonificadas |
| | R$ | bonificadas × custo de compra |
| | % | bonificadas ÷ compradas; nos totais, bonificação em R$ ÷ compradas × custo de compra |
| VERBA | R$ | (compradas + bonificadas) × verba por unidade, como o total de verbas do termo |
| | % e R$/un | o que foi digitado: `5,00% + R$ 0,0500`; com sell in ou sell out, as partes: `5,00% (verba 3,00% + sell in 2,00%)` |

**Por que fica assim:** Gabriel, 30/12/2026: a bonificação negociada tem de sair na impressão, em unidades, R$ e %, junto da verba.

**Efeito nos números:** nenhum no `Vl.Total`, no `SubTotal` nem no TOTAL R$. Nada muda na gravação nem na exportação.

**Quando sai "—":** no pré-pedido sem termo gravado (da 9815, ou de antes de 30/12/2026) e no que a 9815 mudou depois da gravação.
A barra da tela diz o motivo. Se a 9815 tiver gravado `BNFMERC` ou `BNFDIN`, o R$ dela aparece. Se a leitura do termo falhar, a
folha não abre a impressão sozinha.

**O % com IPI:** o `Pr.Unit` da folha é custo + IPI, e a bonificação é só pelo custo. Por isso o % não é R$ ÷ `Vl.Total`.
