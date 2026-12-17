# Divergências de valores entre o simulador web e a 9815 (aba Pré-Compra)

Documento único e vivo, no molde do [DIVERGENCIAS.md da 9815](../9815-dre-gerencial/DIVERGENCIAS.md).
Toda diferença numérica entre o que o simulador mostra ou grava e o que a rotina 9815 mostra ou grava
na pré-compra tem de estar aqui, com três coisas: a medida, o motivo e a decisão registrada. O que
não estiver aqui é defeito, não escolha.

**Última revisão:** 17/12/2026.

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
| [16](#16-a-venda-do-mês-vem-do-pcest--15122026) | Venda do mês e GMês no Relatório Pré-Compra | só o papel (a grade já usava o `PCEST`) | 66632 F27 setembro: 59 na 9815, 20 aqui (homologação) | Gabriel, 15/12/2026 |
| [17](#17-um-plano-de-pagamento-por-filial--16122026) | Plano de pagamento por filial | a 9815 mostra só o plano do cabeçalho (o da menor filial) | nenhum número muda | Gabriel, 16/12/2026 (spec P1–P9) |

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
gravadas, consultando os preços de hoje. NET digitado, verba, cenário e região voltam no padrão (D7),
porque o pré-pedido não grava esses dados. Produto que não volta na consulta ou não pode entrar no
carrinho aparece numa faixa, com o motivo (D8).

**Efeito no WinThor:** o novo pré-pedido sai com o custo de hoje, como uma gravação nova.

---

## 15. A web não altera todo pré-pedido — 14/12/2026

**A 9815:** edita qualquer pré-pedido liberado (a medir).

**O simulador:** não altera pré-pedido com item numa filial que o usuário não acessa ou sem região
vinculada (D17), com bonificação, frete ou despesas gravados pela 9815, `TIPOCALCST` diferente de
`'N'`, ou produto repetido na mesma filial (D18). O botão fica desligado com o motivo; o caminho é
cancelar e gravar de novo. Cancelar continua valendo (D13).

**Efeito no WinThor:** nenhum: o novo nasceria sem esses itens ou valores.

---

## 16. A venda do mês vem do PCEST — 15/12/2026

**A 9815:** soma a `tab_ger_dm_fat_prod` por mês da data (`CONDVENDA IN (1,3,5,6,8)`), descontando a
devolução (`qde − qde_dev`) e filtrando `cod_comprador` = o comprador da sessão. GMês =
`round((mês−1 + mês−2 + mês−3) / 3, 2)`. As colunas levam o nome do mês da data.

**O simulador:** a grade e o Relatório Pré-Compra leem `PCEST.QTVENDMES` (mês atual) a
`QTVENDMES3`, que o próprio Winthor mantém; GMês = média de `QTVENDMES1..3`. No papel as colunas
são "Atual" e o nome dos três meses anteriores à emissão (Gabriel, 15/12/2026). Os nomes supõem que o
Winthor virou o mês do `PCEST` no dia 1; numa base que não virou (a homologação), não batem.

**Medido (sp68, homologação, 66632):** a homologação é uma cópia que parou em outubro — o data mart
não tem novembro nem dezembro, e o mês atual do `PCEST` é outubro (F24 30 e F27 42, iguais ao
outubro do data mart). Setembro difere: data mart 102 / 46 / 59 (F7 / F24 / F27) × `PCEST` 48 / 40 / 20.
O filtro do comprador não pesou (um só comprador). A medir em produção.

**Por que fica assim:** o papel segue a grade (regra do Gabriel de 15/12/2026: nossos cálculos têm
prioridade), e a tela e o papel nunca divergem entre si.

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
