# Divergências de valores entre a versão web e a 9815

Documento único e vivo. Toda diferença numérica entre o que a tela web mostra e o
que a rotina 9815 mostra tem que estar aqui — medida, explicada e com a decisão
registrada. O que não estiver aqui é defeito, não escolha.

**Princípio que governa** ([ESPECIFICACAO.md §1](./ESPECIFICACAO.md)): a web reproduz a
9815 ao centavo, inclusive nos pontos que parecem defeito. Divergir é exceção, e
cada exceção precisa de três coisas: a medida, o motivo de não ser reproduzível, e
a aprovação do Gabriel.

**Última revisão:** 30/12/2026.

**Como este arquivo está organizado:** o índice, as divergências **em ordem numérica**, as
quatro seções transversais — as regras que nenhuma branch pode desfazer, o que *não* é
divergência, os riscos ainda não medidos e as armadilhas de medir —, e no fim o **histórico**
das validações. Divergência nova entra em ordem, no fim da sequência numerada, e ganha uma
linha no índice.

---

## Índice

| # | Divergência | Dimensões afetadas | Tamanho | Situação |
|---|---|---|---|---|
| [1](#1-a-coluna-média-em-um-centavo) | Coluna MÉDIA | todas | 1 centavo | aceita em 28/08/2026 |
| [2](#2-a-filial-única-no-subselect-de-centro-de-custo) | Filial única no `CCC` | C. Custo Principal | R$ 2,56 mi em 2 meses | **corrigida** em 31/08/2026 |
| [3](#3-centro-de-custo-simples-não-tem-referência) | Sem referência | Centro de Custo | não mensurável | validação manual pendente |
| [4](#4-correção-deliberada-o-detalhamento-agora-fecha-com-a-linha-do-dre) | Detalhamento não fecha com a linha | todas as linhas que abrem duplo clique | R$ 3,56 mi em 1 mês, mais estorno de baixa e contas escondidas | **corrigida de propósito** em 01–02/09/2026 · 162/162 |
| [6](#6-a-linha-receita-venda-ativo-sumia-da-tela--11092026) | `RECEITA VENDA ATIVO` escondida | todas | R$ 225 mil em 1 mês na filial 28 | **corrigida** em 11/09/2026 · dc23 24/24, dc24 69/69 |
| [7](#7-a-devolução-de-cliente-especial-oculto--14092026) | Devolução de cliente com `mostra_dre = N` | todas | R$ 958,95 em 1 ano na filial 7 | **corrigida** em 14/09/2026 · 70/70 ao centavo |
| [8](#8-o-último-centavo-do-modo-anos--14092026) | Arredondamento ao fundir 12 meses | todas, só no modo `anos` | 1 centavo por linha | **corrigida** em 14/09/2026 |
| [9](#9-o-resultado-operacional-sai-do-subtotal-positivo--14092026) | `RESULTADO OPERACIONAL` a partir do `SUBTOTAL POSITIVO` | C. Custo Principal | R$ 3,22 mi em 2 meses | **a pedido** em 14/09/2026 · dc32 25/25 · dc34 11/11 |
| [10](#10-indenizacao-de-merc-venc-e-avaria-vira-informativa--14092026) | `INDENIZACAO DE MERC. VENC. E AVARIA` não soma | as três dimensões conferidas | R$ 177 mil em 2 meses | **substituída pela 25** em 21/12/2026 |
| [11](#11-três-mudanças-de-ordem-e-de-exibição--21092026) | Sai a linha `Total das Despesas`, a indenização desce, as `- RAT` sobem, e as `TRANSPORTE T` vêm logo depois | todas | **nenhum valor muda** | **a pedido** em 21 e 23/09/2026 · dc34, dc35, dc36 e **dc65** |
| [12](#12-a-linha-é-a-conta-principal-e-não-os-dois-primeiros-dígitos--22092026) | O centro de custo deixa de ser agrupado por dois dígitos | C. Custo Principal | **nenhum valor muda** — 34 linhas viram 60 | **a pedido** em 22/09/2026 · dc61, dc62 e **dc64 45/45** |
| [14](#14-manutencao-de-veiculos-e-pneus-e-camaras-entram-nos-cálculos--25092026) | `Manutencao De Veiculos` e `PNEUS E CAMARAS` saem do bloco informativo e somam nas despesas operacionais; desde 08/10, fora da Conta Gerencial, cada lançamento cai na linha do seu centro ou grupo | todas · só Época | **+R$ 1.709.994,73** no lucro de julho/2026 na filial 7 | **a pedido** em 25/09 e 08/10/2026 · dc34, dc62, dc71 e dc91 |
| [15](#15-o-detalhamento-respeita-o-filtro-por-fornecedor--02102026) | Detalhamento com fornecedor filtrado | todas as telas de duplo clique | a despesa inteira da filial, contra a fatia do fornecedor | **a pedido** em 02/10/2026 · dc78 12/12 |
| [16](#16-a-coluna-ah--no-bloco-de-total--06102026) | Coluna `AH %` no total — soma dos `%AH`, **não** a variação do período | todas, só com mais de um mês | **nenhum valor muda** — coluna nova | **a pedido** em 06/10/2026 · dc13 43/43 |
| [17](#17-minas-rural-a-seção-sem-custo-é-a-1401--07102026) | Minas Rural: a seção tirada da venda e da devolução passa de `1601` para `1401` | todas, só no Minas Rural | **nenhum valor** nos meses medidos — jul a set/2026 | **ligada** em 07/10/2026 pela prova do trace · dc86 46/46 |
| [18](#18-minas-rural-as-contas-de-icms-viram-a-3003007--07102026) | Minas Rural: conta de ICMS do grupo 303 vira a `3003007` na despesa e no detalhamento | todas, só no Minas Rural | **R$ 38.054,11** no lucro de agosto/2026 na filial 10 | **ligada** em 07/10/2026 · dc89 bate ao centavo |
| [19](#19-as-colunas-provisionado-e-total-no-regime-competência--14102026) | Colunas **Provisionado** (títulos em aberto) e **Total** nos meses com aberto | todas, só em competência | colunas novas, também nos totalizadores de despesa; com o Provisionado ligado, **%AV e %AH sobre R + P** | **a pedido** em 14/10/2026 · dc92, dc93, dc94 |
| [20](#20-título-confirmado-tipolanc--c-conta-como-realizado-em-competência--22102026) | Em competência, o título **não pago com `TIPOLANC = 'C'`** (confirmado) conta como **Vl. Realizado** — a 9815 soma só o pago | todas as linhas de despesa, só em competência | `COMPRAS - RAT` de nov/2026 na filial 7: 20.607,18 → **35.207,33**; `FINANCEIRO - RAT`: 58.519,76 → 73.341,28 | **a pedido** em 22/10/2026 · dc92 · medido em 24/11/2026 |
| [21](#21-a-apuração-sem-as-baixas-estornadas-e-as-da-rotina-737-por-padrão--30102026) | Com o checkbox "Ocultar baixas estornadas e da rotina 737" — **marcado por padrão** —, a conta não soma baixa estornada nem a da 737 | todas as linhas de despesa; desmarcado, nada | `FINANCEIRO` de set/2026 na filial 25: 64.840,00 → **32.420,00**, e o lucro sobe o mesmo; na filial 7, as baixas vêm em pares e quase nada muda (704,14) | **a pedido** em 30/10/2026 · dc101 24/24, dc102 4/4 |
| [22](#22-toda-linha-zerada-some-com-mostrar-zeradas-desmarcado--11112026) | Com "Mostrar zeradas" desmarcado, some toda linha zerada — também a que tem lançamentos que se anulam ou só lançamentos ocultos pelo checkbox de estornos | todas | **nenhum valor muda** — só quais linhas aparecem | **a pedido** em 11/11/2026 · dc109 |
| [23](#23-o-checkbox-confirmados-separa-o-confirmado-do-realizado--24112026) | Checkbox **"Confirmados"**, desmarcado por padrão: marcado, o Vl. Realizado volta a ser só o pago (o da 9815) e o **Vl. Confirmado** ganha coluna; o Total soma o que está na tela | todas as linhas de despesa, só em competência | **nenhum valor muda** — separa a divergência 20 em duas colunas; %AV e %AH iguais | **a pedido** em 24/11/2026 · dc110, dc111, dc112 |
| [24](#24-despesas-financeiras-8101-depois-do-resultado-operacional--03122026) | `8101 DESPESAS FINANCEIRAS` sai das despesas operacionais e vai para depois do `RESULTADO OPERACIONAL`, junto da 8001 | só C. Custo Principal, só Época | **Sub-Total e RESULTADO OPERACIONAL mudam** pelo valor da 8101; LUCRO LIQUIDO igual | **a pedido** em 03/12/2026 · dc113 |
| [25](#25-indenizacao-de-merc-venc-e-avaria-nas-despesas-operacionais--21122026) | `INDENIZACAO DE MERC. VENC. E AVARIA` deixa de ser informativa e passa a somar nas despesas operacionais, antes do `Sub-Total`; substitui a 10 | as três dimensões conferidas · só Época | **Sub-Total e RESULTADO OPERACIONAL** mudam pelo valor da conta; **LUCRO LIQUIDO volta a bater** com a 9815 | **a pedido** em 21/12/2026 · dc114 30/30 |
| [26](#26-indenizacao-de-merc-venc-e-avaria-logo-abaixo-da-compras---rat--22122026) | `INDENIZACAO DE MERC. VENC. E AVARIA` fica sempre logo abaixo da `COMPRAS - RAT` | só C. Custo Principal · só Época | **nenhum valor muda** — só a ordem | **a pedido** em 22/12/2026 · dc115 32/32, dc116 13/13 |
| [28](#28-despesas-financeiras-em-dobro-e-receita-venda-ativo-zerada--30122026) | Dois defeitos nossos: a `8101 DESPESAS FINANCEIRAS` saía repetida e contada duas vezes, e a `8501 RECEITA VENDA ATIVO` saía zerada e fora do `LUCRO LIQUIDO` | só C. Custo Principal | o `LUCRO LIQUIDO` **sobe**, em 2026: R$ 2.012.000,00 na filial 28, R$ 538.541,54 na 34 e R$ 212.500,00 na 25; nas outras, nada | **corrigida** em 30/12/2026 · dc120 24/24, dc121 16/16, dc61 · falta a dc122, contra o banco |

---

## 1. A coluna MÉDIA, em um centavo

**Afeta:** todas as dimensões. **Tamanho:** um centavo, em 9 de 145 linhas.
**Decisão:** aceita em 28/08/2026. **Detalhe completo:** [ESPECIFICACAO.md §14](./ESPECIFICACAO.md).

A 9815 arredonda a MÉDIA por um caminho que não corresponde a modo nenhum de
arredondamento decimal — assinatura do `Extended` de 80 bits do Delphi, que o .NET
não tem. As nove linhas caem em ponto médio exato (`x,xx5`), onde a menor diferença
de representação decide.

Aceita porque MÉDIA é coluna derivada (`TOTAL ÷ meses`), não entra em identidade
contábil nenhuma, e reproduzi-la exigiria `double` em cálculo de dinheiro — errando
em 2 linhas mesmo assim.

**Reabrir se:** alguém usar a MÉDIA para decidir alguma coisa.

---

## 2. A filial única no subselect de centro de custo

**Afeta:** C. Custo Principal e Centro de Custo. **Tamanho medido:** R$ 2.564.063,37
em 2.269 lançamentos, 8,4% da despesa operacional, no cenário de 01/06 a 31/07/2026
com filiais 7/12/25. **Decisão:** corrigida — a web usa a lista completa de filiais.

### O defeito

Na consulta de estrutura, o subselect que descobre quais centros de custo existem
filtra por **uma filial só** — a última da seleção:

```sql
AND  FIN.CODFILIAL IN ('25')      -- com 7, 12 e 25 selecionadas
```

Na mesma consulta, o bloco de contas órfãs faz `UNION ALL` com as três, e a consulta
de valores também usa as três. Um único ponto ficou para trás; a lista de filiais foi
sobrescrita em vez de acumulada.

Como esse subselect decide **quais linhas existem**, e a consulta de valores calcula
**quanto cada linha vale** com todas as filiais, os valores dos centros de custo não
descobertos chegam à tela e são descartados por não terem linha correspondente. Não
caem no bloco de órfãs: aquele bloco marca `AntesLF = 'N'`, e os valores dessas contas
saem com `AntesLF = 'S'` — as chaves nunca se encontram. **A despesa some do relatório.**

### A prova

Duas execuções da própria 9815, com previsão registrada em git antes da segunda
([inc9f](./validacao/inc9f_PREVISAO_REGISTRADA.md), commit `2261afd` anterior ao log
`codlog 885086` das 12:04 de 31/08/2026):

| Filiais selecionadas | `TRANSPORTE T - (28)` |
|---|---|
| 7 e 12 | presente, **(1.575.853,48)** |
| 7, 12 e 25 | **linha não existe** |

O total bate ao centavo com a soma independente das três filiais: a despesa inteira
está em 7 e 12, e a filial 25 não contribui com nada. Marcar uma filial a mais
apagou R$ 1,57 milhão do relatório.

No cenário de 7/12/25, nove centros de custo principais somem do bloco operacional:
`TRANSPORTE T - (28)`, `MANUTENÇÕES E CARRETAS`, `DEPARTAMENTO PESSOAL - RAT`,
`CD MONTES CLAROS`, `EQUIPE PASTA MISTA / ATACADO`, `CD 3 CORAÇOES`, `ECOMMERCE`,
`CD UBERLANDIA` e `POTENCIAL`. `Sub-Total`, `RESULTADO OPERACIONAL`,
`Total das Despesas` e `LUCRO LIQUIDO` saem todos subestimados nessa medida.

### Quais valores divergem, linha por linha

Medido pela [inc9d](./validacao/inc9d_quanto_a_9815_deixa_de_somar.sql) em 31/08/2026.
Cenário: **01/06 a 31/07/2026, competência, filiais 7/12/25** — o mesmo da exportação de
dois meses. São as linhas do bloco operacional que a 9815 **não mostra** nesse recorte:

| Principal | Grupo | Lançamentos | Valor no período |
|---|---|---:|---:|
| 28 | TRANSPORTE T - (28) | 1.251 | **(1.575.853,48)** |
| 41 | MANUTENÇÕES E CARRETAS | 267 | (494.687,18) |
| 31 | DEPARTAMENTO PESSOAL - RAT | 106 | (150.867,42) |
| 40 | CD MONTES CLAROS | 244 | (117.407,17) |
| 27 | EQUIPE PASTA MISTA / ATACADO | 54 | (91.092,55) |
| 39 | CD 3 CORAÇOES | 173 | (87.124,57) |
| 30 | ECOMMERCE | 54 | (31.342,71) |
| 37 | CD UBERLANDIA | 87 | (11.382,32) |
| 34 | POTENCIAL | 33 | (4.305,97) |
| | **Fora da 9815** | **2.269** | **(2.564.063,37)** |
| | Bloco operacional que a 9815 mostra | 12.187 | (27.777.487,94) |
| | Total real | 14.456 | (30.341.551,31) |

`Sub-Total → Despesas Operacionais` exportado pela 9815 nesse cenário:
**(27.823.344,79)**. A medição do que ela mostra deu (27.777.487,94) — **0,16% de folga
não explicada**, provavelmente lançamentos posteriores ao retrato (ver armadilha 2 no
fim deste arquivo). Não altera a ordem de grandeza: **8,4% da despesa operacional**.

Nove linhas também somem do bloco depois do LUCRO LIQUIDO (`DIRETORIA`,
`FINANCEIRO - RAT`, `SEGURANÇA`, `EQUIPE P&G`, `CD GOV VALADARES` e outras), mas ali
**não há dinheiro envolvido**: a consulta de valores agrupa por conta depois do LUCRO
LIQUIDO, não por centro de custo, então essas linhas sairiam zeradas de qualquer jeito.

### O valor confirmado nas duas exportações

`TRANSPORTE T - (28)`, o maior deles, foi conferido diretamente nos dois xlsx: **(664.912,50)**
em junho e **(910.940,98)** em julho com 7 e 12 marcadas, e linha inexistente com 7/12/25.

A [inc9h](./validacao/inc9h_transporte_t_por_filial.sql) quebrou esse valor por filial e
por mês — **e cada mês bate ao centavo com a exportação da 9815**:

| Filial | jun/2026 | jul/2026 | Subtotal | Lançamentos |
|---|---:|---:|---:|---:|
| 7 | (661.735,77) | (877.431,30) | **(1.539.167,07)** | 1.170 |
| 12 | (3.176,73) | (33.509,68) | (36.686,41) | 81 |
| 25 | — | — | **sem lançamento** | 0 |
| **Total** | **(664.912,50)** | **(910.940,98)** | **(1.575.853,48)** | **1.251** |

A linha `Total` desta tabela é idêntica à linha `TRANSPORTE T - (28)` da exportação de
7 e 12, mês a mês. A contagem de 1.251 lançamentos também bate com a inc9d.

Duas consequências:

1. **A filial 25 não tem um único lançamento** nesse centro de custo, confirmando de forma
   independente o que a inc9e já dizia pela estrutura. Ela não some por falta de dado —
   some porque foi marcada.
2. **97,7% do valor é da filial 7.** Marcar a 25 apaga do relatório, quase inteira, a
   despesa de transporte da filial 7 — que continuou selecionada o tempo todo.

### O tamanho da divergência depende de qual filial sobra

Da [inc9e](./validacao/inc9e_previsao_por_filial.sql), mesmo período. Quais centros de
custo principais **entram na estrutura** conforme a filial que sobrou na variável:

| Principal | Grupo | com `'7'` | com `'12'` | com `'25'` |
|---|---|:---:|:---:|:---:|
| 27 | EQUIPE PASTA MISTA / ATACADO | ✅ | — | — |
| 28 | TRANSPORTE T - (28) | ✅ | ✅ | — |
| 30 | ECOMMERCE | ✅ | — | — |
| 31 | DEPARTAMENTO PESSOAL - RAT | ✅ | — | — |
| 33 | MERCHANDISING | — | — | ✅ |
| 34 | POTENCIAL | ✅ | — | — |
| 37 | CD UBERLANDIA | ✅ | — | — |
| 38 | CD GOV VALADARES | ✅ | — | ✅ |
| 39 | CD 3 CORAÇOES | ✅ | — | — |
| 40 | CD MONTES CLAROS | ✅ | — | — |
| 41 | MANUTENÇÕES E CARRETAS | ✅ | — | — |

Os demais principais (10, 11, 12, 14 a 25, 29, 32, 36, 80 a 99) entram nos três casos.

**Nenhuma das três filiais produz o conjunto completo.** Com `'7'` falta só
`MERCHANDISING`; com `'25'` faltam nove; com `'12'`, dez. O relatório que o usuário vê
depende de qual filial o Delphi guardou por último — não de quais ele marcou.

### O que ainda não está medido

Para não confundir o que foi conferido com o que foi deduzido:

- Os valores da tabela acima são do recorte de **três filiais**. Das nove linhas, só
  `TRANSPORTE T - (28)` foi quebrada por filial e por mês (inc9h) — e essa fechou ao
  centavo contra a exportação. As outras oito não têm essa quebra.
- Não medimos o efeito nas dimensões de **Centro de Custo simples**, onde a granularidade
  é o centro de custo inteiro e o defeito é muito maior. Falta referência (divergência nº 3).
- A folga de 0,16% na conferência do Sub-Total continua sem explicação fechada.

### Por que não foi replicado

Diferente dos outros defeitos da 9815, este **não é uma função**: o resultado depende
de qual filial sobrou numa variável do Delphi.

1. Na tela web a seleção é um conjunto de checkboxes, **sem ordem**. Não existe
   "última filial" para replicar.
2. O trace de 31/08 mostrou `IN ('12')` com 7 e 12 selecionadas — a última da lista.
   Mas isso vem de uma amostra; não sabemos se é ordem de lista ou de clique.
3. A própria rotina é incoerente: no bloco de baixo o autor acumulou as filiais.
   Não há comportamento coerente a reproduzir.

### Visto de novo em 30/12/2026, com 24 e 34

Na exportação de 2026 inteiro, a 9815 procurou os centros na **24**, e não na última da lista:
`POTENCIAL`, `COMPRAS`, `FINANCEIRO`, `JURIDICO` e `JOVEM APRENDIZ` não têm linha lá, nem
zerada, e somam **R$ 240.994,93** de despesa no ano. A amostra de 31/08 não vira regra: que
filial ela usou só se sabe olhando que linhas a exportação trouxe.

### O que a web faz

Usa a lista completa de filiais selecionadas no subselect. Consequência visível:
**C. Custo Principal mostra mais linhas que a 9815 quando mais de uma filial é
selecionada**, e os totalizadores ficam maiores em módulo.

### Como conferir

Selecione **uma filial só**. Nesse caso não há divergência possível — a lista completa
e a última filial são a mesma coisa —, e a web tem que bater ao centavo com a 9815.

**Evidências:** [inc9](./validacao/inc9_filial_no_subselect_cc.sql) ·
[inc9b](./validacao/inc9b_cc_principal_alcancavel.sql) ·
[inc9c](./validacao/inc9c_cc_principal_periodo_da_exportacao.sql) ·
[inc9d](./validacao/inc9d_quanto_a_9815_deixa_de_somar.sql) ·
[inc9e](./validacao/inc9e_previsao_por_filial.sql) ·
[inc9f](./validacao/inc9f_PREVISAO_REGISTRADA.md)

---

## 3. Centro de Custo simples não tem referência

**Afeta:** Centro de Custo. **Tamanho:** não mensurável. **Situação:** validação manual
com o negócio, pendente.

A análise por Centro de Custo **nunca funcionou** na 9815: falha sempre com `ORA-00923`,
por um parêntese sobrando no SQL montado pelo Delphi. Atrás dele espera um `ORA-01722`,
porque o código tem até dois separadores (`9701.001.02`) e não sobrevive a `TO_NUMBER` —
1.666 dos 1.757 centros de custo têm ponto.

Na web a chave de agrupamento é `VARCHAR2` e o defeito deixa de existir por construção.
Mas **não há resultado antigo para comparar**: é a única dimensão que precisa de
conferência manual com quem entende do negócio.

A divergência nº 2 também atinge esta dimensão, e com força muito maior — ali a
granularidade é o centro de custo inteiro, não os dois primeiros dígitos. Como não há
referência, não dá para medir.

---

---

## 4. Correção deliberada: o detalhamento agora fecha com a linha do DRE

**Esta é a primeira vez que a web sai de propósito do que a 9815 faz.** Decisão do Gabriel
em 01/09/2026, ao ver a medição abaixo. Instrução de reversão no fim da seção.

### O que a 9815 faz

Duas telas de detalhamento, abertas com duplo clique no valor, não somam o valor da linha
que foi clicada. Medido no cenário do print de 01/09/2026 — C. Custo Principal, caixa,
agosto/2026, filiais 7, 12 e 25:

| Linha clicada | DRE | Detalhamento | Diferença |
|---|---|---|---|
| `(+) RECEITA BRUTA` | 55.753.802,35 | 52.193.509,49 | 3.560.292,86 |
| `(-) ABAT./DESC.` | 4.663.258,65 | 4.663.258,6534 | — bate |
| `(-) DEVOLUCAO` | 1.256.167,12 | 1.370.523,10 | 114.355,98 |
| `(=) RECEITAS LIQUIDAS` | 49.834.376,58 | 46.159.727,74 | 3.674.648,84 |

O total do detalhamento é a soma das **15.444** linhas do `resultado.xlsx`, não da tela
carregada pela metade — a conferência não tem esse atalho.

**A lista de lançamentos não tem o problema.** `DIRETORIA` fecha em −256.840,02 e
`COMPRAS - RAT` em −278.024,83, ambas idênticas à linha do DRE. A correção abaixo não
toca nela.

### Por que não fecha

As duas telas da própria 9815 consultam com critérios diferentes:

| | Query do DRE | Query do detalhamento |
|---|---|---|
| Receita bruta | `SUM(ptabela * qt)` | `SUM((ptabela - nvl(st,0)) * qt)` |
| Devolução | junta `PCPEDC` exigindo `CONDVENDA IN (1,3,5,6,8)`, e `PCPRODUT` por junção interna | não tem nenhum dos dois; em compensação aplica `mostra_dre = 'S'` |

E as **duas telas de detalhamento discordam entre si** sobre a mesma devolução: a de
receita por cliente arredonda o item em duas casas e a de motivos em quatro, dando
1.370.523,10 contra 1.370.523,2318 para o mesmo conjunto de notas.

### O que a web faz

O detalhamento passa a usar **os critérios da linha do DRE**:

- receita bruta soma `ptabela * qt`, sem subtrair ST;
- devolução usa o mesmo recorte e o mesmo arredondamento da apuração, nas duas telas.

O resultado é que o total do detalhamento fecha com o valor clicado.

### Por que aqui a fidelidade cede

A regra do projeto é reproduzir a 9815 inclusive no que parece defeito, e ela se sustenta
porque o alvo é o **número**: se a web mostrasse outro valor, ninguém saberia qual acreditar.

Aqui é o oposto. As duas telas da 9815 mostram números diferentes **para a mesma coisa**,
e uma delas já contradiz a outra — não existe "o número da 9815" a preservar. Replicar
seria escolher preservar a contradição, e a contradição é justamente o que o detalhamento
existe para resolver: quem clica está perguntando "de onde vem este valor". Uma resposta
que não soma o valor perguntado não responde nada.

### A correção foi medida — 01/09/2026

[dc2](./validacao/dc2_receita_por_cliente_corrigida.sql) registrou as cinco previsões antes
de rodar, e as cinco bateram:

| Coluna | Antes | Previsto | Medido |
|---|---|---|---|
| `REC_BRUTA` | 52.193.509,49 | 55.753.802,35 | 55.753.802,354557 |
| `DESCONTO` | 4.663.258,65 | 4.663.258,65 | 4.663.258,65342 |
| `DEVOLUCAO` | 1.370.523,10 | 1.256.167,12 | 1.256.167,12 |
| `REC_LIQUIDA` | 46.159.727,74 | 49.834.376,58 | 49.834.376,581137 |
| `CUSTO_LIQ` | 36.960.829,81 | 37.039.545,89 | 37.039.545,88513 |

**A contagem de clientes caiu de 15.444 para 15.443** — exatamente um. A diferença da
devolução, 114.355,98, é ao centavo o valor de `POTENCIAL COMERCIO E DIST. LTDA`
(codcli 174297), que aparecia na lista antiga com receita bruta zero: existia ali só por
causa de uma devolução que não passa no critério da apuração. Com o critério corrigido o
cliente some inteiro, e a linha some junto.

Isso é coerente com a aritmética, mas não foi provado diretamente — quem quiser fechar,
roda o bloco de devolução de dc2 com `AND cli.codcli = 174297` e confere que volta vazio.

A [dc10](./validacao/dc10_o_que_sobra_alem_do_st.sql) corroborou por outro lado em 02/09: os
dois critérios de devolução devolvem **1.684 e 1.682 notas**, e a diferença de valor entre
eles é 114.355,98 ao centavo. Duas notas a mais, o mesmo valor — compatível com um único
cliente, que é o que a contagem de clientes já dizia.

### A devolução por motivo também fechou — 01/09/2026

[dc3](./validacao/dc3_devolucao_por_motivo_corrigida.sql), previsão registrada antes de rodar:

| | Antes (9815) | Previsto | Medido |
|---|---|---|---|
| Total | 1.370.523,2318 | 1.256.167,12 | **1.256.167,12** |
| `PPART` somado | 100,02 | 100,00 ± 0,03 | 100,01 |
| Motivos | 27 | — | 27 |

**Nenhum motivo desapareceu.** A troca de critério mexeu nos valores — `DESACORDO COM O
PEDIDO` sai de 307.239,3733 para 307.239,24, efeito das duas casas — mas as 27 linhas
continuam lá, e a contagem de notas de cada motivo não mudou. É o esperado: a devolução
que saiu na tela de receita era de um cliente, não de um motivo inteiro.

Com isto **as três telas fecham com a linha clicada**: receita por cliente e devolução por
motivo pela correção, e a lista de lançamentos porque já fechava.

**Custo:** a consulta de receita levou **116,9 s**. A da 9815 levava 30,3 s — a diferença vem das
junções que o critério da apuração exige (`PCPEDC`, `PCMOVCOMPLE`, `PCPRODUT` na
devolução). Fechar os números veio primeiro; a otimização é assunto à parte.

> Medição revista em 02/09: os 116,9 s foram **a frio**. No uso real o duplo clique vem
> depois de uma apuração do mesmo período, e aí a mesma consulta responde em 8,2 s —
> [ver adiante](#o-detalhamento-da-receita-não-custa-dois-minutos-sempre).

### Como reverter

Em `DreGerencialQueries`, nas consultas de detalhamento:

1. **Receita bruta** — trocar `MV.ptabela * MV.qt` por `(MV.ptabela - nvl(MV.st,0)) * MV.qt`
   nos blocos de venda.
2. **Devolução** — remover a junção com `PCPEDC` e o filtro `CONDVENDA`, remover a junção
   interna com `PCPRODUT`, acrescentar `nvl(esp.mostra_dre,'S') = 'S'`, e voltar o
   arredondamento da tela de motivos para `round(..., 4)`.

**Quando isso faria sentido:** se a conferência contra a 9815 passar a ser feita tela a
tela em vez de número a número, e alguém precisar que o detalhamento web reproduza a
exportação antiga do detalhamento — inclusive a diferença. Enquanto a conferência for do
DRE, fechar é o comportamento útil.

### O que continua sem resposta

Não sabemos **qual dos dois critérios a 9815 considera certo** — se a receita bruta deveria
ou não descontar ST é uma pergunta contábil, não de código, e as duas telas dela respondem
diferente. A web escolheu o critério da linha do DRE porque é o que já foi conferido ao
centavo contra a rotina antiga em milhares de células. Se a área contábil disser que o
certo é o outro, muda a linha do DRE também — e aí é outra conversa, bem maior.

---

## 5. A receita da transportadora vinha zero — 10/09/2026

Reportado por usuário: com a filial **28 EPC-TRANSP** selecionada, `RECEITA BRUTA` na web
saía **0,00**; a 9815, no mesmo filtro, trazia **1.152.705,09**.

### A causa: nós somamos item, a 9815 soma cabeçalho

| | 9815 | Nossa web (antes) |
|---|---|---|
| Granularidade | cabeçalho da nota (`PCNFSAID`) | **item** (`PCMOV`) |
| Receita bruta | `Σ nvl(NF.VLTABELA, NF.VLTOTGER)` | `Σ MV.ptabela · MV.qt` |
| Junções | só a nota | `+ PCMOV + PCMOVCOMPLE + PCPRODUT` |
| Código fiscal | **exclusão** na nota (`NOT IN 522,…`) | **inclusão** no item (`IN 5102,…`) |

`NF.numtransvenda = MV.numtransvenda` é junção **interna**: nota sem item desaparece da
soma inteira. E EPC-TRANSP é transportadora — emite CT-e.

Medido pela [dc15](./validacao/dc15_receita_da_transportadora.sql), no período do reporte:

| | |
|---|---|
| Notas no período | **607** |
| Notas **sem** item em `PCMOV` | **607 — todas** |
| `ESPECIE` | `'CO'` em todas |
| `CONDVENDA` | **nula** em todas — entram na 9815 só pelo `OR NF.ESPECIE = 'CO'` |
| `VLTABELA` | **nulo** em todas; o valor vem inteiro de `VLTOTGER` |
| Códigos fiscais da nota | 5353 (601 notas), 6932, 6353, 5932 |
| O que a web via | 0 itens, receita nula |

**Não era a lista de códigos fiscais.** Essa era a primeira hipótese — que faltavam os
códigos de serviço de transporte na lista de inclusão —, e a dc15 a descartou: sem item, não
há `CODFISCAL` de item para incluir. Uma correção na lista teria parecido plausível e não
mudaria nada.

### Por que passou pelas quatro conferências

As validações do faturamento — [inc4](./validacao/inc4_comparacao_faturamento.sql) e
[inc8](./validacao/inc8_mensal_vs_periodo.sql) — usaram as filiais **7, 12 e 25**, todas de
distribuição. **Nenhuma transportadora entrou em nenhum dos quatro cenários.** Uma lista de
inclusão por item só inclui o que alguém previu, e ninguém previu frete: é o defeito que
fecha ao centavo em quatro cenários e quebra no quinto.

### A correção

Um **terceiro bloco** em `FaturamentoPorMes`, somando o cabeçalho **só das notas sem item**,
com `NOT EXISTS` garantindo que nada some duas vezes. Os filtros são os da 9815, que é a
referência para este caso. `ST`, `PIS`, `COFINS` e devolução entram como zero — é o que a
rotina traz para a 28, e coerente com CT-e não ter imposto de mercadoria.

**Aditivo de propósito:** nota com item continua somando exatamente como antes, então os
números conferidos não deviam se mexer.

### Medido, e a correção está validada — 10/09/2026

A [dc16](./validacao/dc16_notas_sem_item_por_filial.sql) respondeu as duas perguntas:

| | |
|---|---|
| Cenário de referência (7, 12, 25 em 01/08 a 27/08) | **nenhuma linha** — não existe nota sem item ali |
| Todas as 9 apuráveis, agosto/2026 | **só a 28**: 1.812 notas, 4.034.347,40 |

Nenhuma outra filial do filtro tem nota sem item. O bloco novo só encosta na 28.

**Pela API, com período fechado.** Filial 28, agosto inteiro: `RECEITA BRUTA`
**4.034.347,40** — o mesmo valor que a dc16 mediu por SQL, de forma independente.

E o cenário da [dc9](./validacao/dc9_colunas_da_receita.mjs), reapurado depois da mudança:

| Linha | Agora | dc9 (02-03/09) | |
|---|---:|---:|---|
| `(+) RECEITA BRUTA` | 55.754.350,05 | 55.754.350,05 | idêntico |
| `(-) ABAT./DESC.` | −4.663.263,35 | −4.663.263,35 | idêntico |
| `(-) DEVOLUCAO` | −1.256.167,12 | −1.256.167,12 | idêntico |
| `(=) RECEITAS LIQUIDAS` | 49.834.919,58 | 49.834.919,58 | idêntico |
| `(=) CMV LIQ.` | −39.158.687,34 | −39.158.522,17 | **−165,17** |

**As quatro primeiras idênticas ao centavo são a prova de que o bloco novo somou zero ali.**
Se ele tivesse pegado alguma nota naquelas filiais, a receita bruta teria mudado — ela é a
primeira coisa que o bloco toca.

Os −165,17 do CMV **não podem vir do bloco novo** pelo mesmo argumento: ele soma
`NVL(NF.VLCUSTOFIN,0)` das mesmas notas que somariam receita, e receita não mudou. É o
padrão já registrado neste documento — quatro linhas paradas e o CMV andando é recálculo de
custo no Winthor, o mesmo fenômeno que moveu 2,1 milhões entre 02 e 03/09.

> **Erro de método na primeira tentativa desta conferência.** Rodei 01/08 a **27/08** e
> comparei com os números da dc9, que são de 01/08 a **31/08**. As cinco linhas divergiram —
> a receita em 14,3 milhões — e por um instante pareceu regressão grave. Não era: eram
> cenários diferentes. O alvo de comparação faz parte da medição, e conferir contra número
> de outro recorte produz um alarme que custa mais que o defeito que ele denuncia.

**Resíduo conhecido:** nota que **tem** item, mas cujos itens caem fora da lista
`MV.CODFISCAL IN (5102,…)`, continua não somando em lugar nenhum — o primeiro bloco a exclui
pelo filtro, o terceiro pelo `NOT EXISTS`. Não é o caso da 28; o bloco 4 da dc15 é quem mede
se existe em outra filial.

### O valor que subia a cada consulta

Três leituras do mesmo cenário, em minutos: **1.137.050,01** (planilha), **1.137.229,05**
(relato) e **1.152.705,09** (dc15). Não é defeito: o período termina **no dia corrente** e a
transportadora está emitindo CT-e agora. É a armadilha 2 — a base viva — e o alvo de
comparação num período que inclui hoje muda enquanto se mede. Para conferir contra a 9815,
usar período **fechado**.


---

## 6. A linha RECEITA VENDA ATIVO sumia da tela — 11/09/2026

**Defeito nosso, corrigido.** Não era divergência de valor: o número sempre esteve certo. A
linha é que não aparecia, e o total continuava contando com ela.

### O sintoma

Filial 28, agosto/2026, competência, C. Custo Principal. A 9815 mostra:

| Linha | Valor |
|---|---:|
| RESULTADO OPERACIONAL | 2.015.344,94 |
| RECEITAS FINANCEIRAS | 65,71 |
| **RECEITA VENDA ATIVO** | **225.000,00** |
| LUCRO LIQUIDO | 2.240.410,65 |

Nossa API devolvia **os quatro valores ao centavo**, inclusive os 225.000,00 — mas a linha
vinha com `semMovimento: true`, e a tela esconde tudo que tem essa marca enquanto *Mostrar
contas zeradas* está desmarcada.

### Por que era pior do que uma linha faltando

Os 225.000,00 continuavam somados no `LUCRO LIQUIDO`. A tela mostrava 2.240.410,65 — o valor
certo — sobre um conjunto de linhas visíveis que somava 225 mil a menos. **Quem conferisse à
mão chegaria a um número diferente do total impresso logo abaixo, e nada na tela explicava a
diferença.** Um valor errado alguém questiona; uma soma que não fecha sem motivo aparente
corrói a confiança na tabela inteira.

### A causa

A linha vem do bloco injetado de `PCNFSAID`/`PCPREST` — o `union all` no fim da consulta de
despesas —, e esse bloco traz `0 as QdeReg`. Fielmente: a 9815 escreve exatamente isso.
Nossa regra de visibilidade olhava **só** a contagem de lançamentos.

A correção usa o critério que a própria 9815 aplica ao montar a estrutura,
`where VPAGO <> 0 or qdereg <> 0`: esconde apenas quando não há lançamento **e** não há
valor. O caso oposto, já conferido, continua valendo — `DESCONTO FUNCIONÁRIOS` fecha em 0,00
com 16 lançamentos e aparece.

### O "defeito irmão" não existia, e eu criei um no lugar dele

Ao corrigir a linha escondida, supus que o duplo clique abriria uma tela vazia: o
detalhamento de lançamentos consulta `PCLANC`, e não é de lá que esses 225.000,00 vêm.
Acrescentei uma guarda tirando o detalhamento de toda linha sem lançamento.

**Não verifiquei a consulta antes de decidir.** `DreDetalheQueries.Lancamentos` já tinha o
mesmo `union all` de `PCNFSAID`/`PCPREST` da 9815 — inclusive documentado nos binds da
própria função, `{2} filiais da venda de ativo`. A guarda desligou um detalhamento que
funcionava, e ficou no ar por cerca de vinte minutos, até o Gabriel mandar a exportação da
9815 com a tela cheia de dados.

A lição é de método, não de código: **uma suposição sobre o que uma consulta faz é barata de
conferir e cara de errar.** O custo aqui foi baixo porque o Gabriel tinha o dado à mão.

### O detalhamento, conferido campo a campo

`receita_venda.xlsx` traz um lançamento só, e é ele que as quatro dimensões devolvem:

| Campo | Valor |
|---|---|
| Rec.Num. | 0 |
| Índice | A |
| Histórico | CHASSI C/ MOTOR E CAB. 10/11 CH 9534N8242BR118465 |
| V. Pago | 225.000,00 |
| Nota / Prest. | 400 / 1 |
| Fornecedor | TOP AGRONEGOCIOS LTDA (174697) |
| Func. Lanc | LORRANI.BEATRIZ |
| Num. Trans / Banco | 3081026 / 168 |
| As quatro datas | 25/08/2026 |

O histórico é o campo a vigiar: ele não vem de `PCLANC.HISTORICO` como todos os outros, e
sim do produto do CIAP (`max(PCPRODCIAP.DESCRICAO)`). Se esse subselect quebrar, a linha
continua somando certo e aparece **sem descrição** — defeito que a soma não denuncia.

A chave do recorte é escrita à mão em cada dimensão (`400`, `8501`, `4000004`, `8501`), e
apuração e detalhamento precisam usar a mesma: basta uma divergir para a tela abrir vazia numa
dimensão só. dc24, **69/69**, cobre as quatro.

> **A linha voltou a sair zerada de 22/09 a 30/12/2026**, só em C. Custo Principal, onde a chave
> ainda era `85`. Ver a [28](#28-despesas-financeiras-em-dobro-e-receita-venda-ativo-zerada--30122026).

### Conferido

dc23, **24/24**, nas quatro dimensões — o mesmo valor chegando por nomes diferentes
(`Outras Receitas`, `RECEITA VENDA ATIVO`, `Receita Com Venda De Ativo`) — mais a filial 7
como contraprova, onde não há venda de ativo e nenhuma linha nova apareceu. A conferência
principal é a **invariante**, não o valor de uma linha: *nenhuma linha escondida tem valor*.
Visíveis na 28: 37 antes, 38 depois — exatamente uma a mais.

---

## 7. A devolução de cliente especial oculto — 14/09/2026

**Afeta:** todas as dimensões, em qualquer período. **Tamanho medido:** R$ 958,95 de
devolução e R$ 633,39 de CMV de devolução em 2025 inteiro, filial 7, competência.
**Decisão:** corrigida e conferida em 14/09/2026 — 70/70 ao centavo.

### O defeito

`cliente_especial` tem uma marca `mostra_dre`. Quando ela é `N`, a 9815 tira o cliente do
DRE, e o filtro aparece **em todos os blocos** da consulta de faturamento dela:

```sql
AND ( (nvl(esp.mostra_dre,'S') = 'S') or (nvl(PED.CONDVENDA,1) in (5)) )
```

Na nossa `FaturamentoPorMes` o filtro estava nos **três blocos de venda** e faltava no de
**devolução**. O cliente ficava meio de fora: a venda dele não somava e a devolução somava.

Note que a exceção aqui é `PED.CONDVENDA`, não `NF.CONDVENDA` como nos blocos de venda —
devolução não tem nota de saída, e é o pedido que carrega a condição.

### A medida

2025 inteiro, competência, C.Custo Principal, filial 7 — a nossa impressão contra a
exportação da 9815. Das **70 linhas comparáveis, 61 batiam ao centavo**; das nove que não
batiam, sete eram cascata, e as duas de origem caminhavam juntas, no desenho exato de uma
devolução a mais:

| Linha | 9815 | Nós | Diferença |
|---|---|---|---|
| `(-) DEVOLUCAO` | (10.892.993,70) | (10.893.952,65) | somávamos **958,95** a mais |
| `(=) CMV LIQ.` | (312.135.833,53) | (312.135.200,14) | tirávamos **633,39** a mais |

`CMV LIQ. = VLCUSTOFIN − VLCMVDEVOL`, então devolução a mais deixa o CMV **menos**
negativo. O resto — `RECEITAS LIQUIDAS`, `LUCRO BRUTO`, `RESULTADO OPERACIONAL`,
`LUCRO LIQUIDO` — é cascata das duas: −325,56 = −958,95 + 633,39.

Nenhuma linha de despesa divergiu. `ST` também não, e `PIS`/`COFINS` divergiram por outro
motivo — a divergência 8 abaixo.

### Conferido

Nova apuração de 2024 e 2025 em 14/09/2026, mesmos parâmetros, contra a mesma exportação:
**70 de 70 linhas comparáveis ao centavo**, incluindo as nove que divergiam. Sobram dez
linhas só na nossa tela, todas `0,00` nos dois anos — a exportação saiu sem "Mostrar contas
zeradas", diferença de exibição e não de número.

[`dc27_devolucao_mostra_dre.sql`](./validacao/dc27_devolucao_mostra_dre.sql) fica no
repositório para isolar o que o filtro tira, caso o valor precise ser aberto por cliente:
espera-se 958,95 de `VLDEVOLUCAO` e 633,39 de `VLCMVDEVOL`.

### O que fica de fora

O **detalhamento** de `(-) DEVOLUCAO` (`DevolucaoPorMotivo`, `ReceitaPorCliente`) não tem o
filtro — e a 9815 também não o tem nessas telas. Fiel como está; não mexer.

---

## 8. O último centavo do modo `anos` — 14/09/2026

**Afeta:** só o modo **`anos`**, o único em que uma coluna cobre mais de um mês.
**Tamanho:** um centavo por linha de faturamento. **Decisão:** corrigida em 14/09/2026.

A 9815 totaliza os valores **que ela exibe**, já arredondados a duas casas. Nós somávamos a
precisão cheia do Oracle e arredondávamos no fim — e as frações dos doze meses se acumulam
até virar um centavo.

`MontadorDre` já aplicava essa regra coluna a coluna, com o comentário registrando a mesma
lição. Faltava uma camada abaixo, em `FaturamentoDre.Somar`, que é quem funde doze meses
numa coluna de ano — e por isso o furo aparecia só no `anos`.

Em 2025, filial 7: `ABAT./DESC.`, `PIS` e `COFINS` erraram um centavo; `RECEITA BRUTA` e
`ST` escaparam por sorte do arredondamento.

---

## 9. O `RESULTADO OPERACIONAL` sai do `SUBTOTAL POSITIVO` — 14/09/2026

**Afeta:** só **C. Custo Principal**, e só a linha `RESULTADO OPERACIONAL`.
**Tamanho medido:** R$ 3.217.035,41 em 01/06 a 31/07/2026, filiais 7/12/25, competência.
**Decisão:** divergir, a pedido do Gabriel em 14/09/2026.

### O que mudou na tela

`RATEIO DESP. CORPORATIVAS` e `VERBAS MARGEM` nascem no bloco pós-operacional, entre o
`RESULTADO OPERACIONAL` e o `LUCRO LIQUIDO`. Elas sobem para logo abaixo do `LUCRO BRUTO`, e
uma linha nova soma os três:

```
SUBTOTAL POSITIVO = LUCRO BRUTO + RATEIO DESP. CORPORATIVAS + VERBAS MARGEM
```

A ordem é aplicada em `MontadorDre.PromoverCreditos`, **não** no `ID` de `EPCPARDRE`: aquela
tabela é do Winthor e a 9815 lê a mesma coluna — reordenar lá mudaria a rotina antiga junto.

Em C. Custo Principal `RATEIO DESP. CORPORATIVAS` aparece **duas vezes, com o mesmo nome**:
uma entre as despesas operacionais e outra entre os créditos. Sobe só a segunda, e o que a
separa são as flags `AntesRo = 'N'` e `AntesLl = 'S'` — pelo rótulo é impossível.

### O número que muda

| | 9815 | Aqui |
|---|---|---|
| `RESULTADO OPERACIONAL` | `LUCRO BRUTO + Sub-Total` | `SUBTOTAL POSITIVO + Sub-Total` |

Medido pela **nossa API** em 01/06 a 31/07/2026, filiais 7/12/25, competência — o cenário
exportado da 9815 em `periodo_de_dois_meses_com_AH`:

| Linha | Junho/2026 | Julho/2026 | Total |
|---|---:|---:|---:|
| LUCRO BRUTO | 13.910.162,18 | 14.342.336,00 | 28.252.498,18 |
| VERBAS MARGEM | 1.041.633,41 | 577.090,00 | 1.618.723,41 |
| RATEIO DESP. CORPORATIVAS | 694.843,00 | 903.469,00 | 1.598.312,00 |
| **SUBTOTAL POSITIVO** | 15.646.638,59 | 15.822.895,00 | **31.469.533,59** |
| Sub-Total Desp.Op. | (14.680.489,71) | (16.464.250,43) | (31.144.740,14) |
| RESULTADO OPER. — antes | | | (2.892.241,96) |
| **RESULTADO OPER. — agora** | 966.148,88 | (641.355,43) | **324.793,45** |
| Total das Despesas | (11.944.025,41) | (14.376.431,87) | (26.320.457,28) |
| LUCRO LIQUIDO | 1.966.136,77 | (34.095,87) | 1.932.040,90 |

As duas últimas linhas **não** foram mexidas por esta divergência — elas já trazem o efeito da
[divergência 10](#10-indenizacao-de-merc-venc-e-avaria-vira-informativa--14092026), medida
logo depois no mesmo cenário. Sem ela seriam (26.143.289,22) e 2.109.208,96.

O `RESULTADO OPERACIONAL` sobe **R$ 3.217.035,41**, que é exatamente a soma dos dois créditos
promovidos — como tem que ser.

> **Não compare a tabela acima com a exportação da 9815 deste cenário.** O `LUCRO BRUTO` bate
> ao centavo, mas as linhas de despesa de C. Custo Principal não batem, e isso é a
> [divergência 2](#2-a-filial-única-no-subselect-de-centro-de-custo), não esta: a 9815
> descobre os centros de custo olhando **uma filial só** e apaga linhas do relatório. O
> `RESULTADO OPERACIONAL` que ela exporta para este cenário é 429.153,39, e o nosso **pela
> regra antiga** já era (2.892.241,96) antes desta mudança.

### O que **não** muda, e por quê

**Esta mudança move um número só.** `LUCRO BRUTO`, `Sub-Total`, `Total das Despesas` e
`LUCRO LIQUIDO` saem dela intactos — a promoção é de **posição, não de bloco**: as duas
linhas mantêm `AntesLl = 'S'` e seguem dentro do `Total das Despesas` exatamente uma vez.
(A divergência 10, do mesmo dia, mexe no `Total das Despesas` e no `LUCRO LIQUIDO` por outro
motivo.)

O risco real da mudança é a **contagem dupla** — os créditos aparecem no subtotal de cima e
continuam no `Total das Despesas`. O que prova que ela não acontece é a identidade:

```
LUCRO LIQUIDO = RESULTADO OPERACIONAL + Σ(pós-operacional restante)
```

Conferida ao centavo na exportação acima. É por isso que o `LUCRO LIQUIDO` continua saindo do
`LUCRO BRUTO`, e não do `SUBTOTAL POSITIVO`.

### O espaço que não era espaço

`VERBAS MARGEM` está cadastrada com **espaço não separável** (U+00A0) entre as palavras. Um
`Trim().ToUpper()` devolve uma string que *parece* `"VERBAS MARGEM"` em qualquer log e em
qualquer depurador, e não é igual a ela — a promoção ficava pela metade, com o subtotal
somando só o rateio, e nada na tela denunciava. `MontadorDre.Normalizar` passou a colapsar
qualquer espaço em branco; a dc32 faz o mesmo, senão falharia pelo mesmo motivo.

### Conferido

[dc32](./validacao/dc32_subtotal_positivo.mjs), **25 conferências**, em 14/09/2026: a ordem, o
subtotal fechando em cada coluna e no total, a composição com as três parcelas, o
`RESULTADO OPERACIONAL` saindo do subtotal, o `LUCRO LIQUIDO` inalterado e a identidade que
prova a ausência de contagem dupla. Mais as outras duas dimensões, que não ganham a linha e
mantêm o `RESULTADO OPERACIONAL` da 9815 ao centavo.

A dc32 também confere que a **ocorrência operacional** do rateio continua antes do
`Sub-Total`. Se a promoção tivesse pego a errada, uma despesa sairia de dentro do `Sub-Total`
sem mudar o número dele — e nenhum total denunciaria.

---

## 10. `INDENIZACAO DE MERC. VENC. E AVARIA` vira informativa — 14/09/2026

> **Substituída em 21/12/2026 pela [divergência 25](#25-indenizacao-de-merc-venc-e-avaria-nas-despesas-operacionais--21122026).**
> Na Época a linha não é mais informativa: soma nas despesas operacionais. O texto abaixo
> continua valendo como história e para a Minas Rural, onde `InformativasPorPedido` ainda casa.

**Afeta:** as três dimensões conferidas — C. Custo Principal, Conta Gerencial e Grupo de
Contas. `Centro de Custo` fica de fora porque nunca foi conferida contra nada (divergência 3).
**Tamanho medido:** R$ 177.168,06 em 01/06 a 31/07/2026, filiais 7/12/25, competência — o
mesmo valor nas três. **Decisão:** a pedido do Gabriel em 14/09/2026.

A linha nasce no bloco pós-operacional e somava no `Total das Despesas` e, por ele, no
`LUCRO LIQUIDO`. Passa a receber o mesmo tratamento que `ST`, `PIS` e `COFINS` já têm no
cabeçalho: **aparece com valor e não entra em conta nenhuma**.

| | 9815 | Aqui |
|---|---:|---:|
| `Total das Despesas` | (26.143.289,22) | (26.320.457,28) |
| `LUCRO LIQUIDO` | 2.109.208,96 | 1.932.040,90 |

A diferença é exatamente o valor da linha nos dois casos.

### O selo não é decoração

O `title` do selo na tela diz *"esta linha não entra nos totalizadores"*. Marcar sem tirar da
soma faria a tela afirmar uma coisa e fazer outra — o pior tipo de defeito nesta rotina,
porque nada denuncia. Por isso a marca e a exclusão saem do mesmo lugar
(`MontadorDre.MarcarInformativas`), e não de dois pontos que alguém pode mudar em separado.

A linha também sai das **parcelas** do `Total das Despesas` na tela de composição. Continuar
listada ali faria a conferência de quem soma à mão não fechar por exatamente o valor dela.

**O detalhamento não muda:** os lançamentos existem e o duplo clique continua abrindo. O que
mudou é de que soma ela participa, não de onde vem o valor.

### As três dimensões, e três eixos diferentes

É a **mesma conta** vista por três recortes que agrupam por objetos diferentes. Levantado em
[dc33](./validacao/dc33_indenizacao_nos_tres_eixos.sql):

| dimensão | a linha é | chave | identidade |
|---|---|---|---|
| Conta Gerencial | uma conta (`PCCONTA`) | 3000165 | `3000165\|NSS` |
| C. Custo Principal | um centro de custo principal | 97 | `97\|NSS` |
| Grupo de Contas | um grupo (`PCGRUPO`) | — | **não existia** |

Em Grupo de Contas a conta some dentro do grupo **300 `Despesas Adm e Vendas`**, que no bloco
pós-operacional é feito de três contas e só três:

```
  Rateio Corporativo      1.530.298,70
  Rateio Epoca ES            68.013,30   } = 1.598.312,00
  INDENIZACAO ...           177.168,06
  ───────────────────────────────────
  grupo 300 (pós-op)      1.775.480,06
```

**A saída foi não colapsar a conta.** A consulta de Grupo de Contas já sabe fazer isso: as
linhas depois do `LUCRO LIQUIDO` saem por `CODCONTA` e as de antes por `codgrupo`
(`decode(AntesLF,'N',CODCONTA,codgrupo)`). A conta 3000165 virou uma exceção nessa regra, na
**estrutura e nas despesas**, e o grupo passou a exibir 1.598.312,00 — exatamente os dois
rateios.

Não é inventar linha: ela já existe sozinha no cadastro (`EPCPARDRE` ID 1249, nomeada ali
`Verba Indenização`). O que a dimensão fazia era colapsá-la.

### Por código, não por rótulo

A primeira versão desta regra casava o **nome** da linha. Medido em 14/09/2026, isso é frágil
por dois motivos:

- os rótulos vêm de cadastros **diferentes** em cada dimensão — `PCCONTA.CONTA` numa,
  `PCCENTROCUSTO.DESCRICAO` noutra. Renomear um sem o outro desligava a regra em silêncio;
- `VERBAS MARGEM` está cadastrada com espaço não separável, e existe uma conta `Indenizacao`
  (3000050) de nome parecido, no bloco operacional.

Hoje a regra casa `chave|AntesRoAntesLlAntesLf`, montada por `MontadorDre.Identidade` — a
mesma função que gera o `ChaveOrdem`, para as duas não poderem divergir. A chave sozinha não
bastaria: `RATEIO DESP. CORPORATIVAS` tem a **mesma** chave (96) nas duas ocorrências, e são
as flags que separam a operacional (`96|SSS`) da promovida (`96|NSS`).

### Conferido

[dc32](./validacao/dc32_subtotal_positivo.mjs), **25 conferências**, e
[dc34](./validacao/dc34_tres_dimensoes_concordam.mjs), **11**, em 14/09/2026.

A dc32 cobre a linha marcada nas três dimensões, ausente das parcelas do `Total das Despesas`,
com valor no período — sem o que a conferência seguinte não provaria nada —, e a identidade
`LUCRO LIQUIDO = RESULTADO OPERACIONAL + Σ(pós-operacional restante)`, que ignora as linhas
`naoSoma`: **se a informativa voltasse a somar, ela falharia pelo valor exato da linha.**

A **dc34 é a rede de segurança desta divergência**, e é de outro tipo: ela exige que as três
dimensões fechem no mesmo `LUCRO LIQUIDO`. Não confere nenhuma causa de quebra em
particular — confere o efeito que todas elas produzem. A exceção da estrutura discordar da
exceção das despesas, alguém lançar outra conta no centro de custo 97, um código ser
reaproveitado, uma dimensão nova entrar sem a regra: tudo isso separa os três números.
Inclusive o que ninguém previu.

| dimensão | LUCRO BRUTO | Total das Despesas | LUCRO LIQUIDO |
|---|---:|---:|---:|
| grupo-contas | 28.252.498,18 | (26.320.457,28) | 1.932.040,90 |
| conta-gerencial | 28.252.498,18 | (26.320.457,28) | 1.932.040,90 |
| ccusto-principal | 28.252.498,18 | (26.320.457,28) | 1.932.040,90 |

### Como reverter

São **quatro peças, e as duas primeiras andam juntas**. Desfazer só uma delas deixa o pior
estado possível: a linha aparece em Grupo de Contas, sem marca, somando.

1. `DreGerencialQueries.EstruturaGrupoDeContas` — apagar os dois ramos
   `when PAR.CODGRUCONTA = 3000165` do par de `CASE`.
2. `DreGerencialQueries.DespesasGrupoDeContas` — trocar
   `case when AntesLF = 'N' or CODCONTA = 3000165 then CODCONTA else codgrupo end` de volta
   por `decode(AntesLF,'N',CODCONTA,codgrupo)`, **no SELECT e no GROUP BY**. As duas
   expressões têm de continuar idênticas.
3. `MontadorDre.InformativasPorPedido` — tirar a entrada da dimensão que não deve mais
   excluir. Tirar as três desfaz a divergência inteira.
4. `dc32` (o `temInformativa` da dimensão) e `dc34` (que passa a falhar de propósito —
   apagar o arquivo se a decisão for que as três **não** precisam concordar).

Reverter só a 3 mantendo 1 e 2 é o estado ruim descrito acima. Reverter só 1 e 2 é limpo: a
entrada do montador deixa de casar com qualquer linha e a dimensão volta ao que era.

Para voltar ao casamento por **rótulo**, o commit anterior a este tem as duas listas na forma
antiga; mas leia a seção acima antes — os dois defeitos que ela descreve continuam lá.

---

## 11. Três mudanças de ordem e de exibição — 21/09/2026

Pedido do Gabriel. **Nenhuma delas muda um número** — e isso não é sorte, é o critério que
decidiu como cada uma foi feita. As três juntas afastam a tela da 9815 só na aparência.

| O quê | Efeito no valor |
|---|---|
| A linha `Total das Despesas` sai da tela | nenhum — o `LUCRO LIQUIDO` nunca leu essa linha |
| `INDENIZACAO DE MERC. VENC. E AVARIA` desce para depois do `LUCRO LIQUIDO` | nenhum — ela já não somava desde a divergência 10 |
| As contas terminadas em `- RAT` sobem para o começo do bloco delas | nenhum — nenhuma atravessa uma linha calculada |

### A linha `Total das Despesas`

Ela deixou de ser usada. O `LUCRO LIQUIDO` continua idêntico porque é calculado em
`MontadorDre.MontarMes` a partir da variável `totalDespesas`, que soma as linhas de conta —
ele nunca leu o valor da linha exibida.

**O preço, aceito na mesma conversa:** a tela deixa de fechar lendo de cima para baixo. Antes
dava para conferir `LUCRO BRUTO + Total das Despesas = LUCRO LIQUIDO` a olho; agora quem
quiser conferir soma as linhas do bloco à mão.

No front, `total-despesas` continua existindo como **passo de cálculo** dentro de
`recalculoDoDre.ts` — é dele que o lucro líquido sai, lá como aqui. O que mudou é que nenhuma
conta arrastada cai no encaixe dele: `ancoraDoEncaixe` procura a próxima calculada abaixo, e
agora essa é o `LUCRO LIQUIDO`. O total se conserva — o que antes chegava ao lucro líquido por
dentro do total das despesas agora chega direto. **A dc35 é quem garante**, comparando as duas
aritméticas linha a linha nas três dimensões.

### A indenização desce

Ela deixou de somar em 14/09 (divergência 10) e continuava aparecendo no meio do bloco
pós-operacional, onde tudo em volta soma. Agora está junto das outras que não somam.

**Mover é seguro exatamente porque ela já é informativa** — está fora dos dois blocos de soma,
então mudar de lugar não tira nem põe nada. Se um dia uma linha que SOMA for descida por essa
mesma regra, o número muda, e aí a regra deixou de ser esta.

O critério no código é a marca `Informativa`, não o nome da conta: quem marcar outra
informativa amanhã não precisa lembrar de mexer na ordenação, e a tela continua coerente.

### As contas de rateio sobem

São as oito terminadas em `- RAT`: COMPRAS, CONTABILIDADE, FINANCEIRO, INFORMATICA, MARKETING,
RECURSOS HUMANOS, DEPARTAMENTO PESSOAL e JURIDICO.

**O bloco é o trecho entre duas linhas calculadas**, e não as flags `AntesRo`/`AntesLl`. A
diferença importa: os créditos promovidos pela divergência 9 aparecem entre o `LUCRO BRUTO` e
o `SUBTOTAL POSITIVO` carregando `AntesLl = 'S'`, que é a flag do bloco pós-operacional.
Ordenar pelas flags os mandaria de volta para baixo e desfaria a promoção.

**`COMPRAS - RAT` existe nos dois blocos**, e foi ela que definiu o escopo da mudança. O
Gabriel escolheu reordenar *dentro de cada bloco* em vez de reordenar o DRE inteiro justamente
por isso: subir a ocorrência pós-operacional a faria somar no `Sub-Total` e no
`RESULTADO OPERACIONAL`, que hoje não a incluem.

> **A armadilha do `RAT`, e ela quase passou.** `ADMINISTRATIVO` contém a sequência —
> administ**RAT**ivo —, e `RATEIO DESP. CORPORATIVAS` começa com ela. Um `Contains("RAT")`
> arrastaria as duas para o topo, e a tela pareceria certa para quem não conferisse conta por
> conta. O teste é de **sufixo**: `RAT` como última palavra do nome.

### As de transporte terceirizado vêm logo depois — 23/09/2026

Pedido do Gabriel: as contas `TRANSPORTE T` sobem junto, **imediatamente após** as de rateio.
A ordenação de cada bloco passa de duas faixas para três:

| | |
|---|---|
| 1º | rateio — as oito que terminam em `- RAT` |
| 2º | transporte terceirizado — as que começam em `TRANSPORTE T`, hoje os `28xx` |
| 3º | todo o resto, na ordem do cadastro |

`AgruparRateios` virou `AgruparFamilias`, e o `OrderBy` — que é estável no LINQ — passou a
usar `Familia(linha)`. **Nenhuma conta atravessa uma linha calculada**, então nenhum valor
muda: dc34, dc35 e dc64 seguem passando sem alteração.

> **A armadilha, e desta vez ela foi evitada antes de acontecer.** O cadastro tem DUAS
> famílias de transporte separadas por uma letra: os `22xx` — `TRANSPORTES MATRIZ`,
> `TRANSPORTE MINAS RURAL`, `TRANSPORTE - CD RIO` — e os `28xx` — `TRANSPORTE T - (28)`,
> `TRANSPORTE T CD UBERLANDIA`, `TRANSPORTE T - P&G`. Um `Contains("TRANSPORTE")` arrastaria
> as duas, e a tela pareceria certa para quem não conferisse conta por conta — exatamente o
> erro que o `ADMINISTRATIVO` quase causou na regra do `- RAT`.
>
> O teste é `StartsWith("TRANSPORTE T ")`, **com o espaço ao final**. O `S` de `TRANSPORTES`
> cai antes do espaço, então o prefixo já separa os dois grupos sozinho; o espaço impede que
> um `TRANSPORTE TERCEIRIZADO` cadastrado amanhã entre por engano. Ele não existe hoje, e é
> justamente por isso que o teste precisou ser escrito agora.

A [dc65](./validacao/dc65_familias_na_ordem.mjs) confere a ordem em cada bloco, que a primeira
`TRANSPORTE T` vem **imediatamente** depois da última `- RAT` — o pedido foi "logo após", e
não "em algum lugar acima do resto" —, e que nenhum `22xx` foi classificado como
terceirizado. Ela reescreve as três regras em vez de importar a implementação: um teste que
importa o que testa não acusa quando a regra muda de um lado só.

Medido em junho/2026, filial 7: **13 centros `22xx` ficaram no resto, 6 centros `28xx`
subiram**, e a transição cai entre as posições 7 e 8 do bloco operacional.

### Como foi conferido

| | |
|---|---|
| [dc34](./validacao/dc34_tres_dimensoes_concordam.mjs) | as três dimensões seguem fechando no mesmo `LUCRO LIQUIDO` |
| [dc35](./validacao/dc35_recalculo_reproduz_a_api.mjs) | o recálculo do front reproduz a API — 6.075 comparações nas três dimensões |
| [dc36](./validacao/dc36_encaixes_da_reordenacao.mjs) | 90 conferências da aritmética dos encaixes |
| [dc65](./validacao/dc65_familias_na_ordem.mjs) | as três famílias na ordem, em todo bloco — e a armadilha do `TRANSPORTES` |

A dc34 conferia a linha `TOTAL DAS DESPESAS` e passou a calcular `LUCRO LIQUIDO − LUCRO BRUTO`
no lugar dela: o conceito continua valendo, a linha é que não existe mais. A dc35 e a dc34
também passaram a aceitar a porta da API pelo ambiente, como a dc41 e a dc51 já faziam.

---

## 12. A linha é a **conta principal**, e não os dois primeiros dígitos — 22/09/2026

Pedido das reuniões, decidido com o Gabriel em 22/09/2026. **Nenhum valor muda** — o que muda
é em quantas linhas o mesmo dinheiro aparece.

| | |
|---|---|
| Antes | `SUBSTR(CodigoCentroCusto, 1, 2)` — `2801`, `2802` … `2831` viram **uma** linha, rotulada pelo `min()` do grupo |
| Agora | o prefixo antes do ponto; sem ponto, o próprio código |

```
2201.133 · 2201.106  →  2201   TRANSPORTES MATRIZ
2802                 →  2802   TRANSPORTE T CD UBERLANDIA   (linha nova)
9001                 →  9001   VERBAS MARGEM                (linha, como sempre)
```

As subcontas saem da grade e aparecem no **detalhamento**, ao clicar no valor. Na filial 7 em
agosto/2026 a grade passa de **34 para 60 linhas**, sobre 395 centros distintos.

### A regra é uma só, e cobre todo centro

A primeira leitura partia de `recebe_lancto = 'N'` como definição de conta principal, e
esbarrava numa pergunta sem resposta: um centro **lançável sem ponto**, como o `2802`, não
tem prefixo — a qual principal ele pertenceria? O Gabriel respondeu que é justamente isso que
as reuniões pedem: ele deve ter **linha própria**.

Com isso o `recebe_lancto` deixa de ser critério — ele descreve o cadastro, não o DRE — e
**não existe lançamento sem linha**, por construção.

Efeito colateral bem-vindo: o `9001` (`VERBAS MARGEM`) tem `recebe_lancto = 'S'` e cairia
fora pela regra antiga. Pela regra do prefixo ele é linha, como sempre foi, e **não precisa de
código especial nenhum**. Se um dia quiserem tirá-lo, o caminho é exclusão explícita por
código no montador — nunca mexer na regra de agrupamento, que derrubaria outras linhas junto.

### A expressão, em onze lugares

```sql
SUBSTR(x, 1, INSTR(x || '.', '.') - 1)
```

O `'.'` concatenado é o que a faz servir para os dois casos: com ponto devolve o prefixo, sem
ponto o `INSTR` acha o ponto recém-colado no fim e a expressão devolve o código inteiro. **Sem
ele**, um código sem ponto daria `INSTR = 0` e `SUBSTR(x,1,-1)` — string vazia, e a linha
sumiria do DRE em silêncio.

São dez ocorrências na apuração e uma no detalhamento. **Elas têm de andar juntas:** se as
duas pontas discordarem, o duplo clique recorta por uma chave diferente da que somou a linha e
o total deixa de fechar sem nada quebrar. A [dc61](./validacao/dc61_conta_principal_no_fonte.mjs)
confere lendo o fonte.

### Como foi conferido

| | |
|---|---|
| [dc61](./validacao/dc61_conta_principal_no_fonte.mjs) | a regra é única nos onze lugares — e o montador fala a mesma chave |
| [dc62](./validacao/dc62_subcontas_no_detalhamento.mjs) | a granularidade mudou e o duplo clique acompanhou |
| [dc64](./validacao/dc64_conta_principal_contra_a_9815.mjs) | **45/45 contra a 9815**, junho/2026, filial 7 |
| dc34 · dc35 | as três dimensões seguem no mesmo `LUCRO LIQUIDO`; o recálculo do front reproduz a API |

A dc64 é a que importa para o negócio: para cada linha da 9815, ela junta as nossas do mesmo
grupo de dois dígitos e compara a soma. Quatro linhas não batem direto, e as quatro fecham
**ao centavo** pelo desmembramento:

```
CONTABILIDADE - RAT    -71.519,31  =  -45.152,31 (1201) + -26.367,00 (1202)
TRANSPORTES MATRIZ  -3.448.746,10  =  soma de 8 linhas do grupo 22
VENDAS              -1.079.239,25  =  soma de 16 linhas do grupo 23
TRANSPORTE T - (28)   -661.935,77  =  soma de 6 linhas do grupo 28
```

As duas únicas diferenças de valor que sobram são as divergências **9** e **10**, já aprovadas:
o `RESULTADO OPERACIONAL` difere em 1.669.235,01, que é exatamente `VERBAS MARGEM` mais
`RATEIO DESP. CORPORATIVAS` — os créditos promovidos —, e o `LUCRO LIQUIDO` em −43.653,86,
que é a indenização.

**Conferido na tela** em 22/09: `TRANSPORTE T CD TRÊS CORAÇÕES` (centro `2803`), que antes
não existia como linha, abre com 25 lançamentos somando (28.378,93) — o mesmo valor que a
dc64 reconciliou.

### O defeito que a dc34 pegou, e por que ele quase passou

O montador identifica linhas especiais por `<chave>|<flags>`, e em C. Custo Principal a chave
é o centro de custo. A chave mudou nas onze consultas, e **três lugares ficaram para trás**:

```
97 → 9701   INDENIZACAO                 deixou de ser informativa e VOLTOU A SOMAR
96 → 9601   RATEIO DESP. CORPORATIVAS   os créditos parariam de subir
90 → 9001   VERBAS MARGEM               idem
```

**Não houve sintoma.** As identidades simplesmente deixaram de casar — sem erro, sem exceção.
O `LUCRO LIQUIDO` veio 177.168,06 a mais, um número perfeitamente plausível na tela. Quem
percebeu foi a dc34, comparando as três dimensões entre si.

A dc61 passou a ler o montador por causa disso: a primeira versão olhava só as consultas.

> **Havia mais um lugar, achado só em 30/12/2026:** a chave da venda de ativo, que vem escrita
> dentro do SQL — `'85'` na apuração e no duplo clique, no lugar de `'8501'`. A
> `RECEITA VENDA ATIVO` ficou zerada e fora do `LUCRO LIQUIDO` por três meses, e a dc34 não
> acusou porque o cenário dela não tem venda de ativo. Ver a
> [28](#28-despesas-financeiras-em-dobro-e-receita-venda-ativo-zerada--30122026).

### Duas coisas que o cadastro deixou estranhas

O centro `2801` se chama **`TRANSPORTE T - (28)`**. O sufixo fazia sentido quando ele rotulava
o grupo inteiro; agora ele é um dos seis, e o nome ficou enganoso. É cadastro do Winthor, não
nosso — renomear é decisão de quem o mantém.

O mesmo vale para o `1801` (`MOVIMENTAÇÃO E ARMAZENAGEM`) e outros que carregavam o nome do
grupo por serem o `min()` dele.

---

## 14. `Manutencao De Veiculos` e `PNEUS E CAMARAS` entram nos cálculos — 25/09/2026

**Pedido do Gabriel, direto na `main`.** As duas contas estavam no bloco informativo, depois
do `LUCRO LIQUIDO`, e passam para as **despesas operacionais**: somam no
`Sub-Total -> Despesas Operacionais` e, por ele, no `RESULTADO OPERACIONAL` e no
`LUCRO LIQUIDO`.

| | |
|---|---|
| `3000067` | Manutencao De Veiculos |
| `3000080` | PNEUS E CAMARAS |

### Medido em julho/2026, filial 7

| | antes | depois | delta |
|---|---|---|---|
| `Sub-Total` | −12.694.555,65 | −10.984.560,92 | **+1.709.994,73** |
| `RESULTADO OPERACIONAL` | −1.110.932,63 | 599.062,10 | **+1.709.994,73** |
| `LUCRO LIQUIDO` | 1.304.518,90 | 3.014.513,63 | **+1.709.994,73** |
| `LUCRO BRUTO` | 11.583.623,02 | 11.583.623,02 | — |

O delta é exatamente a soma das duas contas — 483.723,91 + 1.226.270,82 —, conferida direto no
`PCLANC` antes da mudança. As três dimensões mudam igual, e a dc34 continua passando.

> **O lucro SOBE, não desce.** As duas contas aparecem na tela com **sinal positivo**,
> enquanto as demais despesas operacionais aparecem negativas — é o que o `PCLANC` já
> guardava, e não foi esta mudança que inverteu nada. Mas a consequência é que subi-las
> **aumenta** o lucro em R$ 1,71 milhão, quando a intuição de "despesa que passa a somar"
> diria o contrário. Vale conferir com o financeiro se é esse o efeito esperado.

### Onde a mudança mora, e por que não no SQL

No `MontadorDre`, como elo do pipeline (`SubirParaOperacional`). Três razões:

1. a classificação nasce de `EPCPARDRE`, **tabela do Winthor compartilhada com a 9815** —
   mexer nela mudaria a rotina antiga junto;
2. abrir exceção no SQL custaria a mesma emenda em **32 pontos** — quatro dimensões × três
   flags, mais estrutura e detalhamento;
3. é o mesmo argumento que [PromoverCreditos](#9-o-resultado-operacional-sai-do-subtotal-positivo--14092026)
   já usa: *a ordem sai daqui, e não do cadastro*.

**A tupla de casamento é reescrita nos dois lados.** A estrutura e o índice das despesas são
ligados por `(chave, AntesRo, AntesLl, AntesLf)`; reescrever só um faria a busca procurar
`3000067|SSS` onde a despesa gravou `3000067|NNN`, e a linha apareceria **zerada** com a
tela inteira parecendo correta.

### A duplicata que a mudança teve de resolver antes

`PNEUS E CAMARAS` **aparecia duas vezes** na Conta Gerencial, com o mesmo valor. A
[dc71](./validacao/dc71_pneus_e_camaras_duplicada.sql) mostrou por quê: a conta entra pelos
**dois caminhos** da consulta de estrutura — pelo `EPCPARDRE`, onde ela é a única linha com
`ID` nulo de todo o cadastro, e também pelo `UNION ALL` das órfãs, porque o `NOT IN` que
deveria barrá-la compara a tupla *(conta, centro de custo)* e ela tem lançamentos em centros
que o `PCCONTACENTROCUSTO` não cadastra.

**Enquanto informativa isso era inofensivo** — duas linhas que somam zero vezes continuam
somando zero. Ao subir, as duas passariam a somar, e o Sub-Total receberia **R$ 2.452.541,64
no lugar de R$ 1.226.270,82**: o dobro, num número plausível o bastante para ninguém
estranhar. Por isso a subida deduplica por conta.

A `3000067` não está no `EPCPARDRE` de jeito nenhum — é órfã pura. E a dc71 achou de
passagem que a `3000161` é repetida **dentro** do cadastro (IDs 1271 e 1344); fica anotado,
não foi tocado.

> **Em 30/12/2026 a `3000067` já está no cadastro**, com o ID 456, acima do `RESULTADO
> OPERACIONAL`: a 9815 passou a somá-la nas despesas operacionais, e nesta conta as duas voltaram
> a concordar. A `3000080` não foi conferida.

### O detalhamento não muda, e a primeira versão errou nisso

O duplo clique continua abrindo os mesmos lançamentos, buscados **pela conta**, como sempre
foram. O que mudou é de que soma a linha participa, não de onde vem o valor dela — o mesmo
princípio que a divergência 10 já registrou.

> **A primeira versão violou isso.** Com o bloco virando `operacional`, o recorte passava a
> ser o **centro de custo** enquanto a chave da linha continuava sendo a **conta**: a tela
> abria vazia, e os lançamentos ainda vazavam para o detalhe das outras linhas operacionais.
> A dc62 acusou R$ 11.982,92 a mais em `TRANSPORTES MATRIZ`. A correção foi guardar o bloco
> que a linha tinha **antes** de subir, em vez de deduzi-lo das flags novas.

### 08/10/2026 — fora da Conta Gerencial, a conta se distribui pela análise

**Pedido do cliente.** A subida de 25/09 estava certa na Conta Gerencial e errada nas outras
três análises: a conta subia **inteira, como linha própria**. Abrindo `Manutencao De
Veiculos` em C. Custo Principal aparecia o centro `1001 - ADMINISTRATIVO`, que deveria estar
na linha `ADMINISTRATIVO`. O pedido: distribuir os lançamentos **como as demais contas
operacionais**, cada um na linha do seu centro principal (C. Custo Principal), do seu centro
(Centro de Custo) ou do seu grupo (Grupo de Contas, o `300`). **O Sub-Total não muda** — os
valores só trocam de linha dentro dele.

**Por que a §14 não fazia isso.** As duas contas não estão no `EPCPARDRE`, então a consulta
lhes dá `AntesLF = 'N'`, e o `decode(AntesLF, 'N', CODCONTA, codccprinc)` as agrupa pela
**conta**. A subida acontecia depois, no montador, sobre uma linha já agregada.

**O que mudou:**

- **A regra é da base.** A lista saiu do código e foi para `appsettings.json` →
  `Bases:*:Regras:ContasSubidasParaOperacional`: Época `[3000067, 3000080]`, Minas Rural `[]`
  — lá a regra nunca foi medida, e o mesmo código pode ser outra conta.
- **As três consultas de despesa** (Grupo de Contas, C. Custo Principal, Centro de Custo)
  dão às duas contas as flags `S/S/S` (`@@OU_CONTA_SUBIDA@@`) — com isso o `decode` já as
  agrupa pela chave da análise — e devolvem a conta numa coluna nova, `CONTASUBIDA`
  (`@@CONTA_SUBIDA@@`). A Conta Gerencial não muda: lá a chave já é a conta.
- **O montador** (`MontadorDre.Destino`) põe cada valor na linha operacional da chave. **O
  que não acha linha volta para a linha da conta** — decisão do Gabriel, para nada sumir do
  Sub-Total. Em julho/2026, filial 7, o candidato é o centro `99` (um lançamento de
  +6.476,66).
- **O detalhamento acompanha.** O bloco operacional passa a incluir as duas contas, e o
  duplo clique em `ADMINISTRATIVO` lista a manutenção do centro 1001. A linha da conta abre
  **só a sobra**: a apuração manda as chaves que sobraram (`DetalheDisponivelDto.Sobra`), o
  front as devolve, e a consulta recorta por elas. Sem sobra, a linha não abre nada.

**Onde o valor vai, julho/2026, filial 7** (medido no `PCLANC` em 08/10/2026):

| Centro principal | Manutencao De Veiculos | PNEUS E CAMARAS |
|---|---:|---:|
| `2900` | **+691.367,74** | **+1.250.507,22** |
| `2801` | −166.116,55 | −10.302,98 |
| `4101` | −23.428,26 | −5.345,35 |
| `2501` | −12.962,69 | −2.128,00 |
| `2201` | −6.576,61 | −5.421,07 |
| os demais (19 centros · 2 centros) | −14.403,34 | −1.039,00 |
| `99` (sem centro) | +6.476,66 | — |
| **total** | **474.356,95** | **1.226.270,82** |

> **O "lucro que sobe" da §14 está quase todo no centro `2900`**: são créditos, +1,94 milhão
> nas duas contas. Antes eles ficavam numa linha solta; agora aparecem na linha do 2900, e
> quem ler o DRE por centro vai ver ali um valor positivo grande. Vale a mesma ressalva de
> 25/09 — conferir com o financeiro se é o efeito esperado.

A Manutenção somou 474.356,95, contra 483.723,91 medidos em 25/09: é a base viva (lançamentos
retroativos de julho), não a regra. Pneus fechou ao centavo.

**Provas:** [dc91](./validacao/dc91_contas_subidas_se_distribuem.cs) (15 conferências, sem
banco) cobre o centro na sua linha, a sobra na da conta com o recorte do duplo clique, a linha
sem sobra que não abre, a Conta Gerencial intacta e o Minas Rural sem a regra. Com a API no
ar, **dc34** (o `LUCRO LIQUIDO` igual nas quatro análises) e **dc62** (cada detalhe fecha com a
sua linha) são as que provam que nada sumiu nem duplicou. O
[dc86](./validacao/dc86_sql_da_epoca_identico.mjs) passou a ter este commit como base.

### Como reverter

Esvaziar `Bases:Epoca:Regras:ContasSubidasParaOperacional` no `appsettings.json`. Tudo volta
ao estado de antes de 25/09, inclusive a duplicata de PNEUS — ela é do cadastro, não nossa.
Para voltar só ao 25/09 (a conta inteira na própria linha) não há chave: é reverter o commit
de 08/10.

### O que continua igual

dc34, dc62, dc65 e dc9 passam. dc11 (2 de 10) e dc23 (8 de 24) falham **exatamente como antes**
— mesmas linhas, mesmos valores, confirmado com `git stash`.

---

## 15. O detalhamento respeita o filtro por fornecedor — 02/10/2026

Com fornecedor selecionado, o duplo clique da 9815 abre **a filial inteira**. Não é
descuido de tela: é o que o fonte faz.

```pascal
// UBase.pas:24684 — o que a rotina passa para a tela de lançamentos
FLanc := TFLanc.Create(Self, DtIni, DtFim, sCodConta, ...,
                       sFiltroCC, Matricula, ReceitaLiq, val, iTipoAnalise, ...);
```

Não há parâmetro de fornecedor na lista. E `val` — o valor da célula, já rateado — chega ao
form, é guardado em `VlConta` (ULanc.pas:148) e **nunca mais é lido**. A tela antiga mostra
uma despesa que não é a da linha clicada, e não diz isso em lugar nenhum.

### O que a web faz

O Gabriel aprovou a divergência em 02/10/2026, com a mecânica dividida em duas:

**As telas que saem do PRODUTO filtram na consulta** — receita por cliente, devolução por
motivo e imposto por produto. O mesmo `pr.codfornec` da apuração, sobre a `PCPRODUT` que as
três já juntavam. Aqui não existe rateio nenhum pelo caminho, e o detalhe fecha com a célula
sem mais conversa.

**A tela de LANÇAMENTOS rateia**, porque a célula de despesa filtrada não é a soma de
lançamento nenhum:

```
célula = (total − exclusivo) × participação + exclusivo
```

Então a consulta devolve o lançamento **como ele é** — e com uma marca, `EXCLUSIVO`, montada
pelo mesmo fragmento de SQL que a apuração usa para somar `VPAGO_EXCLUSIVO_FORNEC`
(`DreGerencialRepository.EhExclusivo`). A tela ganha uma coluna, `No DRE`, ao lado do
`V. Pago`: o que o lançamento é, e o que ele vale dentro daquele DRE. O rodapé soma as duas,
e é a segunda que fecha com a célula.

O recorte também acompanha a apuração: os centros que pertencem a outro fornecedor saem do
detalhe pelo mesmo `CentrosDeOutroFornecedor` — a tela não pode listar despesa que a célula
não contou.

### Por que não ficamos fiéis

O detalhamento existe para responder *de onde veio este número*. Mostrar a despesa da filial
inteira debaixo de uma célula que vale 8% dela responde outra pergunta, e sem avisar qual.
A tela nova diz a participação com todas as letras e marca o que entrou inteiro.

### A prova

[dc78](./validacao/dc78_detalhe_fecha_com_a_celula_filtrada.mjs) apura com o fornecedor 29,
abre o detalhe de cada linha de despesa e cobra igualdade ao centavo. Em 02/10/2026,
EPC-MAT, agosto/2026, competência, C. Custo Principal:

```
participação no DRE: 8,2206%
  VERBAS MARGEM               célula    199.500,00 · detalhe    199.500,00 ·   1 lanç. (1 excl.)
  DIRETORIA                   célula    -18.761,16 · detalhe    -18.761,16 · 114 lanç. (0 excl.)
  MOVIMENTAÇÃO E ARMAZENAGEM  célula    -87.141,04 · detalhe    -87.141,04 · 463 lanç. (0 excl.)
  … 12 de 12 ao centavo
```

A `VERBAS MARGEM` é o caso que mostra a regra inteira: um lançamento só, do centro 90 com o
`CODFORNEC` 29, marcado exclusivo — e por isso entra **inteiro**, sem encolher para 8%.

O script também cobra o que não pode mudar: sem filtro, participação exatamente `1`, eco de
fornecedores vazio, nenhum lançamento marcado, e a soma crua fechando com a célula como
sempre fechou.

---

## 16. A coluna `AH %` no bloco de total — 06/10/2026

**Pedido do Gabriel, direto na `main`.** Quando o período tem mais de um mês — e portanto
existe `%AH` —, o bloco de total passa a fechar com uma coluna nova: a **soma aritmética** dos
`%AH` daquela linha. A 9815 não tem essa coluna; nenhum valor existente muda.

### A leitura é uma escolha, e ela tem consequência

A coluna responde **"quanto somam os percentuais que estão na tela"**, e não *"quanto a conta
variou no período"*. São perguntas diferentes, e a primeira foi a pedida.

Uma conta de 100 → 150 → 120, em três meses:

| | jan | fev | mar | coluna `AH %` |
|---|---|---|---|---|
| valor | 100,00 | 150,00 | 120,00 | — |
| `%AH` | 0,000 | +50,000 | −20,000 | **+30,000** |

A conta variou **+20%** no período (`120 ÷ 100 − 1`), que é o que o produto dos fatores daria.
A coluna mostra **+30%**, que é a soma do que está nas células. **Quem ler a coluna como
"quanto a conta cresceu" vai encontrar uma diferença que não é defeito — é a definição.**

A escolha foi informada, entre três leituras, e o critério foi este: o número é conferível de
olho, somando a linha. Quem precisa da variação do período tem a coluna `Δ %` dos modos de
comparação, que faz exatamente a outra conta.

### Nulo é ausência, não zero

O `%AH` vem nulo quando a coluna anterior é zero: ali não existe proporção que descreva a
mudança, e somar zero no lugar afirmaria uma estabilidade que ninguém mediu. Com todas as
colunas nulas, a célula fica vazia. A primeira coluna entra como `0`, que é o que a API já
manda — ela não tem anterior.

### Onde a soma é feita, e por que não na API

Em `client-new-kpi/lib/ahDoTotal.ts`, sobre os valores **que estão na tela**. Reordenar linhas
refaz os `%AH` (divergência 11), e a soma tem de acompanhar o que o olho vê. O Excel chama a
**mesma** função, e não uma soma escrita de novo: duas somas do mesmo número divergem no
primeiro dia em que alguém mudar o tratamento do nulo.

A coluna some junto quando o checkbox `AH %` é desmarcado, e não aparece com um mês só —
ela soma justamente o que está lá.

### Como reverter

Tirar a coluna de `TabelaDre.tsx` e de `exportarExcel.ts`, e voltar o `colunasDoFim` para
`2 + (mostrarAv ? 1 : 0)`. O `ahDoTotal.ts` fica órfão e pode sair junto. **Atenção ao
`colunasDoFim`**: se ele não voltar, a faixa colorida de cada mês passa a cobrir célula do mês
seguinte, e o cabeçalho mente sobre a que período pertence cada valor.

### Conferido

[dc13](./validacao/dc13_excel_da_apuracao.mjs) — **43/43**, de 39 que eram: contagem de colunas
com e sem cada checkbox, merges `[3, 3, 4]`, a posição (`AH %` última, `Média` penúltima), o
valor contra a soma recalculada, e a ausência da coluna com um mês só. Conferida na tela pelo
Gabriel em 06/10/2026.

## 17. Minas Rural: a seção sem custo é a `1401` — 07/10/2026

A primeira regra por base ligada (ver [BASE_MINAS_RURAL.md](./BASE_MINAS_RURAL.md) e
[BIFURCACAO_DE_BASES.md](../../plataforma/BIFURCACAO_DE_BASES.md)). **Não é a web divergindo da
9815 — é a web passando a fazer o que a 9815 do Minas Rural faz.** Está aqui porque o roteiro
manda registrar toda regra ligada, com a medida.

| | Época | Minas Rural |
|---|---|---|
| Antes | `nvl(PR.codsec,0) <> 1601` · `MV.CODSEC <> 1601` | o mesmo da Época |
| Agora | igual | `<> 1401` — `appsettings.json` → `Bases:MinasRural:Regras:SecaoSemCusto` |

O item da seção sai **inteiro** — venda, custo, devolução —, não só o custo.

### Por que foi ligada sem diferença numérica

**A prova é de texto, e é direta.** Os dois traces da 9815 do Minas Rural em
`referencia-oficial-miras-rural/` (filial 10 em setembro; filial 41 em julho) mostram a rotina
enviando `nvl(PR.codsec,0) <> 1401` na venda e `MV.CODSEC <> 1401` na devolução — o que o fonte
Delphi (`UBase.pas` `GetVlfat`) já dizia.

**A prova numérica não existe nos dados de hoje.** De julho a setembro/2026, em todas as filiais
do Minas Rural, a seção 1601 não vendeu nada e a 1401 vendeu **um item**, de R$ 666,16, na
filial 41 em julho — que não chegou a pesar: a apuração da filial 41 em julho bateu com a 9815
**com a regra desligada**, da RECEITA BRUTA ao LUCRO BRUTO. Esperar uma diferença medível
seria deixar a tela divergir em silêncio no primeiro mês em que a 1401 vender.

### Como foi conferido

| | |
|---|---|
| [dc86](./validacao/dc86_sql_da_epoca_identico.mjs) | a Época continua com `1601`, byte a byte; a expansão ligada não tem `:` nem `@@` |
| [dc89](./validacao/dc89_apuracao_contra_planilha_da_9815.mjs) | filial 10 em setembro (C. Custo Principal) e filial 41 em julho (Grupo de Contas, até o LUCRO BRUTO): batem — a regra não move valor nesses recortes |

**Quando houver movimento na 1401**, a medição a fazer é a do `dc89` num recorte com essa
seção: a diferença contra a regra antiga tem de ser exatamente a venda e o custo desses itens.

---

## 18. Minas Rural: as contas de ICMS viram a `3003007` — 07/10/2026

A segunda regra por base — esta, **medida**. Como a nº 17, não é a web divergindo da 9815: é a
web passando a fazer o que a 9815 do Minas Rural faz (`UBase.pas` `GetValorGrupo`, `ULanc.pas`;
e os traces em `referencia-oficial-miras-rural/`):

```sql
case when upper(conta) like '%ICMS%' and grupoconta = 303 then 3003007 else codconta end
```

aplicado ao `PCLANC` e ao `PCRATEIOCENTROCUSTO` nas consultas de **despesa** e no
**detalhamento** — e **não** nas de estrutura, como na 9815. Ligada em
`appsettings.json` → `Bases:MinasRural:Regras:AgrupaIcms`. A Época não tem a regra.

### O que move

Conta de ICMS **sem** linha no DRE (as `Icms Mrural F__`, uma por filial, e as `Icms
Diferencial De Aliquota F__` não parametrizadas) saía **avulsa**, no bloco que não soma em
totalizador nenhum. Remapeada para a `3003007` — que existe no Minas Rural, é do grupo 303 e tem
linha no DRE —, ela entra na despesa e move o lucro. Conta de ICMS **com** linha própria passa a
somar na da `3003007`.

### A medida

Filial 10, agosto/2026, competência, C. Custo Principal
(`Export_filial10_ago2026_competencia_ccusto.xlsx`), pelo
[dc89](./validacao/dc89_apuracao_contra_planilha_da_9815.mjs):

| | 9815 | web, regra desligada | diferença |
|---|---:|---:|---:|
| DESPESAS TRIBUTÁRIAS | (82.051,22) | (43.997,11) | 38.054,11 |
| LUCRO LIQUIDO | (312.572,51) | (274.518,40) | 38.054,11 |
| `ICMS MRURAL F10` (avulsa) | — | (37.704,69) | |
| `ICMS DIFERENCIAL DE ALIQUOTA F10` (avulsa) | — | (349,42) | |

**38.054,11 = 37.704,69 + 349,42, ao centavo** — exatamente as duas avulsas. Todas as outras
linhas batiam.

**Com a regra ligada, o mesmo cenário bate inteiro**: DESPESAS TRIBUTÁRIAS (82.051,22) e LUCRO
LIQUIDO (312.572,51) iguais aos da 9815, e nada avulso. Sobram só as diferenças de apresentação
já aprovadas (nº 9, 11 e 12).

**E o detalhamento fecha com a linha** (divergência 4): o duplo clique em DESPESAS TRIBUTÁRIAS
traz 32 lançamentos somando 82.051,22. A conta `Icms [3003007]` soma 69.841,06 = 37.704,69
(`Icms Mrural F10`) + 31.786,95 (`Icms Parcel`, 3 parcelas) + 349,42 (`Icms Diferencial De
Aliquota F10`, 3 notas). No detalhe os lançamentos aparecem com a conta **remapeada** — o nome
original se perde, como no `ULanc.pas`.

---

## 19. As colunas PROVISIONADO e TOTAL, no regime competência — 14/10/2026

**Pedido do Gabriel.** Em competência, o DRE de um mês recente só mostra o que já foi
**pago**: uma despesa lançada e ainda em aberto não aparece em lugar nenhum, e o mês parece
mais barato do que é. Cada mês que tem título em aberto ganha duas colunas **logo depois do Valor** — a ordem é
Valor / Provisionado / Total / `%AV` / `%AH`, e no bloco do período Valor / Provisionado /
Total / `%AV` / Média / `%AH` (ordem pedida em 14/10/2026, para o dinheiro ficar junto):

- **Provisionado** — o que está em aberto naquela linha e mês;
- **Total** — Valor + Provisionado.

**Os nomes, em competência** (pedido de 14/10/2026): **Vl. Realizado** (o Valor de sempre,
o pago), **Provisionado** e **Total (R + P)** — em todos os meses e no bloco do período,
na tela e no Excel (`lib/rotulosDoDinheiro.ts`). Em caixa a coluna continua "Valor".

**O Valor e todos os totalizadores continuam os da 9815, ao centavo.** A 9815 não tem nada
disso. **Revisto em 22/10/2026 — ver §20:** em competência, título não pago com
`TIPOLANC = 'C'` passou a contar no Valor, e aí o Valor deixa de ser o da 9815.

**Os percentuais das contas mudam com o Provisionado ligado** (pedido de 14/10/2026, opção 1):
o `%AV` passa a ser (R + P) ÷ base — a mesma base, porque receita não tem provisionado — e o
`%AH` compara o R + P do mês com o R + P do anterior (P = 0 onde não há aberto). No bloco do
período, o `%AV` é o do Total (R + P), e a soma dos `%AH` acompanha. A cor do `%AH` julga
pelo Total (R + P). **Com o Provisionado desligado**, os percentuais voltam a ser os de sempre,
sobre o Realizado, e a tela é a da 9815. Quem calcula é o servidor
(`PercentualAvComProvisionado`/`PercentualAhComProvisionado`); a tela e o Excel só escolhem
(`lib/percentuaisComProvisionado.ts`).

### Os totalizadores também têm Provisionado (14/10/2026, mesmo dia)

Com só as contas sobre R + P, a soma dos `%AV` delas deixava de bater com o do Sub-Total, que
somava só o realizado. **Pedido do Gabriel: que batam** — escolhida a forma completa (opção 1),
a evolução que a §8 da spec já descrevia. Os totalizadores que somam despesa ganham
Provisionado e Total (R + P) pelas **mesmas somas do Valor**
(`MontadorDre.MontarMesProvisionado`):

| Totalizador | Provisionado |
|---|---|
| `SUBTOTAL POSITIVO` | P dos créditos promovidos (o LUCRO BRUTO não tem) |
| `Sub-Total` | P das contas operacionais |
| `RESULTADO OPERACIONAL` | SUBTOTAL POSITIVO + Sub-Total |
| `LUCRO LIQUIDO` | P das operacionais e das pós-operacionais |

E os `%AV`/`%AH` deles, com o Provisionado ligado, são sobre R + P como os das contas — com
isso o `%AV` do Sub-Total bate com a soma dos das contas operacionais. O TOTAL (R + P) do
LUCRO LIQUIDO é o lucro do período **se tudo em aberto for pago**.

Receita, deduções, CMV e LUCRO BRUTO seguem sem Provisionado — não vêm do contas a pagar.
Informativas não somam, como no Valor. O **Valor** dos totalizadores continua o da 9815; muda
só o que aparece nas colunas novas e, com o Provisionado ligado, os percentuais.

**A reordenação acompanha**: arrastar uma conta move o P dela entre os totalizadores pelos
mesmos encaixes do Valor (`recalculoDoDre`, um cálculo de deltas só para os dois), e os
percentuais R + P se refazem com os números novos. A dc36 cobre o arraste de uma despesa com
aberto para o bloco pós-operacional.

### A regra

**A mesma consulta de despesas, trocando só `DTPAGTO IS NOT NULL` por `DTPAGTO IS NULL`**
(`ConsultasEmAberto`). Mesmos filtros, mesmo rateio, mesmos marcadores da base, a mesma
distribuição das contas subidas (§14) e o mesmo rateio por fornecedor (§15). Um título que é
pago sai do Provisionado e entra no Valor da mesma linha. O ramo de `RECEITA VENDA ATIVO`
fica vazio (`AND 1 = 0`): é receita já recebida.

**Sem filtro de "lixo", de propósito.** Título esquecido, duplicado ou que nunca vai ser pago
aparece — é para quem o cadastrou ser cobrado. Por isso o duplo clique no Provisionado abre
os títulos em aberto com **Vencimento** e **Dias em atraso**, ao lado do **Func.Lanc** (quem
lançou).

### Duas regras que a revisão da branch acertou

- **Visibilidade.** Uma linha que só tem título em aberto continua "sem movimento" pelo
  critério da 9815 (só o pago). Ela aparece **só com o Provisionado ligado** (`ComAberto`);
  desligado, a tela e o Excel têm exatamente as linhas de antes.
- **Baixa estornada na lista em aberto.** O checkbox "Ocultar baixas estornadas e da rotina
  737" não vale na lista dos títulos em aberto e nem aparece nela: título com baixa estornada
  está em aberto de novo, e é justamente quem se cobra.

### O que fica de fora nesta versão

- **Caixa**: não existe — o mês é o do pagamento.
- **`%AV`/`%AH` da coluna Provisionado sozinha**: não existem.
- **Duplo clique no Provisionado de um totalizador**: não abre nada — a composição dele são
  os provisionados das contas, que já estão na tela.
- **Modo de variação (anos)**: o bloco final é Δ, e não ganha as duas colunas.

### Provas

dc92 (24, a troca do SQL e os binds idênticos), dc93 (17, o montador), dc94 (11, Excel e
reordenação), dc14 (36, Excel do detalhe). O SQL das constantes não mudou — dc86 60/60.
**Com a API, pendentes:** dc34 (o `LUCRO LIQUIDO` não muda), dc6 `--provisionado` (cada
célula fecha com o detalhe dos títulos em aberto), dc78 (com fornecedor) e a medição de tempo
de um e de três meses.

---

## 20. Título confirmado (`TIPOLANC = 'C'`) conta como realizado, em competência — 22/10/2026

**Pedido do Gabriel.** A divisão entre Vl. Realizado e Provisionado olhava só o pagamento. Há
títulos ainda **não pagos** mas já **confirmados** (`PCLANC.TIPOLANC = 'C'`), e eles iam
para o Provisionado. A regra passa a ser:

| Título | Vai para |
|---|---|
| Pago (`DTPAGTO` preenchido), qualquer `TIPOLANC` | **Vl. Realizado** |
| Não pago, `TIPOLANC = 'C'` | **Vl. Realizado** |
| Não pago, `TIPOLANC` diferente de `C` ou nulo | **Provisionado** |

A validação principal continua sendo o pagamento; o `TIPOLANC` só decide entre os não pagos.
As duas versões se complementam — todo título cai em exatamente uma —, e o Total (R + P) não
muda: o título só troca de coluna.

### O que diverge da 9815

**O Vl. Realizado, em competência**, nas linhas que têm título não pago com `TIPOLANC = 'C'`
no mês — e, por consequência, os totalizadores e o `LUCRO LIQUIDO` desse Valor. A 9815 soma
só o pago (`DTPAGTO IS NOT NULL`, o `GetValorGrupo`). O valor de um título não pago é o
`VALOR` (a consulta já usa `nvl(VPAGO, VALOR)`), no mês da competência (`nvl(DTCOMPETENCIA,
DTVENC)`), como qualquer outro.

**Em caixa nada muda:** o realizado continua sendo só o pago, igual à 9815 — caixa é dinheiro
que saiu, e o Provisionado nem existe nesse regime.

### Como

`ConsultasEmAberto` troca o mesmo trecho de antes, exatamente uma vez em cada consulta:

- realizado em competência: `WHERE (DTPAGTO IS NOT NULL OR TIPOLANC = 'C')`;
- provisionado: `WHERE DTPAGTO IS NULL AND NVL(TIPOLANC, 'X') <> 'C'` — o `NVL` porque
  `TIPOLANC` nulo não é `C`, e sem ele o título sumiria das duas colunas.

As constantes de SQL não mudaram (dc86 60/60); a troca é feita pelo repositório conforme o
regime, nas quatro consultas de despesa e no detalhamento de lançamentos — o duplo clique no
Valor lista o confirmado não pago junto dos pagos, com a Dt. Pagto. vazia.

### Provas

dc92 (38, as três versões do SQL e os binds idênticos). **Com a API, pendentes:** medir, num
mês recente, quanto do Provisionado migra para o Valor (consulta abaixo), e o dc6
`--provisionado` (cada célula fecha com o detalhe).

```sql
SELECT TIPOLANC, COUNT(*) AS titulos, SUM(NVL(VPAGO, VALOR)) AS valor
  FROM PCLANC
 WHERE DTPAGTO IS NULL
   AND NVL(DTCOMPETENCIA, DTVENC) BETWEEN DATE '2026-09-01' AND DATE '2026-09-30'
 GROUP BY TIPOLANC
 ORDER BY TIPOLANC;
```

### Medido — 24/11/2026

Filial 7, 01 a 23/11/2026, competência, C. Custo Principal, comparando a 9815 e a web lado a
lado. A diferença das três linhas da família `- RAT` é exatamente a soma dos confirmados não
pagos do bloco operacional — conferida pela consulta lançamento a lançamento:

| Linha | 9815 (só pago) | Confirmado não pago | Web (pago + confirmado) |
|---|---:|---:|---:|
| `COMPRAS - RAT` | 20.607,18 | 14.600,15 (15 títulos) | 35.207,33 |
| `FINANCEIRO - RAT` | 58.519,76 | 14.786,52 (21) + 35,00 de conta subida, a divergência 14 | 73.341,28 |
| `CONTABILIDADE - RAT` | 43.343,75 | 10.928,01 (18) | 27.848,76 |

Na `CONTABILIDADE - RAT` a web bate com a base; a 9815 do print tem **26.423,00** a mais do que
os 16.920,75 pagos do centro `1201`. A explicação provável é a divergência 12 — a 9815 agrupa
todo centro `12xx` numa linha só —, ainda **não confirmada**: falta a consulta por centro
principal do grupo `12`.

O pedido que veio desta medição é a divergência 23: separar as duas partes na tela.

---

## 21. A apuração sem as baixas estornadas e as da rotina 737, por padrão — 30/10/2026

**Pedido do Gabriel.** O detalhamento tinha, desde 08/10/2026, o checkbox "Ocultar baixas
estornadas e da rotina 737", marcado por padrão — mas ele só escondia lançamentos da LISTA.
A célula do DRE continuava somando tudo, e a lista aberta a partir dela não fechava com ela.
O exemplo dele: `FINANCEIRO`, setembro/2026, duas baixas de 32.420,00, uma delas estornada e
da 737 — a tabela mostrava **64.840,00**, o detalhamento filtrado, 32.420,00.

Agora o mesmo checkbox está também no menu **Exibição** da tela principal, **marcado por
padrão**, e é UM estado só na página: marcar ou desmarcar lá ou no detalhamento muda os dois.
Marcado, a conta soma **32.420,00**, e tudo de que ela participa acompanha — totalizadores,
`%AV`, `%AH`, Total do período, Média, Excel e impressão. Desmarcado, volta a ser o número da
9815.

### O que diverge da 9815

**Com o checkbox marcado — o padrão —, todas as linhas de despesa que têm lançamento pago com
baixa estornada (`DTESTORNOBAIXA` preenchida) ou baixado pela rotina 737
(`CODROTINABAIXA LIKE '%737%'`)**, e os totalizadores acima delas. A 9815 soma esses
lançamentos. Desmarcado, nada diverge.

A regra é **a mesma do detalhamento** (`ocultavel` em `lib/baixasEstornadas.ts`):

- rotina de baixa vazia **fica** — no Oracle `NULL LIKE '%737%'` não é verdadeiro;
- título **em aberto** nunca sai: com baixa estornada, ele é título reaberto, que é o que o
  Provisionado existe para cobrar. A coluna Provisionado não muda;
- receita, deduções e CMV não mudam: não vêm do `PCLANC`.

### Como

A API monta **dois DREs da mesma consulta** e manda os dois; o checkbox só escolhe qual vai à
tela, sem nova apuração (`linhasDaApuracao`).

1. As quatro consultas de despesa marcam cada lançamento com o sinal `OCULTAVEL` (`{6}`,
   escrito por `DreGerencialRepository.SinalDeOcultavel`; 0 no provisionado) e somam, ao lado
   do valor, `VPAGO*OCULTAVEL` e `VPAGO_EXCLUSIVO_FORNEC*OCULTAVEL`. O `VLREALIZADO` não muda —
   as colunas novas só se somam a ele. Sem bind novo: a ordem posicional não muda.
2. `DespesaDre.SemBaixasOcultaveis` tira a parte oculta do valor e do exclusivo do fornecedor;
   o serviço chama o `MontadorDre` uma segunda vez com as colunas sem ela e devolve
   `LinhasSemEstornos` ao lado de `Linhas`. Totalizadores, `%AV`, `%AH` e Média saem do
   servidor, como sempre.
3. A tela usa o `useOcultarBaixas` que o detalhamento já tinha. O detalhamento em aba própria
   recebe o estado da aba de origem (`DetalheAberto.ocultarBaixas`).

**O texto das quatro consultas mudou de propósito.** A dc86 compara com o `COMMIT_BASE`, e o
procedimento dela vale aqui: no commit seguinte ao desta mudança, `COMMIT_BASE` aponta para
ele.

### Provas

dc101 (24: a despesa, a coluna, o DRE inteiro e o texto das quatro consultas), dc102 (4: a
tela escolhe a lista), dc92 (38) e dc93 (33) continuam passando.

**Conferido com o banco em 30/10/2026**, pela tela, filial 25, setembro/2026, competência, C.
Custo Principal — o caso do pedido. Só quatro linhas mudam, e todas exatamente 32.420,00:

| Linha | De sempre (9815) | Sem estornos |
|---|---|---|
| `FINANCEIRO` | −64.840,00 | **−32.420,00** |
| `Sub-Total -> Despesas Operacionais` | −2.277.233,48 | −2.244.813,48 |
| `RESULTADO OPERACIONAL` | −544.355,52 | −511.935,52 |
| `LUCRO LIQUIDO` | −421.927,29 | −389.507,29 |

O checkbox troca as duas versões na hora, e o detalhamento do `FINANCEIRO` abre marcado com
um lançamento (RECNUM 20765384) somando **32.420,00 — o mesmo da célula**.

**Na filial 7, no mesmo mês, quase nada muda** (consulta abaixo, rodada pelo Gabriel): das 18
contas com baixa estornada ou da 737, **17 somam 0,00** — a baixa e o estorno dela vêm em
par, com sinais opostos, e esconder o par não mexe na soma. Só `Verbas Recebidas Via Deposito
Bancario` deixa 704,14. O efeito aparece onde a baixa estornada não tem o par no mesmo
recorte, como na filial 25.

A consulta é a lista de lançamentos, sem o rateio por centro de custo: serve para o tamanho,
não para casar centavo a centavo com uma linha do C. Custo Principal.

```sql
SELECT FIN.CODCONTA, CT.CONTA, COUNT(*) AS LANCAMENTOS,
       SUM(NVL(FIN.VPAGO, FIN.VALOR)) AS VALOR_OCULTO
  FROM PCLANC FIN, PCCONTA CT
 WHERE FIN.CODCONTA = CT.CODCONTA
   AND CT.GRUPOCONTA >= 200
   AND FIN.CODFILIAL = '7'
   AND FIN.DTPAGTO IS NOT NULL
   AND (FIN.DTESTORNOBAIXA IS NOT NULL OR FIN.CODROTINABAIXA LIKE '%737%')
   AND NVL(FIN.DTCOMPETENCIA, FIN.DTVENC) BETWEEN DATE '2026-09-01' AND DATE '2026-09-30'
 GROUP BY FIN.CODCONTA, CT.CONTA
 ORDER BY ABS(SUM(NVL(FIN.VPAGO, FIN.VALOR))) DESC;
```

### Como reverter

Desligar sem mexer no SQL: em `app/dre-gerencial/page.tsx`, passar `false` a
`linhasDaApuracao` — a tela volta ao DRE de sempre, e o checkbox do detalhamento continua
existindo como antes de 30/10/2026. Para tirar de vez: remover o `{6}` e as colunas
`VPAGO_OCULTAVEL`/`VPAGO_EXCLUSIVO_OCULTAVEL` das quatro consultas, a segunda chamada ao
`MontadorDre` no serviço e `LinhasSemEstornos` da resposta.

---

## 22. Toda linha zerada some com "Mostrar zeradas" desmarcado — 11/11/2026

**Pedido do Gabriel:** "suma todos os zerados mesmo", tenha a conta lançamentos ou não.

### O que diverge da 9815

A 9815 esconde, sem *Mostrar Contas Zeradas*, só a conta **sem lançamento** no período
(`where VPAGO <> 0 or qdereg <> 0`). Uma conta com lançamentos que fecha em 0,00 aparece.
Na web, desde esta data, **toda linha não calculada que fecha em zero em todas as colunas
some** — o critério passou da contagem para o valor.

Os casos que mudam de lado:

| Linha | Por que fechava em zero | 9815 | Web |
|---|---|---|---|
| `DESCONTO FUNCIONÁRIOS` | 16 lançamentos que se anulam (agosto/2026) | aparece | **some** |
| `CONTRATO DE MUTUO` | 18 lançamentos, bloco informativo | aparece | **some** |
| `NÃO USA/NÃO INFORMADO` — filial 7, out/2026, C. Custo Principal | um título só, RECNUM 20887274, −250,00 com desconto de 100% e a baixa estornada em 09/10/2026; com o checkbox da divergência 21 marcado, o valor sai e a linha ficava com 0,00 | aparece | **some** |

**Nenhum número muda.** Uma linha zerada não pesa em total nenhum, então esconder não deixa
total que discorde das linhas visíveis — o defeito da divergência 6 era o oposto, uma linha
**com** valor escondida, e ele continua impossível: a contagem de lançamentos não entra mais
no critério, nem para esconder, nem para mostrar.

Continuam valendo:

- **por coluna**, não pela soma do período: `+100` num mês e `(100)` no outro mantêm a
  linha;
- a linha só com título **em aberto** aparece quando o Provisionado está ligado (divergência
  19);
- linha calculada — cabeçalho e totalizadores — aparece sempre;
- com *Mostrar zeradas* marcado, tudo aparece, como na 9815.

**Para conferir contra a 9815**, exporte a referência **com** contas zeradas: sem elas, a 9815
tem linhas a mais que a web, e a diferença é esta divergência, não um defeito.

Prova: dc109 (o montador, com as três formas de zero e a linha com valor sem lançamento).

### Como reverter

Em `MontadorDre.Montar`, devolver a condição `qdeLancamentos == 0` ao `SemMovimento` —
a contagem por linha está no histórico do git, no commit anterior a este.

---

## 23. O checkbox "Confirmados" separa o confirmado do realizado — 24/11/2026

**Pedido do Gabriel**, depois da medição da divergência 20: o DRE novo mostrava mais despesa
que a 9815 em `COMPRAS - RAT` e `FINANCEIRO - RAT`, e a diferença era o título confirmado ainda
não pago, que desde 22/10 conta como realizado em competência.

### O que a tela faz

Um checkbox **"Confirmados"** no menu Exibição, **desmarcado por padrão**, que só aparece em
competência e com algum confirmado não pago no período.

- **Desmarcado:** nada muda. O Vl. Realizado continua sendo pago + confirmado (divergência 20).
- **Marcado:** o Vl. Realizado passa a ser **só o pago — o número da 9815** — e o **Vl.
  Confirmado** ganha coluna própria, só nos meses que têm algum. O Total soma o que está na
  tela, e o nome diz o quê:

| Checkboxes | Colunas de dinheiro de um mês |
|---|---|
| nenhum | Vl. Realizado |
| só Provisionado | Vl. Realizado · Provisionado · Total (R + P) |
| só Confirmados | Vl. Realizado · Vl. Confirmado · Total (R + C) |
| os dois | Vl. Realizado · Vl. Confirmado · Provisionado · Total (R + C + P) |

**Cada coluna fecha sozinha:** os totalizadores que somam despesa (`Sub-Total`, `RESULTADO
OPERACIONAL`, `LUCRO LIQUIDO`…) têm o próprio confirmado, pelas mesmas somas do Provisionado, e
o `LUCRO LIQUIDO` da coluna Vl. Realizado é o lucro só do pago. **%AV e %AH não mudam** com o
checkbox — decisão do Gabriel.

O **Total (R + C)** é sempre o Vl. Realizado de antes de marcar, e o **Total (R + C + P)**, o
Total (R + P) de antes: o checkbox separa, não soma nada.

### O que diverge da 9815

Com o checkbox marcado, **o Vl. Realizado volta a ser o da 9815**; o que sobra em relação a ela
são as outras regras desta página. Desmarcado, vale a divergência 20.

### Como

- **API:** em competência, a apuração faz uma **terceira consulta em paralelo**, a dos
  confirmados não pagos — a mesma constante de despesas, trocando só o filtro para
  `WHERE DTPAGTO IS NULL AND TIPOLANC = 'C'` (`ConsultasEmAberto.ConfirmadosNaoPagos`), com o
  ramo de venda de ativo vazio. A consulta do Valor **não mudou um caractere** (dc86 60/60). O
  montador devolve `Confirmado` em cada célula e no total — uma PARTE do Valor, não um valor a
  mais —, e `TemConfirmado` em cada período. O checkbox de estornos tira o confirmado oculto
  dos dois lados, para o Valor − Confirmado não errar.
- **Conexões:** a apuração em competência passa de 3 para 4 consultas por recorte. No teto de
  cinco anos são 21 conexões ao mesmo tempo contra um pool de 20 — a última espera a primeira
  terminar. Mensal: 5.
- **Detalhamento:** o duplo clique no Vl. Realizado dividido lista só os pagos (a consulta
  original de lançamentos); no Vl. Confirmado, só os confirmados não pagos
  (`ConsultasEmAberto.LancamentosConfirmados`); o parâmetro é `parte` no
  `/api/dre-gerencial/detalhe`. Cada lista fecha com a própria célula. O totalizador, com o
  Vl. Realizado dividido, abre a composição pelo Total (R + C), que é o número que ela soma.
- **Tela, Excel e impressão:** a mesma regra, em `lib/confirmados.ts`.

### Provas

| | |
|---|---|
| dc110 36/36 | as quatro consultas e a de lançamentos trocam só o filtro, com os mesmos binds; o montador com a COMPRAS - RAT de novembro (−35.207,33 − −14.600,15 = −20.607,18), os totalizadores, o rateio por fornecedor, caixa e o checkbox de estornos |
| dc111 19/19 | as colunas e os valores de cada célula nas quatro combinações de checkbox |
| dc112 13/13 | o Excel igual à tela, e a reordenação de linhas preservando o confirmado |

**Pendente, com a API e o banco:** apurar novembro/2026 na filial 7 e conferir a `COMPRAS - RAT`
com o checkbox marcado — Vl. Realizado 20.607,18, Vl. Confirmado 14.600,15 —, e medir o tempo da
apuração antes e depois da consulta nova.

### Como reverter

Tirar o `confirmadosTask` de `DreGerencialService.ApurarAsync` — sem a lista, o montador devolve
`Confirmado` nulo, nenhum período tem `TemConfirmado` e o checkbox some sozinho da tela.

## 24. DESPESAS FINANCEIRAS (8101) depois do RESULTADO OPERACIONAL — 03/12/2026

**Pedido do Gabriel.** Em C. Custo Principal, a linha `8101 DESPESAS FINANCEIRAS` estava entre
as despesas operacionais, acima do `Sub-Total -> Despesas Operacionais`. Passa para o bloco
entre `RESULTADO OPERACIONAL` e `LUCRO LIQUIDO`, junto da `8001 RECEITAS FINANCEIRAS`.

### O que muda

| Linha | Antes | Depois |
|---|---|---|
| `Sub-Total -> Despesas Operacionais` | soma a 8101 | **não soma** (sobe o resultado) |
| `RESULTADO OPERACIONAL` | LUCRO BRUTO + Sub-Total com a 8101 | **sobe o valor da 8101** |
| `8101 DESPESAS FINANCEIRAS` | antes do Sub-Total | depois do RESULTADO OPERACIONAL, colada na RECEITAS FINANCEIRAS |
| `LUCRO LIQUIDO` | — | **igual** (soma os dois blocos) |

Não é só reordenar: a linha troca de bloco (`SSS` → `NSS`). É o que a 9815 não faz, e por isso é
divergência. O valor da 8101 em si não muda.

### Como

- **Regra da base:** `Bases:<Id>:Regras:CentrosDepoisDoOperacional`. Época: `["8101"]`. Minas
  Rural: `[]` — só se liga depois de medida contra a 9815 de lá.
- **Só em C. Custo Principal**, onde a chave da linha é o centro de custo principal. Em Conta
  Gerencial, Grupo de Contas e Centro de Custo nada muda.
- **`MontadorDre.DescerParaPosOperacional`** reescreve as flags da estrutura e **`DepoisDaDescida`**
  as das despesas, no mesmo `Destino` — um lado sozinho deixaria a linha zerada. O detalhamento
  guarda o bloco de antes: os lançamentos não mudaram de lugar, só a soma de que participam.
- A linha entra **logo antes do `LUCRO LIQUIDO`**, depois das demais pós-operacionais.
- **Uma linha por centro, desde 30/12/2026.** Se o 8101 tiver lançamento também em conta que já
  fica depois do `RESULTADO OPERACIONAL`, os dois lugares somam na mesma linha. Até ali ela saía
  duas vezes e o `LUCRO LIQUIDO` descontava o valor em dobro — ver a
  [28](#28-despesas-financeiras-em-dobro-e-receita-venda-ativo-zerada--30122026).

### Provas

| | |
|---|---|
| dc113 12/12 | Sub-Total e RESULTADO OPERACIONAL mudam, LUCRO LIQUIDO igual, posição, detalhe e Conta Gerencial intacta |
| dc91 15/15, dc93 33/33, dc109 9/9, dc110 36/36, dc86 60/60, bf1 14/14 | sem regressão |

**Pendente, com a API e o banco:** apurar C. Custo Principal e conferir que `Sub-Total` cai
exatamente o valor da 8101, e que dc34, dc35, dc36 e dc65 (que precisam da API no ar) seguem
verdes.

### Como reverter

Esvaziar `CentrosDepoisDoOperacional` da base no `appsettings.json`.

## 25. INDENIZACAO DE MERC. VENC. E AVARIA nas despesas operacionais — 21/12/2026

**Pedido do Gabriel.** A conta aparecia em dois lugares em C. Custo Principal: uma `9701`
**zerada** antes do `Sub-Total -> Despesas Operacionais` e outra **com os lançamentos**, marcada
como `INFO`, depois do `LUCRO LIQUIDO` (divergência 10). O valor passa a ficar só na de cima e a
**somar**: deixa de ser informativa.

### Por que eram duas

O `EPCPARDRE` tem a chave `9701` nos dois blocos em C. Custo Principal: `9701|SSS`
(operacional, sem lançamento) e `9701|NSS` (pós-operacional, onde a conta `3000165` cai). Em
Conta Gerencial e Grupo de Contas só existe a `3000165|NSS`.

### O que muda

| Linha | Antes (desde 14/09) | Depois |
|---|---|---|
| `INDENIZACAO ...` | duas em C. Custo Principal; a de baixo `INFO`, sem somar | **uma**, antes do Sub-Total, somando |
| `Sub-Total -> Despesas Operacionais` | sem a indenização | **com** a indenização |
| `RESULTADO OPERACIONAL` | — | **cai o valor da indenização** |
| `LUCRO LIQUIDO` | — | **cai o valor da indenização** |

Contra a **9815**: lá a conta soma no bloco pós-operacional. O `LUCRO LIQUIDO` **volta a bater**
com ela; o `Sub-Total` e o `RESULTADO OPERACIONAL` passam a divergir pelo valor da conta. No
print de 21/12/2026 (filial 7, competência, junho/2026), com R$ 43.653,86 de indenização, o
RESULTADO OPERACIONAL vai de 969.871,44 para 926.217,58 — conta esperada, **ainda não apurada**.

### Como

- **Regra da base:** `Bases:<Id>:Regras:PosOperacionaisAntesDoSubTotal`, por dimensão. Época:
  `ccusto-principal: ["9701"]`, `conta-gerencial` e `grupo-contas: ["3000165"]`. Minas Rural: `{}`.
  `RegrasDaBase.Validar` recusa dimensão desconhecida e chave que não é só dígito.
- **`MontadorDre.SubirDoPosOperacional`** reescreve a estrutura e **`DepoisDaSubidaDoPos`** as
  despesas, no mesmo `Destino` — um lado sozinho deixaria a linha zerada:
  - com linha operacional da mesma chave (C. Custo Principal), a pós-operacional some e a
    operacional recebe o valor;
  - sem ela (Conta Gerencial, Grupo de Contas), a linha sobe para logo antes do Sub-Total.
- **A marca de informativa sai sozinha:** `InformativasPorPedido` casa `9701|NSS` e `3000165|NSS`,
  que depois da subida não existem mais. Ficou no código porque ainda vale onde a regra da base
  está vazia (Minas Rural).
- **O duplo clique continua no bloco pós-operacional**, onde os lançamentos estão. Na 9701
  fundida, se um dia ela tiver lançamento operacional, o valor soma os dois blocos e o
  detalhamento lista só o pós-operacional — hoje ela não tem nenhum.

### Provas

| | |
|---|---|
| dc114 30/30 | uma linha, antes do Sub-Total, sem marca, somando no Sub-Total, RESULTADO e LUCRO; mesmo LUCRO nas três dimensões; duplo clique; validação da configuração |
| dc91 15/15, dc93 33/33, dc101 24/24, dc109 9/9, dc110 36/36, dc113 12/12 | sem regressão |
| dc32 ✓, dc34 ✓ | **contra a API e o banco**, 21/12/2026 — filiais 7/12/25, 01/06 a 31/07/2026, competência: nas três dimensões a indenização aparece uma vez, sem marca, antes do Sub-Total e entre as parcelas dele, com **177.168,06**; as três fecham no mesmo LUCRO BRUTO (28.252.667,51) e no mesmo LUCRO LIQUIDO (**2.351.483,94**); LUCRO LIQUIDO = RESULTADO OPERACIONAL + pós-operacional restante, sem contagem dupla |

A dc32 ainda procurava a linha `Total das Despesas`, que saiu da tela em 21/09/2026; foi
corrigida junto e agora confere que ela continua fora.

### Como reverter

Esvaziar `PosOperacionaisAntesDoSubTotal` da base no `appsettings.json`. A divergência 10 volta
sozinha: a linha `NSS` reaparece e `InformativasPorPedido` volta a marcá-la.

## 26. INDENIZACAO DE MERC. VENC. E AVARIA logo abaixo da COMPRAS - RAT — 22/12/2026

**Pedido do Gabriel.** Desde a divergência 25 a linha somava nas despesas operacionais, no fim do
bloco. Agora ela fica **sempre logo abaixo da `COMPRAS - RAT`**. Se a `COMPRAS - RAT` não existir,
fica na posição de antes. **Nenhum valor muda**: a linha não sai do bloco.

| Análise | Onde fica |
|---|---|
| C. Custo Principal | logo abaixo da `COMPRAS - RAT` (`1101`) |
| Conta Gerencial, Grupo de Contas | como antes, logo acima do `Sub-Total` — elas não têm a `COMPRAS - RAT` |

### Como

- **Regra da base:** `Bases:<Id>:Regras:LinhasLogoAbaixoDe`, por dimensão. Época:
  `ccusto-principal: { "9701": "1101" }`. Minas Rural: `{}`. `RegrasDaBase.Validar` recusa
  dimensão desconhecida, chave que não é só dígito e linha presa a ela mesma.
- **`MontadorDre.PorLogoAbaixo`** roda depois de `AgruparFamilias` e só dentro do bloco. A
  `1101` existe nos dois blocos; a pós-operacional não serve de âncora, senão a indenização
  sairia do `Sub-Total`.
- **A ordem salva no navegador não vence esta.** Quem já arrastou qualquer linha guardou a posição
  antiga da indenização junto. A API manda `logoAbaixoDe` na linha, e `fixarLogoAbaixo`
  (`client-new-kpi/lib/ordemLinhas.ts`) a recoloca por cima da ordem salva. Vale para a tela, o
  papel e o Excel.
- **A linha presa não se arrasta** (não tem o punho ⠿) e acompanha a `COMPRAS - RAT` quando esta se
  move dentro do bloco. Se a pessoa levar a `COMPRAS - RAT` para **outro** bloco, a indenização
  fica no dela, no começo: acompanhar tiraria o valor dela do `Sub-Total` sem o aviso falar nisso.

### Provas

| | |
|---|---|
| dc115 32/32 | a posição, as outras linhas no lugar, todos os valores iguais com e sem a regra, o bloco sem a `COMPRAS - RAT`, a configuração das duas bases |
| dc116 13/13 | a ordem salva antes da mudança, a `COMPRAS - RAT` movida dentro e fora do bloco, soltar uma conta entre as duas |
| dc36 117, dc91 15, dc93 33, dc101 24, dc109 9, dc110 36, dc112 13, dc113 12, dc114 30 | sem regressão |

A dc65 confere as famílias (`- RAT`, `TRANSPORTE T`, resto) e passou a ignorar a linha presa, que
fica no meio das de rateio; ganhou a conferência da posição dela. **Ainda não rodou contra a API
real** depois desta mudança, só contra uma resposta montada à mão.

### Como reverter

Esvaziar `LinhasLogoAbaixoDe` da base no `appsettings.json`.

## 28. DESPESAS FINANCEIRAS em dobro e RECEITA VENDA ATIVO zerada — 30/12/2026

**Dois defeitos nossos, corrigidos com o aval do Gabriel.** Só em C. Custo Principal, e nos dois o
`LUCRO LIQUIDO` saía **menor** do que devia. Não há regra nova: a tela volta a somar o que a 9815
e as outras três análises já somavam.

Apareceram apurando as filiais 24 e 34 no ano de 2026: `DESPESAS FINANCEIRAS` saía em duas linhas
iguais, e uma delas não abria nada no duplo clique.

> O **27** está pulado de propósito: a branch `test/testes-ian` já usa esse número, para o Ponto de
> Equilíbrio do dashboard.

### A `8101 DESPESAS FINANCEIRAS`, contada duas vezes

Nesta análise o **centro** dá o nome da linha, mas quem diz em que bloco ela fica é a **conta** do
lançamento, pelo `EPCPARDRE`. Um lançamento do 8101 numa conta que já fica depois do `RESULTADO
OPERACIONAL` tem, então, uma segunda linha do mesmo centro.

Até 03/12/2026 cada uma mostrava a sua parte. Quando a
[24](#24-despesas-financeiras-8101-depois-do-resultado-operacional--03122026) desceu a primeira
para o bloco da segunda, as duas ficaram com a **mesma chave**: cada uma passou a mostrar a soma
das duas, e o `LUCRO LIQUIDO` a descontar duas vezes.

Bastou **um lançamento de R$ 0,01** — RECNUM 20887615, filial 34, conta 3001003, competência e
pagamento em outubro/2026. É o único caso em todas as filiais de 2025 e 2026, mas com a 34 e outubro
na apuração a linha inteira dobrava, em todos os meses e filiais marcados junto: **R$ 26.401,41** com
24 e 34 no ano.

### A `8501 RECEITA VENDA ATIVO`, zerada

A venda de ativo não vem do `PCLANC`: entra por um `UNION ALL` de `PCNFSAID` e `PCPREST`, com a
chave da linha **escrita dentro do SQL**. Em 22/09/2026 a linha deixou de ser `85` e virou `8501`
([12](#12-a-linha-é-a-conta-principal-e-não-os-dois-primeiros-dígitos--22092026)), e as duas
consultas — apuração e duplo clique — continuaram mandando `'85'`. O valor chegava sem linha para
recebê-lo e era descartado, sem erro nenhum.

Medido no banco em 30/12/2026. A venda entra pela data do recebimento, nos dois regimes:

| Filial | 2025 | 2026 |
|---|---:|---:|
| 25 | 101.500,00 — mar 31.500,00 · nov 35.000,00 · dez 35.000,00 | 212.500,00 — mar 105.000,00 · abr 72.500,00 · dez 35.000,00 |
| 28 | 115.000,00 — mar | 2.012.000,00 — fev 150.000,00 · jun 105.000,00 · jul 215.000,00 · ago 225.000,00 · set 230.000,00 · nov 442.000,00 · dez 645.000,00 |
| 34 | — | 512.325,90 — nov 120.074,40 · dez 392.251,50 |

As outras filiais não têm venda de ativo no período. **Quem apurou uma destas entre 22/09 e
30/12/2026, em C. Custo Principal, viu o lucro menor por esse valor.**

### O que muda

| Linha | Antes | Depois |
|---|---|---|
| `8101 DESPESAS FINANCEIRAS` | duas vezes, quando há lançamento nos dois lugares | **uma**, com o mesmo valor |
| `8501 RECEITA VENDA ATIVO` | 0,00 | **o valor recebido** |
| `LUCRO LIQUIDO` | sem a venda, e com a 8101 em dobro | **sobe** esses dois valores |
| `Sub-Total`, `RESULTADO OPERACIONAL` e todas as outras linhas | — | iguais |
| Grupo de Contas, Conta Gerencial e Centro de Custo | — | iguais: nunca tiveram os defeitos |

Com 24 e 34 em 2026, o `LUCRO LIQUIDO` vai de 1.734.564,20 para **2.273.291,51** — conta feita sobre
a exportação de 30/12, **ainda não apurada**. A 9815 mostra 2.553.289,77, e o que sobra é divergência
conhecida: 240.994,93 dos cinco centros que ela não mostra
([2](#2-a-filial-única-no-subselect-de-centro-de-custo)) e 39.003,33 dos títulos confirmados e não
pagos ([20](#20-título-confirmado-tipolanc--c-conta-como-realizado-em-competência--22102026)). De
janeiro a novembro fecha ao centavo; dezembro ainda se mexia entre uma exportação e outra.

### Como

- **`MontadorDre.DescerParaPosOperacional`:** desce uma linha por centro, e sai a que já estava no
  destino com a mesma chave. O valor não precisou mudar: ele já era a soma dos dois lugares.
- **O duplo clique ganhou um bloco,** `antes-do-lucro`: tudo o que fica acima do `LUCRO LIQUIDO`, dos
  dois lados do `RESULTADO OPERACIONAL`. A 8101 só o pede quando tem lançamento nos dois lugares;
  sem isso continua `operacional`, e a exportação dos detalhes segue com uma consulta por bloco.
- **A chave da venda é `'8501'`** em `DreGerencialQueries.DespesasCCustoPrincipal` e em
  `DreDetalheQueries.Lancamentos`. A dc61 passou a ler as duas do fonte e a comparar com a linha.
- **Minas Rural:** a descida da 8101 está desligada lá, e nada muda nela. A chave `'8501'` vale para
  as duas bases, porque o SQL é o mesmo; **lá ela não foi medida**.

### Por que nenhuma prova acusou

A dc34 compara o `LUCRO LIQUIDO` das três dimensões, e pegaria os dois — mas num cenário só, sem
venda de ativo e sem a filial 34. A dc23 e a dc24 usam uma venda real, só que precisam da API no ar e
ainda esperavam a chave `85`. A dc113 montava a 8101 num lugar só.

### Provas

| | |
|---|---|
| dc120 24/24 | uma linha, com os dois lugares somados; um desconto só no lucro; Provisionado e Confirmado; duplo clique; exportação dos detalhes; sem a regra da base, como antes |
| dc121 16/16 | a venda cai na linha e no `LUCRO LIQUIDO` nas quatro análises, com a chave lida da consulta de verdade |
| dc61 | a chave da venda, na apuração e no duplo clique, é a conta principal do centro dela |
| dc91 15, dc92 38, dc93 33, dc101 24, dc105 41, dc109 9, dc110 36, dc113 12, dc114 30, dc115 32, dc118 22, bf1 14 | sem regressão |

As dc120 e dc121 falharam no código de antes, e cada parte da correção, desfeita sozinha, faz uma
delas ou a dc61 falhar.

**Com a API e o banco, em 30/12/2026:** a [dc122](./validacao/dc122_antes_e_depois_da_correcao.mjs)
guardou vinte apurações antes e as repetiu depois. Nos oito cenários os valores só mudaram nestas duas
linhas e no `LUCRO LIQUIDO`, pelo que foi medido, e o duplo clique somou a célula nas 15 conferidas. O
`LUCRO LIQUIDO` desta análise passou a ser o da Conta Gerencial:

| Filiais e período | Antes | Depois |
|---|---:|---:|
| 24 e 34 · out e nov/2026, competência | 380.392,06 | **505.081,42** |
| 28 · jul a set/2026, competência | (134.338,39) | **535.661,61** |
| 24 e 34 · out/2026, caixa | 282.289,44 | **284.612,12** |
| 25 · mar e abr/2026, caixa | (785.247,35) | **(607.747,35)** |
| 28 · mar/2025, competência | (1.328.181,01) | **(1.213.181,01)** |
| 24 e 34 · jul a set/2026, competência | 742.854,04 | 742.854,04 |
| 7, 12 e 25 · jun e jul/2026, competência | 2.378.268,32 | 2.378.268,32 |
| 7 · ago/2026, caixa | 37.583,26 | 37.583,26 |

Na filial 7 ela acusou ainda uma troca de ordem, sem linha a mais nem a menos. **Não é da correção:** o
SQL que traz a lista é o mesmo, e a mesma lista sai na mesma ordem no código de antes e no de agora. Vem
da própria consulta, que é a da 9815: ela **numera os centros na hora** (`rownum`), ordenando só pelo
código. Um centro que aparece em mais de um bloco empata consigo mesmo, e o banco troca os números entre
as linhas dele. As apurações de antes da correção já traziam as duas numerações: a `FINANCEIRO - RAT`
saiu com 16 e 1253 em seis cenários, e com 15 e 1254 em dois.

Quase sempre nada se mexe na tela, porque as vizinhas são de outros centros. A exceção é a `NÃO USA/NÃO
INFORMADO` do fim da lista, no meio das contas numeradas uma a uma: ali ela passou à frente da `Csrf`.
As duas estão zeradas e fora da soma. Trocar só esses números no retrato de antes reproduz a saída da
dc122 caractere por caractere. Ela passou a aceitar essa troca, com aviso, e continua acusando linha que
some, muda de valor, muda de bloco ou sai do lugar.

**Não repetidas com a API:** a dc24, que compara o lançamento da venda campo a campo com a 9815, e a
dc34 — a dc122 já confere o `LUCRO LIQUIDO` contra outra análise. A dc23 ainda espera a tela de
11/09/2026, anterior a várias mudanças aprovadas: rever antes de usar.

**A dc86 mudou de referência:** ela compara o SQL da Época com o do `COMMIT_BASE`, e este mudou de
propósito. O `COMMIT_BASE` aponta para o commit desta correção, o `3dc8f26`.

### Como reverter

Não há chave de configuração: é correção de defeito. Se a 24 for desligada
(`CentrosDepoisDoOperacional` vazio), as duas linhas da 8101 voltam, cada uma no seu bloco e com a
sua parte, sem contar em dobro.

## As regras que nenhuma branch pode desfazer

Tudo nesta página que está marcado **a pedido** é decisão do Gabriel, não defeito. Elas se
acumulam, e cada branch nova herda todas. Esta seção existe porque o contrário já aconteceu.

Em 02/10/2026 a tela voltou a mostrar `Manutencao De Veiculos` e `PNEUS E CAMARAS` como
informativas, abaixo do `RESULTADO OPERACIONAL`. A leitura imediata — *"o filtro por
fornecedor desfez a regra"* — estava errada: a branch `feat/filtro-fornecedor` saiu de
`0ede10c`, **antes** dos 17 commits que a `main` recebeu entre 21 e 28/09, e portanto nunca
teve a subida. **Branch atrasada e regra revertida produzem exatamente a mesma tela**, e só o
histórico distingue uma da outra.

### Como conferir, em um minuto

```bash
# o que a main tem e a sua branch não — se listar algo, a sua branch está atrasada
git log --oneline HEAD..main
```

E, depois do merge, que os valores das constantes são os de hoje — não os de antes da
mudança de 22/09, quando a chave da dimensão deixou de ser o centro de dois dígitos:

| Onde | Tem de ser | Era antes |
|---|---|---|
| `appsettings.json` → `Bases:Epoca:Regras:ContasSubidasParaOperacional` | `[3000067, 3000080]` | `MontadorDre.ContasSubidasParaOperacional` até 08/10/2026; antes de 25/09, não existia |
| `MontadorDre.CreditosPromovidos` | `["9601\|NSS", "9001\|NSS"]` | `["96\|NSS", "90\|NSS"]` |
| `MontadorDre.InformativasPorPedido["ccusto-principal"]` | `["9701\|NSS"]` | `["97\|NSS"]` |
| `appsettings.json` → `Bases:Epoca:Regras:PosOperacionaisAntesDoSubTotal` | `ccusto-principal: ["9701"]`, `conta-gerencial` e `grupo-contas: ["3000165"]` | não existia antes de 21/12/2026 |
| `appsettings.json` → `Bases:Epoca:Regras:LinhasLogoAbaixoDe` | `ccusto-principal: { "9701": "1101" }` | não existia antes de 22/12/2026 |
| A chave da venda de ativo, escrita no SQL de `DreGerencialQueries.DespesasCCustoPrincipal` e de `DreDetalheQueries.Lancamentos` | `'8501'` | `'85'`, errada de 22/09 a 30/12/2026 |

A armadilha dessas: **errar a chave não quebra nada**. As identidades simplesmente
deixam de casar, a regra para de valer e o relatório sai com outra cara, sem erro nenhum.
Foi assim com a indenização, e quem percebeu foi a dc34.

### Onde o merge costuma doer

Duas regras podem tocar a **mesma linha** sem serem a mesma coisa, e aí o git pede ajuda:

- **a chave do índice de despesas** leva a subida (`FlagsDepoisDaSubida`, qual LINHA recebe o
  valor) e o par `(Valor, Exclusivo)` do filtro (QUANTO é rateado). As duas convivem;
- **`DetalhamentoDto`** cresce pelo meio. Chamada posicional cai no parâmetro errado em
  silêncio — use argumentos **nomeados**;
- **as colunas do detalhamento** deixaram de ser lista fixa quando o filtro acrescentou a
  `No DRE`. O que era constante derivada virou função, senão a coluna nova ganha cabeçalho
  clicável que não ordena nada.

## O que NÃO é divergência

Comportamentos que parecem defeito, foram conferidos, e são **reproduzidos de propósito**.
Estão aqui para que ninguém os "corrija" depois.

| Comportamento | Onde está documentado |
|---|---|
| `RECEITAS LIQUIDAS` não desconta ST, PIS e COFINS — são linhas informativas | [ESPECIFICACAO.md §5](./ESPECIFICACAO.md) |
| Regime muda **só** a data das despesas; receita, deduções e CMV são idênticos | [ESPECIFICACAO.md §5](./ESPECIFICACAO.md) |
| O mês da coluna acompanha o regime — em caixa, por `nvl(DTPAGTO, DTVENC)` | [ESPECIFICACAO.md §5](./ESPECIFICACAO.md) |
| Despesa não paga nunca entra, nem em competência (`DTPAGTO IS NOT NULL`) | [ESPECIFICACAO.md §5](./ESPECIFICACAO.md) |
| Duas bases de `%AV`: as cinco deduções sobre RECEITA BRUTA, o resto sobre a LÍQUIDA | [ESPECIFICACAO.md §13](./ESPECIFICACAO.md) |
| `%AH` do primeiro mês é `0,00`, não vazio; mês anterior zero deixa a célula vazia | [ESPECIFICACAO.md §13](./ESPECIFICACAO.md) |
| O bloco TOTAL não tem `%AV` nas cinco deduções | [ESPECIFICACAO.md §13](./ESPECIFICACAO.md) |
| Cada mês é arredondado a duas casas **antes** de somar no TOTAL | [ESPECIFICACAO.md §13](./ESPECIFICACAO.md) |
| ~~O bloco informativo ignora "Mostrar Contas Zeradas"~~ — deixou de valer na web em 11/11/2026, ver a divergência 22 | [ESPECIFICACAO.md §10](./ESPECIFICACAO.md) |

Otimizações de desempenho que **não podem** alterar valor — faturamento numa passada por
mês, `CODFILIAL IN (:lista)` no lugar de `UNION ALL`, remoção da conferência de rateio
com período hardcoded de 2012 — estão em [ESPECIFICACAO.md §6](./ESPECIFICACAO.md) e §12.
Qualquer uma que mude um centavo é revertida.

---

## Riscos ainda não medidos

Não são divergências conhecidas — são cenários onde ainda não olhamos. Fecham na
Fase 5 ([HOMOLOGACAO.md](./HOMOLOGACAO.md)).

Revisado em 02/09/2026: dos cinco riscos abertos em 28/08, **quatro fecharam**. A matriz da
./HOMOLOGACAO.md ainda não foi atualizada com essas medições — quem for lê-la deve confiar
nas seções deste documento, que são posteriores.

| Risco | Situação |
|---|---|
| Conta Gerencial | ✅ [conferida em 31/08](#validação-de-conta-gerencial--31082026) — 1.197 células, só a MÉDIA |
| Período de 4 meses | ✅ [medido em 31/08](#fase-5--quatro-meses--31082026) — 570 células, 2 divergências de MÉDIA |
| Período de 3 meses | ◐ [custo medido em 17/09](#custo-de-três-meses-com-todas-as-filiais--17092026) — 173 s. **Os valores continuam sem conferência contra a 9815** |
| As filiais todas juntas | ◐ [custo medido em 17/09](#custo-de-três-meses-com-todas-as-filiais--17092026) — as 9 juntas quase não pesam. **Os valores continuam sem conferência** |
| Período sem movimento, 1 dia, virada de mês | ✅ [medidos em 31/08](#fase-5--período-de-um-dia--31082026) — 0 divergências |
| Filial sem movimento no período | ✅ [medida em 31/08](#fase-5--filial-parada-e-filial-meio-vazia--31082026) — a parada não contamina nada |
| O duplo clique **pela tela** | ⬜ a API fecha 162/162, mas o caminho pela interface com dado real nunca foi percorrido ponta a ponta |
| `% AH` em Conta Gerencial | ⬜ a exportação usada saiu sem análise horizontal; a coluna só foi conferida em Grupo de Contas |
| **A exclusão de adiantamento quitado** — 07/10/2026 | ⬜ **a decidir.** O fonte (`UBase.pas:27204`, `ULanc.pas:319`) e a web excluem o adiantamento quitado **em qualquer data** (`not exists`); a linha antiga, comentada no fonte, excluía só o quitado **no período** (`dtlanc Between`). Os traces da 9815 do **Minas Rural** de 07/10/2026 trazem a versão **antiga** — o executável em produção não é o do fonte. Na Época, junho/2026 da filial 7 exportado em 07/10 mostra `CREDITO FORNECEDORES` (19.573,91) que a web zera: é o que a versão antiga produziria. A linha fica depois do LUCRO LIQUIDO e não move totalizador. Falta o trace da Época para saber se é o mesmo executável, e a decisão de seguir o fonte ou o executável |

Os dois períodos e o conjunto de filiais são riscos de **custo**, não de valor: nenhum
mecanismo depende do número de meses ou de filiais — o recorte parcial de mês, que era o
único candidato, foi exercitado na virada de mês. A medição de custo está logo abaixo; o que
continua em aberto nos dois é a conferência dos **valores** contra uma exportação da 9815 no
mesmo recorte, e é por isso que eles não estão fechados.

### Custo de três meses com todas as filiais — 17/09/2026

Medido pela [dc41](./validacao/dc41_tres_meses_todas_as_filiais.mjs), junho a agosto de 2026,
regime caixa, centro de custo principal, cache frio. As nove filiais que a API oferece hoje.

| | |
|---|---|
| Tempo | **173 s** (2,9 min), igual no relógio da API e no de parede |
| Resposta crua | **122,7 KB** — 198 linhas × 3 colunas |
| A mesma resposta comprimida | 15,7 KB |

Três coisas saem daqui, e nenhuma delas é um valor apurado:

**O número de filiais quase não custa.** Dois dias com as nove levaram 6,6 s; três meses com
as mesmas nove, 173 s. O que pesa é a quantidade de meses, porque as filiais entram num
`IN` de uma consulta só. O risco escrito aqui como "todas as filiais juntas" nunca foi o
risco — é o período longo, e ele já estava medido na
[dc19](./validacao/dc19_dois_anos_inteiros.mjs): 407 s para um ano numa filial só.

**O tamanho não é problema para ninguém.** 122 KB atravessam qualquer camada intermediária
sem cuidado especial. Quando as chamadas do DRE passarem pelo BFF, o Next pode desserializar
o corpo à vontade — não precisa repassar stream.

**O tempo é, e o limite não é a paciência de quem espera.** O `fetch` do lado servidor do
Node traz `headersTimeout` de 300 s. Três meses cabem, com 127 s de folga; um ano, pelo
número da dc19, **não cabe** — e o erro é `UND_ERR_HEADERS_TIMEOUT`, que parece falha da API
e não é. Um proxy no Next precisa desligar esse relógio de propósito nas rotas de apuração.

**De brinde:** a API não comprime resposta nenhuma. Com `Accept-Encoding: gzip` vieram os
122,7 KB crus — não há `ResponseCompression` no pipeline. Este JSON comprime 8×, porque
repete os nomes dos campos em cada uma das 198 linhas de cada coluna. Vale mais para quem
acessa de fora do escritório do que qualquer coisa que o BFF faça.

---

## Cinco armadilhas ao medir divergência

Todas já produziram conclusão errada neste projeto. Detalhe das duas primeiras em
[ESPECIFICACAO.md §11](./ESPECIFICACAO.md).

1. **A exportação da 9815 esconde linhas zeradas.** Ausência no xlsx significa "fora da
   estrutura **ou** com valor zero" — as duas causas se confundem. Antes de afirmar que
   uma linha sumiu, prove que ela tem valor.
2. **A base é produção viva.** Exportar a 9815 e chamar a API têm que ser feitos em
   sequência imediata. Uma comparação já acusou R$ 24 mil de diferença que eram apenas
   lançamentos feitos entre as duas coletas — e a medição da divergência nº 2 tem
   0,16% de folga não explicada, provavelmente pela mesma causa.
3. **Compilar não é publicar.** `dotnet build -t:CoreCompile` compila sem gerar o
   executável, e uma conferência que compara a API contra ela mesma não percebe que está
   falando com um binário velho — [o caso completo](#a-armadilha-3-em-detalhe-medir-contra-um-binário-velho).
4. **Uma coluna zerada pode ser o mapeamento, não o dado.** O Dapper ignora maiúsculas, mas
   **não ignora underscore**: um alias `QDE_NF` não encontra a propriedade `QdeNf` e a
   coluna sai zerada, em silêncio — [o caso completo](#a-armadilha-4-em-detalhe-a-coluna-de-notas-veio-zerada-e-não-era-o-sql).
5. **Mês recém-fechado ainda recebe lançamento retroativo.** Agosto/2026 ganhou **83
   lançamentos em 22/09** — três semanas depois de fechar —, com `DTPAGTO` retroativo em
   31/08 e `DTLANC` do próprio dia. São aplicações automáticas de verba, processadas em
   lote. A comparação daquele mês acusou R$ 150.930,28 de diferença no `VERBAS MARGEM` e
   rendeu uma investigação inteira atrás de um defeito que não existia
   ([dc63](./validacao/dc63_verbas_margem_150_mil.sql)). É a armadilha 2 num grau pior: ali
   a janela era de horas, aqui o mês inteiro se move por semanas. **Para conferir contra a
   9815, prefira um período com alguns meses de folga** — foi o que fez junho fechar 45/45
   no mesmo dia em que agosto não fechava.

---

## Histórico das validações — agosto e setembro de 2026

Estas rodadas estabeleceram a confiança inicial nos números. **Os números estão todos aqui**;
o passo a passo de cada uma saiu, porque o que elas provaram já virou regra no
[ESPECIFICACAO.md](ESPECIFICACAO.md) ou divergência numerada acima.

### O placar

| Cenário | Células | Divergências |
|---|---:|---|
| Grupo de Contas · competência · 2 meses · 3 filiais | 1.305 | 9 centavos na MÉDIA |
| Conta Gerencial · competência · 2 meses · 3 filiais | 1.197 | 32 centavos na MÉDIA |
| C. Custo Principal · competência · 1 mês · 1 filial | 114 | nenhuma |
| C. Custo Principal · **caixa** · 1 mês · 1 filial | 114 | nenhuma |
| Conta Gerencial · **caixa** · 1 mês · 1 filial | 222 | nenhuma |
| Centro de Custo · competência · 1 mês · 3 filiais | cabeçalho, totalizadores e âncora | nenhuma |
| Grupo de Contas · **1 dia** (15/07) · 1 filial | 38 | nenhuma |
| Grupo de Contas · **virada de mês** (15/06 a 15/07) · 1 filial | 288 | 6 centavos na MÉDIA |
| Grupo de Contas · **4 meses** (01/04 a 31/07) · 1 filial · 436 s | 570 | 2 centavos na MÉDIA |
| Grupo de Contas · filial **parada** (7 e 35) e filial **meio-vazia** (ALFALOG) | 100 | nenhuma |
| | **3.948** | **49, todas de um centavo na MÉDIA** |

**Em toda célula conferida, a única diferença é a divergência nº 1** — coluna derivada, um
centavo, mecanismo medido. A contagem de linhas fechou exata em todos os cenários: o que a
exportação tem, a API mostra, na mesma ordem.

### O que estas rodadas estabeleceram, e vale até hoje

**Esconder linha é questão de MOVIMENTO, não de valor.** A 9815 mostra
`DESCONTO FUNCIONÁRIOS` com 0,00 e 16 lançamentos, e esconde `ALFALOG` com 0,00 e nenhum.
A web usava valor zero como critério e escondia as duas primeiras; hoje a linha carrega
`semMovimento`, e é esse campo que o filtro "Mostrar zeradas" usa. Linha calculada aparece
sempre. Fecha na contagem: 44 linhas com movimento + 13 calculadas = as 57 da exportação.

**Com base zero, só as cinco deduções escrevem `0,000`; todo o resto fica vazio**, tenha
valor ou não. A ALFALOG — cabeçalho zerado e despesas valendo — foi o caso que respondeu
isso, que até então era palpite sobre o `CalcularAv`.

**O regime troca TRÊS expressões de data, e a terceira é diferente das outras duas:**

| Expressão | Onde | Em caixa |
|---|---|---|
| `ExpressaoBucket` | mês da coluna | `nvl(DTPAGTO, DTVENC)` |
| `ExpressaoFiltro` | período das despesas | `nvl(DTPAGTO, DTVENC)` |
| `ExpressaoFiltroEstrutura` | órfãs e o subselect `CCC` | `DTPAGTO` **puro, sem o nvl** |

Caixa está conferido em três dimensões — Grupo de Contas, C. Custo Principal e Conta
Gerencial. Centro de Custo não tem referência, mas usa as mesmas três expressões.

**O mecanismo da MÉDIA, quatro medições independentes.** Divergência só em EMPATE, nunca
fora dele. Com divisor 2, empata quando o total tem centavo ímpar: 32 divergências em 60
ímpares, zero nas 73 pares. Com divisor 4, empata quando **`T mod 4 = 2`** — e não "múltiplo
ímpar de 0,25", como foi estimado antes de medir: as 2 divergências caíram nas 7 linhas de
empate, zero nas outras 31. A taxa cai com o divisor, de ~20% com dois meses para 5,3% com
quatro, que é o que a previsão dizia.

**O faturamento em meses PARCIAIS só foi exercitado na virada de mês.** A otimização fatia o
período por mês pegando o maior entre o início do mês e a `dataInicio`, e o menor entre o
fim do mês e a `dataFim`; até ali todos os testes usavam meses inteiros, e os dois limites
nunca tinham sido tocados.

**Período de um dia funciona** porque `DTCOMPETENCIA` não guarda hora — medido antes do
teste, justamente porque num período de um dia a hora custaria tudo em vez de um dia.

**Filial parada não contamina**: entra no `IN (...)`, não contribui com linha nenhuma, e o
resultado é idêntico ao da filial ativa sozinha.

### A armadilha da base viva, demonstrada por acidente

Uma segunda exportação do mesmo cenário, tirada minutos depois da primeira, trouxe seis
linhas diferentes: dois lançamentos entraram no banco nesse intervalo. Os quatro
totalizadores moveram **exatamente −1.134,70**, nem um centavo a mais — e o
`CREDITO FORNECEDORES`, que mudou R$ 599,90, **não moveu totalizador nenhum**, porque está
depois do LUCRO LIQUIDO, no bloco `NÃO SOMA`.

A aritmética dos totalizadores se confirmou sozinha, por acidente. E o lembrete ficou:
**exportação e chamada da API têm que ser coletadas em sequência imediata.**

### A âncora do Centro de Custo (divergência nº 3)

Os dois erros da 9815 somem por construção — o `ORA-00923` era parêntese sobrando no SQL
montado pelo Delphi, e o `ORA-01722` era `TO_NUMBER` sobre código com ponto (`9701.001`),
que 1.666 dos 1.757 centros de custo têm; na web a chave é texto em todo o caminho. A
apuração roda: 256 s para 01/07 a 31/07/2026 com três filiais, sem erro.

**Isso não valida os números**, e não há exportação para comparar. O que ancora é a
identidade: a soma dos centros que começam em `NN` tem que dar a linha do principal `NN`,
que já está validada ao centavo. A
[inc9j](./validacao/inc9j_centro_custo_soma_no_principal.sql) voltou com **zero linhas**.

**O que a âncora não pega:** uma troca entre dois centros de custo do MESMO principal passa
sem deixar rastro — a soma não muda. Por isso a nº 3 continua pendente de validação manual, e
o aviso continua na tela.


### Fase 5 — quatro meses · 31/08/2026

Cenário: **01/04 a 31/07/2026**, competência, filial 7, Grupo de Contas. Quatro meses, com
análise horizontal marcada. **436 segundos.**

| Colunas | Células | Divergências |
|---|---:|---:|
| abr, mai, jun, jul — Valor, `% AV`, `% AH` | 456 | 0 |
| TOTAL — Valor, `% AV` | 76 | 0 |
| TOTAL — `MÉDIA` | 38 | **2** |
| | **570** | **2** |

Contagem de linhas exata: 38 na exportação, 38 visíveis. As quatro colunas de `% AH`
bateram, inclusive o `0,00` de abril, que não tem mês anterior — foi a primeira vez que
testamos comparação horizontal encadeada por mais de um mês.

#### A condição de empate da MÉDIA, refinada

Com divisor 4, `MÉDIA = TOTAL ÷ 4` cai exatamente em `x,xx5` quando o total em centavos
satisfaz **`T mod 4 = 2`** — não é "múltiplo ímpar de 0,25", como estimei antes de medir.

| `T mod 4` | Linhas | Na MÉDIA |
|---|---:|---|
| 0 | 14 | divisão exata |
| 1 e 3 | 17 | sobra além do meio-centavo — não empata |
| **2** | **7** | **empate exato** |

**As 2 divergências caíram nas 7 de empate; zero nas outras 31.** Foram
`(=) RECEITAS LIQUIDAS` e `Acerto De Estoque`.

A parte **estrutural** do mecanismo — divergência só em empate — se sustentou pela quarta
medição independente. A parte **estatística** é mais frouxa: esperava-se metade dos empates,
3,5, e vieram 2. Com sete casos isso é variação de moeda, não contradição.

A taxa geral caiu como a previsão dizia: de ~20% com dois meses para **5,3%** com quatro.
Quanto maior o divisor, mais raro o empate.

---

## O filtro de filiais — 18, depois 13, 11, agora 9

**Decisões de 31/08 e 02/09/2026.** Cada uma reversível numa linha; o histórico está aqui
para que a reversão seja informada, e não uma volta atrás no escuro.

### O que mudou

A consulta de filiais ganhou `AND F.DBLEPCTI IS NULL`. O filtro passa de **18 para 13**.

### Por quê

A tela de pré-seleção da 9815 oferece **nove** filiais; a nossa oferecia **18**. Isso foi
decisão consciente de 27/08/2026 — a web não tem essa tela, então o filtro nascia com o
cadastro inteiro.

O que ninguém sabia naquele momento: **cinco das nove a mais têm os dados em outro banco.**

| Filial | Label | Empresa | `DBLEPCTI` |
|---|---|---|---|
| 13 | MR::BH - BELO HORIZONTE | MRURAL | `@DBLEPCTICF` |
| 16 | SUP-NP | SUP | `@DBLEPCTISUP` |
| 17 | SUP-PL | SUP | `@DBLEPCTISUP` |
| 18 | SUP-SM | SUP | `@DBLEPCTISUP` |
| 19 | FUT-2013- | FUT | `@DBLEPCTIFUT` |

O `@` é sintaxe de **database link** do Oracle. Nosso `PCLANC` local não tem o movimento
delas — e foi por isso que apareceram com zero na
[fase5c](./validacao/fase5c_movimento_por_filial.sql). **Não estão paradas: estão em outro
lugar.**

Selecionar uma delas na web devolveria um DRE inteiramente zerado, que parece um relatório
legítimo de operação sem movimento. **Um zero falso é pior que um erro, porque não parece
erro** — ninguém abre chamado por um relatório que "funcionou".

### O que NÃO mudou naquele momento

As outras quatro que a 9815 não oferece ficaram na lista:

| Filial | Label |
|---|---|
| 20 | EPC-CEASA |
| 22 | EPC-RJ |
| 31 | CeM-ES |
| 91 | CeM-MG |

Não têm link, os dados estão nesta base, e o zero delas é verdadeiro. São filiais
**inativas**, não ausentes — e apurar uma delas devolve um zero honesto, que confere com o
que a 9815 devolveria se as oferecesse.

### Como reverter

Apagar `AND F.DBLEPCTI IS NULL` de `DreGerencialQueries.Filiais`. Uma linha.

**Quando isso faria sentido:** se a API passar a consultar as bases remotas via database
link, ou se alguém precisar do relatório zerado dessas filiais por algum motivo que não
antecipamos. Enquanto a apuração ler só a base local, mostrar as cinco é oferecer um número
que não é o número delas.

### As duas CeM saíram — 02/09/2026

Instrução do Gabriel, **revertendo a decisão de 31/08** que as mantinha. A consulta ganhou
`AND F.CODFIL NOT IN ('31','91')` e o filtro passa de **13 para 11**: saem `31 CeM-ES` e
`91 CeM-MG`.

O motivo não é técnico — elas não têm database link e o zero delas continua sendo verdadeiro.
É de escopo: não pertencem à operação que este DRE mede, e oferecê-las no filtro só cria
oportunidade de apurar por engano.

**Por que o critério é o código, e não `LABEL LIKE 'CeM%'`.** `LABEL` é campo de exibição.
Amarrar o que o DRE apura ao texto que aparece na tela transforma um rename de cadastro em
mudança silenciosa de resultado — e ninguém que renomeia uma filial imagina estar mexendo
em relatório. O preço é que uma CeM nova entraria na lista sem avisar: **se aparecer uma
terceira, o certo é procurar o atributo de cadastro que separa as CeM e trocar a lista por
ele.** A [fase5d](./validacao/fase5d_filiais_que_a_9815_oferece.sql) é o ponto de partida —
foi ela que levantou os atributos de cadastro das 18.

**Como reverter:** apagar a linha. As duas voltam.

### Mais duas saíram — 09/09/2026

Instrução do Gabriel. A lista de exclusões passa a
`AND F.CODFIL NOT IN ('20','31','35','91')`, e o filtro vai de **11 para 9**:

| | |
|---|---|
| `20 EPC-CEASA` | EPC — EPC - CEASA, ordem 1 |
| `35 VIVALOG-SUL` | VIVALOG — VIVALOG-SUL, ordem 3 |

Mesmo motivo de escopo das CeM: as duas têm os dados nesta base, o zero delas seria
verdadeiro, e ainda assim ninguém deve apurá-las — oferecê-las no filtro só cria
oportunidade de erro.

**Vale registrar que a 20 chegou a ser defendida nesta lista.** Em 31/08/2026, quando as
cinco filiais com database link saíram, a `20 EPC-CEASA` foi explicitamente **mantida**, com
o argumento de que ela não tem link, os dados estão aqui e o zero dela é legítimo — "filial
inativa, não ausente". O argumento continua correto; a decisão de negócio passou por cima
dele. Não é contradição, e a distinção importa para as próximas: **"o número está certo" e
"esta linha deve estar no filtro" são perguntas diferentes**, e a segunda não é técnica.

**O filtro é a única barreira.** `ValidarPeriodoEFiliais` exige ao menos uma filial e não
confere se os códigos recebidos estão entre os apuráveis: um `POST /apuracao` com
`"filiais": ["20"]` continua sendo atendido. Para a tela isso não muda nada — ela só oferece
as 9 —, mas quem chamar a API direto ainda consegue apurar as excluídas. Fechar isso é uma
validação no serviço, e não foi pedida.

**Como reverter:** tirar o código da lista. Cada um sai sozinho.

### O que continua sem resposta

O critério da 9815 **não é o database link**: ela também não oferece as quatro sem link. E
não é movimento — a filial 35 está parada em julho e aparece na lista dela. Existe outro
filtro na tela de pré-seleção que não mapeamos, provavelmente uma configuração própria.
Não afeta a apuração; afeta só quais filiais cada tela oferece.

---

## Validação do detalhamento — 01/09/2026

As três telas conferidas contra a 9815, no cenário do print (C. Custo Principal, caixa,
agosto/2026, filiais 7/12/25).

### Lançamentos — cinco de cinco, pela API

[dc5](./validacao/dc5_APOSENTADA_lancamentos.sh) bate **contagem e soma** de cada linha exportada, não
só o total. Cobre os três blocos:

| Linha | Bloco | Chave | Lançamentos | Soma | Tempo |
|---|---|---|---|---|---|
| DIRETORIA | operacional | `14` | 129 | −256.840,02 | 1,6 s |
| COMPRAS - RAT | operacional | `11` | 92 | −278.024,83 | 0,2 s |
| RECEITAS FINANCEIRAS | pós-operacional | `80` | 6.276 | 445.891,19 | 2,3 s |
| ACERTO DE ESTOQUE | órfã | `3000003` | 62 | −83.723,73 | 1,2 s |
| DISTRIBUIÇÃO DE LUCROS | órfã | `2342010001` | 2 | −50.000,00 | 0,0 s |

Os dois últimos blocos são os que valem: `pos-operacional` e `orfa` trocam o `in` por
`not in` nas duas subconsultas contra `EPCPARDRE` e mudam a coluna do recorte. Errar um
deles devolve a contagem de outro bloco, e a soma denuncia na hora.

**O rateio de centro de custo está correto:** o `RECNUM` 20638205 volta duas vezes, em
`1401.001` e `1401.003`, com −2.912,90 e −2.265,59 — exatamente as duas linhas da
planilha da 9815.

### Receita e devolução

Validadas por consulta direta, em [dc2](./validacao/dc2_receita_por_cliente_corrigida.sql) e
[dc3](./validacao/dc3_devolucao_por_motivo_corrigida.sql), com previsão registrada antes de
rodar. Ver §4 acima.

### O tempo é o problema, e é de uma tela só

Lançamentos responde entre 0,2 s e 2,3 s, mesmo com 6.276 linhas. A receita por cliente
leva **116,9 s a frio** — ela varre as mesmas notas da apuração, e nenhuma das outras faz
isso. Quente, logo depois de uma apuração do mesmo período, são **8,2 s**; o caso real é o
quente ([medido em 02/09](#o-detalhamento-da-receita-não-custa-dois-minutos-sempre)).

**Não foi limitada por número de linhas.** Um teto exigiria somar o total à parte, e a tela
existe justamente para mostrar de onde vem o valor da linha; um total que não é a soma do
que está na tela recria, por outro caminho, o problema que a §4 corrigiu. A espera fica
visível com o mesmo cronômetro da apuração, e a otimização é assunto medido à parte.

### Um objeto que faltava permissão

O primeiro `curl` devolveu `ORA-00942`. Três objetos aparecem no detalhamento e em nenhuma
consulta da apuração — `PCMOVCR`, `PCMOVCIAP` e `PCPRODCIAP` —, todos alimentando apenas
colunas acessórias. Era `GRANT` para o usuário da API, resolvido sem tocar em consulta:
`DTCOMPENSACAO` voltou preenchida, que é justamente `PCMOVCR`.

### O detalhamento fecha em todas as linhas — 02/09/2026

[dc6](./validacao/dc6_ponta_a_ponta.mjs) apura uma vez e confere **cada** linha que abre
duplo clique contra o próprio detalhamento dela, no mesmo retrato:

> **157/157 fecham ao centavo.** (162/162 desde 03/09, com ABAT./DESC., CMV LIQ.,
> ST, PIS e COFINS.)

Chegar lá exigiu mais duas correções, achadas pela [dc7](./validacao/dc7_diagnostico_do_detalhamento.mjs)
e previstas na [dc8](./validacao/dc8_PREVISAO_dois_filtros.md) antes de rodar. **As duas telas
da 9815 divergem em dois filtros**, e foi a terceira e a quarta vez que isso aparece:

| Filtro | Apuração | Detalhamento da 9815 | O que a web faz |
|---|---|---|---|
| `FIN.DTESTORNOBAIXA IS NULL` | não tem | tem | **removido** |
| `FIN.CODCONTA NOT IN (EPCPARDRE_NAOEXIBIR)` | tem | não tem | **acrescentado** |

**O estorno de baixa** explicava dois casos ao centavo. `VENDAS` tinha 626 lançamentos na
linha e 601 no detalhamento — os 25 que faltavam somam os −471,87 da diferença. E
`RATEIO DESP. CORPORATIVAS` tinha um lançamento de +36.726,00 fora do bloco operacional e
um de −36.726,00 fora do pós-operacional: como caíam um em cada bloco, **as duas linhas
erravam em sentidos opostos e o total geral continuava fechando**, que foi o que tornou o
defeito difícil de enxergar.

**O `EPCPARDRE_NAOEXIBIR`** explicava as outras 18. São contas que o DRE esconde de
propósito — `Verbas Rebaixa Custo`, `Estoque De Transporte`, `Estoque De Terceiros` —, e
sem o filtro o detalhamento mostrava R$ 1,46 milhão numa linha escrita 0,00.

### Consequência: a lista de lançamentos ficou maior que a da 9815

Incluir os estornos é o que faz o total fechar com a linha, mas muda o que a tela mostra.
`DIRETORIA` sai com **135 lançamentos** onde a 9815 exporta 129 — e com a **soma idêntica**,
−256.840,02, porque os seis a mais se cancelam. São o par baixa/estorno.

Quem conferir tela contra tela vai achar linhas a mais. Quem conferir **valor** contra valor
encontra o mesmo número, que é o que importa e o que a §4 decidiu preservar.

#### Resolvido no front, sem tocar nas consultas — 10/09/2026

A consequência acima virou reclamação de usuário: no detalhamento de `ADMINISTRATIVO`
apareciam dois lançamentos `REF.ESTORN.BORDERO JA BAIXADO` que a 9815 não mostra, e aquilo
foi lido como valor entrando no cálculo.

Medido nos dois arquivos do mesmo cenário — filial 7, 01/09 a 10/09/2026:

| | Lançamentos | Soma |
|---|---:|---:|
| 9815 | 5 | −71.311,55 |
| Nossa web, antes | 7 | −71.311,55 |

**O cálculo estava certo**; o par se cancela. Era ruído de leitura, não erro de número.

A saída foi um filtro **de apresentação**, em `client-new-kpi/lib/estornosQueSeAnulam.ts`:
some da lista o par de estorno que se anula, e **só ele**. Duas condições, por motivos
diferentes:

- **valores opostos** — a soma do par é zero, então nenhum total muda, e é isso que mantém o
  rodapé fechando com a linha do DRE;
- **mesmo grupo** (centro de custo + conta) — sem esta, esconder um par dividido entre duas
  contas manteria o total geral e **mudaria os dois subtotais**, que é o defeito da 9815 com
  outro nome. É literalmente o caso do `RATEIO DESP. CORPORATIVAS` acima.

Estorno **sem par** continua visível: ele afeta o total, e sumir com ele seria mentir sobre a
soma. E a tela **diz o que escondeu** — quem compara a contagem de linhas com a rotina antiga
precisa saber por que ela difere.

Nada disso chega ao banco: as consultas continuam trazendo tudo, e o filtro é reversível
apagando uma chamada. Aplicado também ao Excel, para o arquivo não contar outra história.

Verificado: [dc17](./validacao/dc17_estornos_que_se_anulam.mjs) com **225 asserções** — os
casos que NÃO podem ser escondidos inclusive, e 200 listas aleatórias em que a soma nunca
mudou — e a **dc6 em 162/162** depois da mudança. Na tela, `ADMINISTRATIVO` passou de 7 para
5 lançamentos com o rodapé em (71.311,55), idêntico à célula do DRE.

#### O checkbox "Ocultar baixas estornadas e da rotina 737" — 08/10/2026

Pedido do Gabriel: o filtro da 9815 volta ao detalhamento, **como escolha da tela**, marcado
por padrão. A regra, escrita por ele:

    pclanc.dtestornobaixa is null and pclanc.codrotinabaixa not like '%737%'

Fica na tela o que satisfaz a condição. **Uma diferença, acertada com ele:** rotina de baixa
vazia continua na tela. `NULL NOT LIKE '%737%'` não é verdadeiro no Oracle, e o SQL ao pé da
letra esconderia todo lançamento sem `CODROTINABAIXA`.

Medido na filial 7, junho/2026, competência, sobre o `PCLANC` pago:

| Situação | Lançamentos | Valor |
|---|---:|---:|
| baixa estornada | 160 | 0,00 |
| sem rotina de baixa (**continua na tela**) | 625 | −466.160,04 |
| rotina 737 | 48 | 0,00 |
| continua na tela | 9.763 | −49.597.689,94 |

No agregado os dois grupos ocultados somam zero (são pares), mas **por conta podem não
somar** — em `VENDAS` o filtro da 9815 deixava −471,87 de fora. Por isso:

- **a apuração e a consulta do detalhamento não mudam.** A consulta passou a devolver
  `DTESTORNOBAIXA` e `CODROTINABAIXA` só para a tela decidir; desmarcar devolve as linhas na
  hora, sem ir ao banco ([`lib/baixasEstornadas.ts`](../../../client-new-kpi/lib/baixasEstornadas.ts));
- **a tela diz o que tirou, com o valor.** Quando a soma oculta não é zero, a frase embaixo
  da tabela avisa que o rodapé não fecha com a célula por esse valor. A frase imprime; o
  checkbox não;
- **o Excel segue o checkbox** no momento da exportação.

Verificado: [dc90](./validacao/dc90_ocultar_baixas_estornadas.mjs), 16 conferências — o vazio
que fica, o `737` contido em outro código, a API antiga sem os campos (nada some).

**A dc6 mede a consulta**, não a tela, e por isso continua valendo: o 162/162 é sobre o que a
API devolve, que não mudou.


### A armadilha 3 em detalhe: medir contra um binário velho

A primeira execução da dc6 depois da correção devolveu **exatamente** o resultado anterior —
mesmos 136/157, mesmos 601 itens em `VENDAS`. A mudança não tinha chegado na API.

A causa foi método, não código: as verificações vinham sendo feitas com
`dotnet build -t:CoreCompile`, que **compila mas não gera o executável**. Foi um contorno
adotado quando o `bin/` estava travado pelo processo em execução, e nunca revisto — então
"compila limpo" nunca significou "chegou na API". A DLL em `bin/` era 16 minutos mais velha
que o fonte.

**Uma conferência que compara a API contra ela mesma não percebe que está falando com um
binário velho.** Os dois lados vêm do mesmo processo, e um retrato coerente de código
obsoleto passa por correto. O sinal foi o resultado ter vindo idêntico ao anterior, dígito
a dígito — coincidência que dado vivo não produz.

### A rede de segurança da dc8 disparou, e estava mal especificada

A previsão dizia que as cinco linhas da [dc5](./validacao/dc5_APOSENTADA_lancamentos.sh) tinham que
continuar fechando, "porque não têm estorno nem conta escondida envolvidos". **Duas têm.**
`DIRETORIA` ganhou 6 lançamentos e `COMPRAS - RAT` ganhou 7. Não foi a mudança pegando mais
do que devia: foi a premissa que estava errada.

Por isso a dc5 foi aposentada. Ela comparava nosso detalhamento com a exportação do
detalhamento da 9815, e essa referência deixou de valer no momento em que decidimos divergir
dela. A conferência que vale agora é a dc6, contra a linha do DRE.

### Por que a RECEITA LÍQUIDA difere da 9815 — decomposta

Pergunta do Gabriel em 02/09/2026, e vale registrar porque será feita de novo.

**O ST saiu das duas colunas, não só da receita bruta.** Não é escolha, é consequência:
as colunas do detalhamento se ligam pela identidade do DRE.

```
REC.BRUTA    = Σ (ptabela × qt)
DESCONTO     = Σ (ptabela × qt) − Σ (punit × qt)
REC.LÍQUIDA  = Σ (punit × qt) − devolução
```

A 9815 subtraía o ST de `ptabela` **e** de `punit`. Tirar só do primeiro inflaria o
`DESCONTO` pelo ST e deixaria a líquida curta pelo mesmo valor — duas colunas erradas no
lugar de uma certa. **A prova de que o ST estava nos dois** é que `ABAT./DESC.` era a única
das quatro linhas que já batia ao centavo antes da correção: ele é a diferença entre as
duas colunas, e o ST se cancelava ali.

A diferença contra a exportação da 9815 fecha inteira:

| | |
|---|---:|
| Nossa `REC.LÍQUIDA` | 49.834.919,58 |
| `REC.LIQUIDA` da 9815 | 46.160.270,74 |
| **Diferença** | **3.674.648,84** |
| menos a linha `(-) ST` | −3.556.322,88 |
| menos a devolução fora do critério da apuração | −114.355,98 |
| **Sobra** | **3.969,98** |

Os últimos dígitos oscilam entre execuções porque os dois retratos são de momentos
diferentes — ver a armadilha 2.

> **Correção de 02/09/2026 — a sobra não é o FECP.** Esta seção dizia, quando foi escrita
> em 01/09, que os 3.969,98 eram o FECP, "exatamente o valor que a dc1 previu". A
> [dc10](./validacao/dc10_o_que_sobra_alem_do_st.sql) mediu os componentes e **o FECP das
> vendas é 96.380,76**, não 3.969,98. O número está certo; a atribuição estava errada.
>
> Os 3.969,98 são a soma de **três** termos que quase se cancelam:
>
> | | |
> |---|---:|
> | ST das devoluções (`Sd`) | 97.274,04 |
> | FECP das devoluções (`Fd`) | 3.076,70 |
> | menos o FECP das vendas (`F`) | −96.380,76 |
> | **Sobra** | **3.969,98** |
>
> A dc1 previu `FECP = −3.969,98` e o resultado foi lido como confirmação. Ela nunca
> devolveria esse valor: a coluna que ela calcula é `Σ fecp·qt` das vendas. **A previsão
> registrada acertou o número e errou o nome, e ninguém conferiu qual dos dois a coluna
> media** — é o modo de falha que a previsão registrada existe para evitar, acontecendo
> dentro dela mesma.

### As cinco colunas conferidas — 02/09/2026

A [dc6](./validacao/dc6_ponta_a_ponta.mjs) percorre só as linhas que abrem duplo clique, e
`ABAT./DESC.` e `CMV LIQ.` não abrem. **As colunas `DESCONTO` e `CUSTO Liq` do modal
ficaram sem conferência** desde a dc2, que foi medida por SQL direto antes de várias
mudanças. A [dc9](./validacao/dc9_colunas_da_receita.mjs) fechou o buraco:

| Coluna | Linha do DRE | Valor |
|---|---|---:|
| `REC.BRUTA` | `(+) RECEITA BRUTA` | 55.754.350,05 |
| `DESCONTO` | `(-) ABAT./DESC.` | 4.663.263,35 |
| `DEVOLUÇÃO` | `(-) DEVOLUCAO` | 1.256.167,12 |
| `REC.LÍQUIDA` | `(=) RECEITAS LIQUIDAS` | 49.834.919,58 |
| `CUSTO Liq` | `(=) CMV LIQ.` | 37.039.936,01 |

Cinco de cinco, e a identidade `bruta − desconto − devolução = líquida` fecha nos dois
lados. Que fechariam "por construção", uma vez que as outras três fechavam, era o
raciocínio que dispensava a medição — e é o tipo de raciocínio que já falhou três vezes
neste levantamento.

### O detalhamento da receita não custa dois minutos sempre

Na dc9 a receita por cliente respondeu em **8,2 s**, contra os 116,9 s medidos em
01/09/2026. A diferença é o cache do Oracle: a apuração acabara de varrer as mesmas notas,
e o detalhamento as encontrou quentes.

Isso muda o tamanho do problema. Os 116,9 s foram medidos **a frio**, sem apuração antes; no
uso real o duplo clique vem sempre depois de uma apuração do mesmo período, que é o caso
quente. A otimização continua valendo a pena, mas não é o que separa a tela de ser usável.

### A armadilha 4 em detalhe: a coluna de notas veio zerada, e não era o SQL

Gabriel abriu o duplo clique de `(-) DEVOLUCAO` e a coluna `Qt.Nota` mostrava zero em todas
as linhas, contra os valores da 9815 no print ao lado. **A consulta estava certa e o número
estava certo** — o que se perdeu foi o mapeamento.

O Dapper casa coluna com propriedade ignorando maiúsculas, mas **não ignora underscore**. O
alias `QDE_NF` não encontra `QdeNf`, e o resultado não é erro: é o valor default do tipo.
Uma coluna inteira de zeros plausíveis.

O alias virou `QDENF`, e na sequência os 41 aliases do detalhamento foram conferidos um a um
contra as 51 propriedades das entidades — nenhum outro tinha underscore.

Duas consequências de método:

- O arquivo de consultas ganhou um `<remarks>` avisando que alias com underscore não mapeia.
  É a única classe do projeto onde a convenção de nome tem efeito silencioso.
- **Nenhuma das nove conferências pegaria isto.** Todas somam dinheiro, e `QDENF` é
  contagem de notas. Uma coluna acessória zerada passa por qualquer teste que só olhe o
  total — foi o olho de quem conhece a tela antiga que pegou.

### A tela do detalhamento agora tem o desenho da 9815 — 02/09/2026

Não é divergência de valor: as duas telas mostram o mesmo dinheiro. É a última diferença
**visível** entre elas, e fica registrada porque é o que atrapalhava a conferência lado a
lado. Motivada por `RECEITAS FINANCEIRAS`, onde os valores fechavam exatos — 6.276
lançamentos, 445.891,19 — e ainda assim as telas pareciam contar coisas diferentes.

| O que mudou | Como era | Como ficou |
|---|---|---|
| Colunas | 12, na ordem que fazia sentido do zero | **25, na ordem da 9815**, de `Rec.Num.` a `Cod. Func. Reclass.` |
| Estrutura | lista plana | árvore `Centro Custo Princ` → `Conta`, com subtotal por conta |
| Ordem | por data | contas em ordem **alfabética**, lançamentos por **valor decrescente** |
| `%PART` | três casas | **duas**, como a rotina |

A 9815 mostra 26 colunas; a primeira é `Rank`, a coluna de recuo da árvore, que aqui virou a
indentação das linhas de grupo.

**Por que copiar uma ordem que não é a melhor:** quem confere as duas telas percorre coluna
por coluna. Reordenar "para melhorar" transforma cada conferência em caça ao campo — e a
conferência é o que este documento inteiro existe para permitir.

A ordenação vem pronta do banco (`ORDER BY CODCCPRINC, CONTA, VPAGO DESC`) e o front só
quebra a lista onde a chave muda, sem reordenar. Ordenar de novo na tela criaria uma segunda
fonte de verdade sobre a ordem, e as duas sairiam de sincronia na primeira vez que o SQL
mudasse.

**O que continua diferente na tela:** a contagem de lançamentos, pelo motivo da
[§4](#consequência-a-lista-de-lançamentos-ficou-maior-que-a-da-9815) — os estornos entram
aqui e não entram lá. Somam zero, mas aparecem.

### Por que `LUCRO BRUTO − ST` não fecha — 02/09/2026

Pergunta do Gabriel. Tirando do nosso `LUCRO BRUTO` o ST que aparece na tela, não se chega
ao que o detalhamento da 9815 mostrava: sobram alguns milhares.

**Sobram porque o ST não é o único item, e o que falta é tudo devolução.** Medido pela
[dc10](./validacao/dc10_o_que_sobra_alem_do_st.sql):

| | |
|---|---:|
| linha `(-) ST` do DRE | 3.556.322,88 |
| devolução a mais na 9815 — 2 notas fora do critério da apuração | +114.355,98 |
| o CMV dessas mesmas notas | −74.746,10 |
| o ST e o FECP das devoluções, que a 9815 não tira do CMV delas | −100.350,74 |
| **`LUCRO BRUTO` nosso − o do detalhamento da 9815** | **3.495.582,02** |

Quem tira só a linha `(-) ST` para 60.740,86 antes da conta.

**A hipótese que eu tinha era outra, e foi refutada.** O SQL do duplo clique da 9815 escreve
o CMV como `decode(custofin, 0, custofinest, custofin − st)` — no ramo em que `custofin` é
zero ela usa o custo estimado **puro**, sem tirar o ST que tirou da receita. Parecia o
segundo item. A dc10 mediu: **nenhum** dos 387.480 itens do período tem `custofin = 0`. O
ramo errado nunca é executado. Continua sendo defeito latente do SQL dela, e não explica um
centavo desta diferença.

**O que valida o modelo** são dois números que ele reproduz sem ter sido ajustado para
nenhum dos dois:

| | |
|---|---:|
| linha `(-) ST` montada dos componentes, `(S+F) − (Sd+Fd)` | 3.556.322,880278 |
| a mesma linha, exportada da 9815 | 3.556.322,88 |
| diferença da `REC.LÍQUIDA` pela álgebra, `S + (DEV' − DEV)` | 3.674.648,841134 |
| a mesma diferença, medida em 01/09 | 3.674.648,84 |

**E de novo o ponto da §4:** nada disso diz que a nossa tela erra. O `LUCRO BRUTO` do nosso
DRE é igual ao do DRE da 9815 — 2.952 células conferidas. Quem discorda da linha é o
detalhamento da própria 9815.

### Os dois números chamados ST — 02/09/2026

Pergunta do Gabriel ao ler a seção acima, e é a raiz de toda a confusão desta semana:
*"o que fez a nossa aplicação chegar no valor bruto certo foi o FECP e o ST?"*

**Não. A aplicação não somou ST nem FECP em lugar nenhum — ela parou de subtrair.** E o
FECP não participa da receita em canto nenhum.

Na `RECEITA BRUTA` a diferença é o ST sozinho:

| | |
|---|---:|
| `REC.BRUTA` do detalhamento da 9815 — `Σ (ptabela − st) · qt` | 52.193.509,49 |
| `RECEITA BRUTA` da linha do DRE — `Σ ptabela · qt` | 55.753.802,35 |
| **Diferença** | **3.560.292,86** |
| `Σ st · qt`, medido pela dc10 | 3.560.292,861134 |

**O que confunde é que existem dois números com o nome "ST", e eles não são iguais:**

| | |
|---:|---:|
| o ST que a 9815 subtraía da receita — `Σ st·qt` | 3.560.292,86 |
| a linha `(-) ST` que aparece na tela — `(ST+FECP das vendas) − (ST+FECP das devoluções)` | 3.556.322,88 |
| **diferença** | **3.969,98** |

Qualquer conta feita com o ST **da tela** para desfazer a subtração erra em 3.969,98 já no
primeiro passo. Não é arredondamento nem base viva: a linha da tela carrega o FECP dentro e
ainda desconta o ST das devoluções, e o valor que saiu da receita não faz nem uma coisa nem
outra. **É o mesmo 3.969,98 que foi registrado como "o FECP" em 01/09** — o número aparece
nas duas contas porque é a mesma expressão, `Sd + Fd − F`, chegando por dois caminhos.

### O detalhamento da 9815 tinha três defeitos, não um

Consolidando o que foi medido entre 01 e 02/09. A `RECEITA BRUTA` sente só o primeiro; o
`LUCRO BRUTO`, que é receita menos CMV, sente os três:

| Onde | O que a 9815 fazia | O que a web faz |
|---|---|---|
| Receita — `ptabela` e `punit` | subtraía o `st` | não subtrai |
| CMV | `custofin − st`, **sem o FECP** | `custofin − st − fecp`, como a apuração |
| Devolução | outro conjunto de notas (`mostra_dre`, sem `PCPEDC` nem `PCPRODUT`) | o critério da apuração |

**O critério das três correções não foi contábil.** Não julgamos se descontar ST ou FECP é
o certo — copiamos literalmente as fórmulas da apuração, porque a regra é o detalhamento
fechar com a linha que ele detalha. A pergunta contábil continua em aberto e está registrada
em [§4 · O que continua sem resposta](#o-que-continua-sem-resposta).

### As três informativas decompostas, e o CMV que se mexeu — 03/09/2026

A consulta de faturamento passou a devolver as parcelas de ST, PIS e COFINS separadas,
para as três linhas informativas abrirem detalhamento. Medido pela
[dc11](./validacao/dc11_composicao_das_calculadas.mjs), cenário de agosto/2026, caixa,
filiais 7/12/25:

| Linha | (imposto + FECP) das vendas | menos o das devoluções | = a linha |
|---|---:|---:|---:|
| `(-) ST` | 1.538.087,47 | 100.350,74 | **1.437.736,73** |
| `(-) PIS` | 108.843,56 | 0,00 | **108.843,56** |
| `(-) COFINS` | 501.339,89 | 0,00 | **501.339,89** |

**As três fecham**, e as 16 conferências de composição passaram sem uma falha.

**PIS e COFINS não têm parcela de devolução, e isso é dado, não defeito.** A previsão da
dc11 dizia para desconfiar de coluna zerada — foi assim que a contagem de notas apareceu em
branco em 02/09. Mas aqui há prova no próprio resultado: `PISLIQ` é calculado pela
expressão **antiga**, `sum(VLPIS) − sum(VLPIS_DEV)`, e veio idêntico ao `PISVENDAS` novo.
Duas colunas independentes, uma anterior à mudança, concordando que a parcela de devolução
é zero. A consulta do bloco de devoluções calcula PIS de verdade — não é um `0` fixo —, e
ainda assim soma zero: os campos de origem não são preenchidos em nota de entrada.

O ST, que passa exatamente pelo mesmo mecanismo, voltou com 100.350,74 — o mesmo valor que
a dc10 mediu como `Sd + Fd` em 02/09. Terceira medição independente do número.

#### O `CMV LIQ.` mudou 2,1 milhões entre 02 e 03/09, e ainda não está explicado

Comparando o cabeçalho de hoje com o que a dc9 registrou ontem, no mesmo cenário:

| Linha | 02/09 | 03/09 | |
|---|---:|---:|---|
| `(+) RECEITA BRUTA` | 55.754.350,05 | 55.754.350,05 | idêntico |
| `(-) ABAT./DESC.` | 4.663.263,35 | 4.663.263,35 | idêntico |
| `(-) DEVOLUCAO` | 1.256.167,12 | 1.256.167,12 | idêntico |
| `(=) RECEITAS LIQUIDAS` | 49.834.919,58 | 49.834.919,58 | idêntico |
| `(=) CMV LIQ.` | 37.039.936,01 | **39.158.522,17** | **+2.118.586,16** |

**Quatro linhas idênticas ao centavo e uma que anda 2,1 milhões não é a base viva se
mexendo** — a armadilha 2 moveria todas. É uma diferença de uma coluna só.

A hipótese é recálculo de custo no Winthor: `custofin` e `custofinest` são recalculados
pela operação, e um recálculo sobre agosto moveria o CMV sem tocar em receita. Seria
benigno. **Mas é hipótese, não medida.**

**Respondido em 03/09/2026: é dado.** A dc6 corrigida fechou **159/159**, e o CMV
está entre eles — linha −39.158.522,17, detalhamento −39.158.522,17.

O que torna isso conclusivo é que os dois lados vêm de consultas **diferentes**: o
cabeçalho lê `FaturamentoPorMes`, que foi a consulta alterada; o detalhamento lê
`ReceitaPorCliente`, que não foi tocada. Se as seis colunas novas tivessem corrompido a
primeira, a segunda continuaria nos 37,04 milhões e a comparação acusaria. As duas
concordam no valor novo, então o valor novo é o que a base devolve hoje.

Sobra a causa da mudança no dado, que é da operação e não do projeto: `custofin` e
`custofinest` são recalculados pelo Winthor, e um recálculo sobre agosto move o CMV sem
tocar em receita — que é exatamente o retrato observado.

**Fica o método:** quando uma linha se mexe sozinha, a pergunta certa é se as consultas
independentes que a calculam ainda concordam entre si. Se concordam, mudou o dado; se
discordam, mudou o código.

#### A dc6 não sabia ler a tela nova

Na primeira execução depois da mudança, `ABAT./DESC.` e `CMV LIQ.` apareceram como falha de
60 e 94 milhões. Não era a tela: a dc6 escolhia a coluna do detalhamento pelo nome da linha
e mandava tudo que não contivesse "LIQUIDA" para `receitaBruta`. Com quatro linhas abrindo a
mesma tela em vez de duas, ela passou a comparar a receita bruta contra o desconto.

Corrigido: `ABAT` lê `desconto` e `CMV` lê `custoLiq`, ambos com o sinal invertido, porque
são deduções — a linha do DRE mostra negativo e a coluna soma positivo.

**A conferência envelheceu junto com o código que ela confere**, e a falha apareceu como
defeito do produto. Vale para as outras: cada tela nova que reaproveita uma consulta
existente é uma chance de a dc6 comparar a coluna errada.

### ST, PIS e COFINS ganham detalhamento próprio — 03/09/2026

As três informativas passaram a abrir uma tela com **consulta própria**, quebrada por
produto, no mesmo formato da devolução por motivo: eixo, contagem de notas, valor e
participação. Medido pela dc6:

| Linha | Valor | Produtos |
|---|---:|---:|
| `(-) ST` | −1.437.736,73 | 3.313 |
| `(-) PIS` | −108.843,56 | 4.356 |
| `(-) COFINS` | −501.339,89 | 4.356 |

**162/162 fecham ao centavo**, e a contagem traz um sinal interno que ninguém programou:
PIS e COFINS pegam exatamente os mesmos 4.356 produtos — incidem em quase tudo —, e o ST
pega 1.043 a menos, porque só produto com substituição tributária tem ST e o
`HAVING <> 0` derruba os demais.

O eixo é o **produto** porque ST é imposto de item, nasce da classificação fiscal da
mercadoria, e é nesse eixo que a pergunta "por que subiu" tem resposta. Decisão do Gabriel
em 03/09/2026, entre produto, cliente, nota e fornecedor.

#### O caminho errado que veio antes, e por que era errado

A primeira tentativa acrescentou seis colunas à consulta de **apuração** e mostrou a conta
`vendas − devoluções` como "composição". Fechava, foi validada, e mesmo assim estava errada
em duas frentes:

- **Mostrava a fórmula da linha, não o detalhamento dela.** Responde "que contas somam neste
  número" quando a pergunta é "que notas, que produtos, que clientes formam este número".
- **Engordava a consulta mais sensível do projeto para servir uma tela de detalhe**, contra
  o padrão que já existia, em que cada detalhamento tem consulta própria.

Revertido. Ficou só a composição dos **cinco totalizadores**, onde ela é a resposta certa:
`LUCRO BRUTO` é `RECEITAS LIQUIDAS + CMV LIQ.` e não existe consulta possível para isso —
o valor é aritmética sobre linhas que já estão na resposta.

**A lição não é sobre SQL.** Uma implementação que passa em todas as conferências ainda pode
responder à pergunta errada; nenhuma das nove validações deste projeto detectaria isso,
porque todas conferem número, e o número estava certo.

#### `ORA-00935` sem um `SUM` dentro de outro

Na primeira execução, as três linhas voltaram com *"função de grupo aninhada muito
profundamente"* — numa consulta onde não havia `SUM(SUM(...))` em lugar nenhum do texto.

O alias de saída se chamava igual à coluna da subconsulta: com `SUM(VENDAS) AS VENDAS`, o
`ORDER BY SUM(VENDAS - DEVOLUCOES)` faz o Oracle resolver `VENDAS` como o **alias**, e a
expressão vira `SUM(SUM(VENDAS) - SUM(DEVOLUCOES))`. A mensagem manda procurar no lugar
errado.

Registrado em [CONVENCOES_ORACLE.md](../../plataforma/CONVENCOES_ORACLE.md), com a convenção adotada: colunas
de subconsulta agregada terminam em `ITEM`.

---
