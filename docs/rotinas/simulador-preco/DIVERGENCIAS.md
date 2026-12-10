# Divergências de valores entre o simulador web e a 9815 (aba Pré-Compra)

Documento único e vivo, no molde do [DIVERGENCIAS.md da 9815](../9815-dre-gerencial/DIVERGENCIAS.md).
Toda diferença numérica entre o que o simulador mostra ou grava e o que a rotina 9815 mostra ou grava
na pré-compra tem de estar aqui, com três coisas: a medida, o motivo e a decisão registrada. O que
não estiver aqui é defeito, não escolha.

**Última revisão:** 10/12/2026.

---

## Índice

| # | Divergência | O que muda | Tamanho | Situação |
|---|---|---|---|---|
| [1](#1-o-iva-e-as-alíquotas-do-st-de-entrada-vêm-do-pcest--10122026) | IVA e alíquotas do ST de entrada | o ST de entrada e o NET de cada item | 66632 F7: 3,404001 na 9815, 0 aqui | **a pedido do gestor** em 10/12/2026 |

---

## 1. O IVA e as alíquotas do ST de entrada vêm do PCEST — 10/12/2026

**A 9815:** tira o IVA e as alíquotas interna e externa (`PERCIVA`, `PERCALIQINT`, `PERCALIQEXT` do
item) da figura de **saída** da região: `PCTABPR.CODST → PCTRIBUT` (`IVA`, `ALIQICMS1`, `ALIQICMS2`).
No pré-pedido 44263, o 66632 da F7 foi gravado com 51,19 / 18 / 12 e ST 3,404001.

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

**Efeito:** muda o ST de entrada e o NET de cada item. O custo com ST de um produto não editado não
muda: é o `VLULTPCOMPRA`, como antes, e por isso o preço de venda dele não muda. Num produto com o NET
digitado, o custo da conta é `NET + ST entrada`, e por isso depende desta fonte.

**Não usamos o `VLSTULTENT` pronto:** só 6.343 de 24.153 produtos (26%) fecham com a fórmula sobre
o `VLULTPCOMPRA` (sp48, 8b).

**Testes:** sp49 (a conta e a linha) e sp5 (adaptação A13 da consulta).
