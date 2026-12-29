# 9815 — Rentabilidade · Divergências entre a web e a rotina Delphi

Toda diferença entre o que a web mostra e o que a aba 2.3-Rentabilidade da 9815 mostra está aqui:
medida, explicada e com a decisão do Gabriel. **O que não estiver aqui é defeito, não escolha.**
O princípio é o mesmo da [DRE](../9815-dre-gerencial/DIVERGENCIAS.md): a web reproduz a rotina,
inclusive nos pontos que parecem defeito.

## Índice

| # | Divergência | Tamanho | Situação |
|---|---|---|---|
| [1](#1-sem-o-modo-período-off) | A web não tem o botão Tempo Real / Período OFF: apura sempre em Tempo Real | nenhum número: o modo OFF da rotina não apura | **decidida** em 17/12/2026 |
| [2](#2-só-as-filiais-do-banco-local) | Só as filiais do banco local, sem dblink, como na DRE | as filiais 1, 13, 16, 17, 18 e 22 não aparecem | **decidida** em 17/12/2026 |
| [3](#3-resultado-limitado-às-filiais-liberadas-ao-usuário) | No RESULTADO, a nota de outra filial só entra se o usuário tiver acesso à filial da nota | nenhum para quem tem acesso a todas as filiais; para acesso restrito, só as notas de filial bloqueada (novembro, filiais 7 e 12: uma nota, R$ 77,43) | **decidida** em 21/12/2026 |
| [4](#4-mostra-cli-esp-apenas-filtra-também-a-devolução) | Com Mostra cli. esp. = APENAS, a devolução também fica só com os clientes especiais | na filial 7, em novembro, sai da grade a devolução de R$ 961.455,64 dos outros clientes; fica só a dos clientes especiais (não medida) | **decidida** em 21/12/2026 |
| [5](#5-comparativa-com-as-mesmas-contas-da-linear) | Na COMPARATIVA, Lucro Bruto, %LB e %MKP descontam o ST como na LINEAR, e a % Part Receita Liq. é dentro de cada período | filial 7, novembro: LB 7.414.377,11 na web contra 11.191.131,11 na 9815 (−3.776.754,00, o ST líquido); % Part de cada mês soma 100% na web, contra 52,98% + 47,02% na 9815 | **decidida** em 21/12/2026 |
| [6](#6-comparativa-por-ano-com-o-ano-final-inteiro) | Na COMPARATIVA por ANO, o 2º período vai de 01/01 a 31/12 do ano final, e não de 01/12 a 31/12 | filial 7, 2025 × 2026: a banda "2026" da 9815 tem RB 27.472.774,32, só dezembro; na web, o ano inteiro | **decidida** em 21/12/2026 |
| [7](#7-pedidos-que-a-9815-não-apura-são-recusados-antes-de-consultar) | Pedidos que a 9815 não apura são recusados antes de consultar, com a razão em português | nenhum número: na rotina o pedido termina em erro do Oracle | **aprovada** com a especificação em 21/12/2026; o caso do SÓ DEVOLUÇÃO, confirmado em 23/12/2026 |
| [8](#8-comparativa-com-datas-livres-variação-e-total) | A COMPARATIVA compara dois períodos de datas livres, com variação, total e gráfico, e cada período tem o seu %Despesas | nas métricas, nenhum além do nº 5; no %Despesas, a 9815 mostrou o de novembro (33,516) para outubro e novembro juntos | **decidida** em 23/12/2026 |
| [9](#9-colunas-calculadas-com-total-e-sem-erro-na-divisão-por-zero) | As colunas calculadas ("Col Calculada") aceitam contagem dentro da conta, têm total no rodapé e mostram "—" na divisão por zero; a conta com custo não aparece sem o acesso 15 | nenhum nas contagens e nas contas que a 9815 consegue apurar | **decidida** em 28/12/2026 |
| [10](#10-cbs-e-ibs-descontados-da-receita-líquida) | A CBS e o IBS saem da Receita Líquida e do Lucro Bruto, como o ST, e ganham as colunas "CBS Líq." e "IBS Líq.", nas duas bases | Época, filial 7, novembro/2026: −290.719,01 na Receita Líquida (−0,9%) e no Lucro Bruto (−3,9%). Minas Rural, filial 10: −3.343,96 (−0,5% e −1,6%) | **decidida** e medida em 28/12/2026; no Minas Rural, em 29/12/2026 |

---

## 1. Sem o modo Período OFF

**Medida:** no [R17](MEDICOES.md#r17--tempo-real-desligado), com o Tempo Real desligado, a rotina
falha com `ORA-00904: "VLCOFINS_DEV": invalid identifier`. Os blocos OFF não projetam ST, PIS e
COFINS, mas o agregador soma essas colunas (levantamento §10.1). Não existe número OFF a reproduzir.

**Decisão do Gabriel, em 17/12/2026:** "pode deixar só o Tempo Real na web". A tela web não tem o
botão On/Off nem o rótulo "Período OFF". Tudo o que só existe no OFF (`tab_ger_fato_*`,
`tab_est_ger`, a variação OFF do filtro de cliente especial) fica fora do escopo. O que só existe no
Tempo Real fica sempre disponível: CFOP, %ICMS e Tributação. O Carregamento (`ckRentCarreg`) não
está na web: na 9815 a caixa DET. CARREGAMENTO só aparece, ao lado do 29, depois de marcar o FCont ([R08](MEDICOES.md#r08--fcont-marcado)).

---

## 2. Só as filiais do banco local

**Medida:** em 17/12/2026, o `empresa.dblepcti` pôs em outra base, por database link, as filiais
22 (GB), 13 (MRURAL), 16, 17 e 18 (SUP) e 1 (VALE). A rotina apura essas filiais lendo
`PC*@<dblink>`, num bloco por filial ligado por `union all`. O banco da web não tem o movimento
delas (levantamento §9).

**Decisão do Gabriel, em 17/12/2026:** "pode seguir sem dblink, igual a DRE". A lista de filiais é a
mesma da DRE web (`AND F.DBLEPCTI IS NULL`, em `DreGerencialQueries.cs`, desde 31/08/2026), cruzada com as filiais da
sessão. Filial da sessão que esse cadastro exclui (as de dblink e as 20, 31 e 91) não aparece na
tela, nem só com o código, e fica no log da API.
Com isso saem do escopo o caminho com vários dblinks e os dois defeitos que só aparecem nele:
o cursor de dblink errado no %Desp e no estoque (§10.2) e o `NFS.CONDVENDA` sem alias (§10.5).

---

## 3. RESULTADO limitado às filiais liberadas ao usuário

**Medida:** no [R06](MEDICOES.md#r06--resultado-filiais-7-e-12), o tipo de análise RESULTADO troca a
filial da nota pela do RCA **no filtro também**: sai `RCA.CODFILIAL IN (...)` e nenhum filtro por
`NFS.CODFILIAL` ou `NFE.CODFILIAL`. Entra nota de qualquer filial, inclusive de filial não marcada e
não liberada ao usuário. Em novembro de 2026, com as filiais 7 e 12, foi **uma** nota: a devolução
95673, da filial 27, do RCA 35 (filial 7), com R$ 77,43 de devolução e R$ 59,68 de CMV dev.
(conferida por consulta em 21/12/2026). Na 9815 o número não depende do usuário.

**Decisão do Gabriel, em 21/12/2026:** opção C — a web mantém o filtro pela filial do RCA (as
filiais marcadas, como na 9815) e **acrescenta** o filtro da filial da nota pelas filiais
**liberadas ao usuário** (as mesmas da trava de acesso da API), nos blocos de venda e de devolução.

- Usuário com acesso a todas as filiais envolvidas: **mesmo número da 9815**, nota cruzada incluída.
- Usuário com acesso restrito: deixa de ver as notas emitidas em filial que ele não pode ver. A
  diferença é intencional, por segurança, e **depende do usuário**.
- **Homologação:** comparar com a 9815 usando um usuário com acesso a todas as filiais. Com usuário
  restrito, diferença nas notas cruzadas é esta divergência, não defeito.
- Os outros tipos de análise já filtram pela filial da nota e não mudam.

---

## 4. Mostra cli. esp. APENAS filtra também a devolução

**Medida:** no [R11](MEDICOES.md#r11--mostra-cli-esp--apenas), o APENAS troca o filtro da venda para
`CLI.CodCliPrinc in (cliente_especial ... mostra_dre = N)`, mas a devolução continua com
`nvl(esp.mostra_dre,S) = S` — traz a devolução de **todos os outros** clientes. Com os dados de
novembro (filial 7), a venda veio vazia e a grade ficou igual ao SÓ DEVOLUÇÃO (R05): devolução
961.455,64, receita líquida −860.024,05. O resultado não representa os clientes especiais nem a
empresa (levantamento §10.8).

**Decisão do Gabriel, em 21/12/2026:** no APENAS, a web aplica à devolução o mesmo filtro de cliente
especial da venda (só os clientes principais de `cliente_especial` com `mostra_dre = N` da filial).
Esse filtro entra **no lugar** da linha `nvl(esp.mostra_dre,'S') = 'S'` da devolução, e não além dela:
o `esp` da devolução casa todo cliente
cujo principal é especial, então a linha antiga tiraria justamente os clientes que o filtro novo escolhe (com uma só
filial, a devolução do APENAS sairia vazia; no RESULTADO, que não filtra a filial da nota, só poderiam
sobrar as notas de outra filial).
O **SIM** e o **NÃO** ficam como na 9815, porque neles a devolução já é coerente.

- **Homologação:** com APENAS, a web **não** bate com a 9815 na devolução: a 9815 mostra a devolução
  dos outros clientes; a web, só a dos clientes especiais.
- A exceção dos tipos 5 e 10 que o NÃO tem não existe no APENAS, nem na 9815 nem na web.

## 5. Comparativa com as mesmas contas da linear

**Medida:** no [R51](MEDICOES.md#r51--comparativa-por-mês-outubro-e-novembro2026-agrupado-por-rca)
(filial 7, outubro E novembro/2026, por RCA), a comparativa monta as métricas com fórmulas
próprias, diferentes das da apuração LINEAR da mesma aba:

- **Lucro Bruto sem ST:** `(RB − Dev − Desc) − CMV + CMV dev`, sem `− VLST_LIQ` (572 de 572
  células). Em novembro, **11.191.131,11** na comparativa contra **7.414.377,11** na linear (R01) — a
  diferença é o ST líquido, 3.776.754,00. Ex.: RCA 42 em novembro, 35.802,38 contra 25.195,76.
- **%LB** sem ST, e **%MKP** sem ST, PIS e COFINS. A **Receita Líquida** continua descontando o ST,
  então na comparativa `RL − CMV líq.` não dá o Lucro Bruto mostrado.
- **% Part Receita Liq.** dividida pela receita líquida **dos dois períodos juntos**: outubro somou
  52,98% e novembro 47,02%.

O mesmo RCA, no mesmo mês, mostrava dois lucros brutos na mesma aba, conforme o tipo de pesquisa.
O Col Calculada não muda isso: só acrescenta colunas, e o ST líquido nem é campo da fórmula
([R00d](MEDICOES.md#r00d--janela-do-col-calculada-sem-gravar-nada)).

**Decisão do Gabriel, em 21/12/2026:** alinhar a comparativa com a linear.

- **Lucro Bruto** = Receita Líquida − CMV líq. (com o ST descontado), **%LB** e **%MKP** com as
  fórmulas da linear (o %MKP também tira PIS e COFINS, e o %LB tem a faixa de 0,0099 da linear).
- **% Part Receita Liq.** calculada **dentro de cada período**: cada mês soma 100%.
- As demais métricas da comparativa (RB, desconto, devolução, quantidades, RL, CMV, CMV dev., CMV
  líq., prazo, bonificação, peso) ficam como na 9815 — e já batem com a linear (novembro do R51 =
  R01 nos 275 RCAs).

**Homologação:** na comparativa, a web **não** bate com a 9815 em Lucro Bruto, %LB, %MKP e % Part
Receita Liq.; bate com a apuração LINEAR do mesmo período. Conferir cada mês da comparativa contra
a linear daquele mês, não contra a comparativa da 9815.

## 6. Comparativa por ano com o ano final inteiro

**Medida:** no [R54](MEDICOES.md#r54--comparativa-por-ano-2025-e-2026) (filial 7, 2025 E 2026, por
RCA), a 9815 monta o 1º período de 01/01/2025 a 31/12/2025 e o 2º de **01/12/2026** a 31/12/2026.
A banda "2026" é só o dezembro: RB 27.472.774,32 contra 511.192.519,68 de 2025, e a % Part RL sai
94,75 × 5,25. A devolução da banda bate ao centavo com o dezembro derivado do R53 (789.366,48).
O levantamento já apontava o defeito (LEVANTAMENTO_FONTE §10 nº 10).

**Decisão do Gabriel, em 21/12/2026:** na web, o 2º período da comparativa por ano é o **ano final
inteiro**, de 01/01 a 31/12. O 1º período continua de 01/01 a 31/12 do ano inicial.

**Homologação:** na comparativa por ano, a banda do ano final **não** bate com a 9815. Conferir cada
ano contra uma apuração LINEAR de 01/01 a 31/12 daquele ano (com as fórmulas do nº 5).

## 7. Pedidos que a 9815 não apura são recusados antes de consultar

É diferença de forma, não de número: nos três casos a rotina monta um SQL que o Oracle rejeita e
mostra o erro técnico — medido só no R43; nos outros dois é leitura do fonte. A web não manda a
consulta e diz a razão em português.

| Pedido | Na 9815 | Medida |
|---|---|---|
| VENDA + agrupar por CFOP, %ICMS ou Tributação | `ORA-01789` | [R43](MEDICOES.md#r43--venda-agrupada-por-cfop), com CFOP; %ICMS e Tributação não testados (LEVANTAMENTO_FONTE §10 nº 17) |
| RESULTADO + deduzir NÃO, com o estoque na grade | falta um `union all` | LEVANTAMENTO_FONTE §10 nº 3, lido no fonte; não medido |
| SÓ DEVOLUÇÃO + deduzir NÃO | não sobra ramo nenhum no `FROM` | lido no fonte; não medido |

**Decisão:** os dois primeiros estão na [ESPECIFICACAO §3.6](ESPECIFICACAO.md#36-combinações-que-a-9815-não-apura),
aprovada em 21/12/2026. O terceiro foi decidido na implementação, pelo mesmo critério, e o Gabriel
confirmou a recusa em 23/12/2026.

## 8. Comparativa com datas livres, variação e total

A 9815 compara dois meses, bimestres, trimestres, semestres ou anos, escolhidos em combos
([R51](MEDICOES.md#r51--comparativa-por-mês-outubro-e-novembro2026-agrupado-por-rca) a
[R54](MEDICOES.md#r54--comparativa-por-ano-2025-e-2026)). A web compara dois períodos quaisquer, que
podem ter dias em comum e durações diferentes.

| O que muda | Na 9815 | Na web | Tipo |
|---|---|---|---|
| Período | combos de mês a ano | duas datas livres por período, com atalhos | a pedido |
| Variação | não tem | uma coluna por métrica: em %, ou em pontos percentuais nas colunas de percentual | a pedido |
| %Despesas | o das datas que sobraram da apuração linear anterior (R51: 33,516, o de novembro, para os dois meses) | o de cada período | número |
| Linha de total | não tem | tem, com as contas da linear em cada período | acréscimo |
| Gráfico | não tem | duas colunas por item, com um agrupamento só | acréscimo |
| Agrupar por Data, Número do pedido ou Número da NF | aceita | recusa: quase nada se repete nos dois períodos, e cada linha teria um lado só | restrição |
| Colunas | uma banda por período, com as métricas escolhidas numa janela antes de apurar | um grupo por métrica, com os dois períodos lado a lado; as métricas se escolhem depois, sem nova consulta | forma |
| Ordem das linhas | código | Receita Líq. do período principal, da maior para a menor | forma |

**Decisão do Gabriel, em 23/12/2026**, com a [ESPECIFICACAO_COMPARATIVO.md](ESPECIFICACAO_COMPARATIVO.md).
As métricas seguem o nº 5, e a comparação de anos do nº 6 sai certa por construção: o período é o que a
pessoa informou.

**Homologação:** cada período da web é conferido, célula a célula e no total, contra a apuração LINEAR
dele. Contra a comparativa da 9815 conferem 14 das 18 métricas; LB, %LB, %MKP e % Part divergem pelo
nº 5. O script é o [rt27](validacao/rt27_comparativo_contra_linear_e_9815.mjs). **Conferido em 29/12/2026**, na filial 7, com
a CBS e o IBS desligados (nº 10):

| Comparação | Contra a linear | Contra a 9815 |
|---|---|---|
| novembro × outubro, por RCA | iguais: 275 e 273 linhas | iguais ao R51: 286 RCAs em cada mês |
| novembro × outubro, por Produto | iguais: 5.508 e 5.537 linhas, com o estoque | não há exportação |
| 3º × 2º trimestre, por RCA | não apurada | 3º trimestre igual ao R53 |

A exportação do R53 tem 326 RCAs, e 29 deles só venderam no 4º trimestre: vêm zerados na banda do 3º e não precisam existir na
web. O 2º trimestre não tem referência na 9815.

## 9. Colunas calculadas com total e sem erro na divisão por zero

A web lê as fórmulas do "Col Calculada" na mesma `TAB_GER_FORMULA` da 9815, por usuário
([R56](MEDICOES.md#r56--col-calculada-contagem-de-clientes-e-rl--cmv-líq)). As contagens e as contas dão
o número dela, inclusive nos dois pontos que estranham: Clientes conta quem só devolveu, e Mix conta o
produto que só tem estoque.

| O que muda | Na 9815 | Na web | Tipo |
|---|---|---|---|
| Contagem dentro de uma conta (Receita Líq. ÷ Clientes) | não consegue apurar | apura. A fórmula é gravada com `CODROTINA = -9815`, que a 9815 não lê, e a janela a marca "só na web" | acréscimo |
| Divisão por zero numa linha | derruba a apuração inteira (`ORA-01476`) | "—" na linha; célula vazia no Excel | número |
| Total das contas no rodapé | vazio | a conta refeita com os totais das colunas. A contagem, e a conta que a usa, continuam sem total: distintos não se somam | acréscimo |
| Conta com CMV ou Lucro Bruto, para quem não tem o acesso 15 | aparece, e revela o custo | não aparece; a janela diz qual coluna falta | restrição |
| Coluna que ficou com o nome "NOVOCAMPO" | mostra "NOVOCAMPO" | mostra a própria conta; o nome gravado não muda | forma |
| Excluir | só grava no próximo Adicionar | grava na hora, com confirmação na linha | forma |

**Decisão do Gabriel, em 28/12/2026**, com a
[ESPECIFICACAO_COLUNAS_CALCULADAS.md](ESPECIFICACAO_COLUNAS_CALCULADAS.md).

**Homologação:** em 28/12/2026, no [R63](MEDICOES.md#r63--as-colunas-calculadas-criadas-na-web-lidas-pela-9815),
as colunas criadas na web apuraram na 9815, e Clientes, Mix e Receita Líq. ÷ Peso Br. saíram iguais nas duas telas, nos
275 RCAs. A coluna "só na web" não aparece lá, nem na grade nem na janela. A divisão por zero não foi exercitada na 9815.

---

## 10. CBS e IBS descontados da Receita Líquida

A 9815 desconta o ST da Receita Líquida e não conhece a CBS nem o IBS, os impostos da reforma tributária. A
web desconta os dois do mesmo jeito, e mostra cada um numa coluna ao lado do ST:

| | Conta na web |
|---|---|
| **CBS Líq.** e **IBS Líq.** | o imposto das vendas menos o das devoluções |
| **Receita Líq.** | Receita Bruta − Abat./Desc. − Devolução − ST Liq. **− CBS Líq. − IBS Líq.** |
| **Lucro Bruto** | Receita Líq. − CMV Liq. |

**Mudam junto**, porque são conta sobre essas duas: % P. RL, % LB, % MKP, %LB-%DE, Preço unit., Preço caixa, a
ordem das linhas (pela Receita Líq.) e as colunas calculadas que usam Receita Líq., Lucro Bruto ou os percentuais.
**Não mudam** a Receita Bruta, o desconto, a devolução, o ST, o CMV, as quantidades, o estoque, o %Despesas e a DRE.

**De onde vem.** `PCMOV.VLCBS` e `PCMOV.VLIBS`, nas notas; `PCPEDI.VLCBS` e `PCPEDI.VLIBS`, nos pedidos. Os
valores são **por unidade**, como o ST: vão vezes a quantidade. Na devolução a `VLIBS` vem zerada, e o IBS sai de
`VIBSUF` + `VIBSMUN`, as partes do estado e do município, que nas vendas somam a própria `VLIBS`. O desconto vale para qualquer período; nota sem CBS nem
IBS desconta zero.

**Na análise por Venda não há desconto, hoje.** Dos 288.453 itens de pedido de novembro na filial 7, nenhum tem CBS nem IBS
na `PCPEDI`: as duas colunas saem 0,00. A CBS e o IBS das devoluções ficam de fora dessa análise, porque devolvê-los
somaria à receita um imposto que não saiu dela. A tela e a planilha avisam: "Os pedidos ainda não têm CBS nem IBS: só as
notas os descontam." (pedido do Gabriel em 28/12/2026). Por Faturamento, SÓ DEVOLUÇÃO e RESULTADO, que leem as notas, o
desconto acontece.

**Medido em 28/12/2026**, no cenário do [R01](MEDICOES.md) (filial 7, novembro/2026, por RCA), pelo
[rt33](validacao/rt33_cbs_e_ibs_contra_9815.mjs):

| | 9815 | Web | Diferença |
|---|---|---|---|
| CBS Líq. | não tem | 261.647,11 | |
| IBS Líq. | não tem | 29.071,90 | |
| Receita Líq. | 31.396.556,40 | 31.105.837,39 | −290.719,01 |
| Lucro Bruto | 7.414.377,11 | 7.123.658,10 | −290.719,01 |

Devolvidos a CBS e o IBS de cada linha, a Receita Líq. e o Lucro Bruto são os da 9815 nos **275 RCAs** e no total, e as
colunas que não dependem delas não mudaram. A soma direta dos itens da `PCMOV` (vendas, bonificações e devoluções) dá os
mesmos valores, a menos de 1 real.

**No Minas Rural, medido em 29/12/2026**, no cenário do [R59](MEDICOES.md#r59--cenário-base-no-minas-rural-sem-monitor) (filial 10,
novembro/2026, por RCA):

| | 9815 | Web | Diferença |
|---|---|---|---|
| CBS Líq. | não tem | 3.031,88 | |
| IBS Líq. | não tem | 312,08 | |
| Receita Líq. | 705.996,77 | 702.652,81 | −3.343,96 |
| Lucro Bruto | 202.830,42 | 199.486,46 | −3.343,96 |

Devolvidos os dois, os **19 RCAs** e o total são os da 9815, e as outras colunas não mudaram.

**Colunas calculadas.** A conta que usa CBS ou IBS fica "só na web" (`CODROTINA = -9815`): a 9815 não tem as colunas,
e ligada lá a derrubaria. A que usa Receita Líq. continua nas duas telas, com **números diferentes** em cada uma. Quem
soma o ST de volta (`RECEITA_LIQUIDA + VLST_LIQ`, até 70 pessoas) passa a ver a receita sem a CBS e o IBS.

**A chave.** `Bases:<Id>:Regras:DescontaCbsIbs`: ligada nas duas bases. No Minas Rural a `PCMOV` e a
`PCPEDI` têm as colunas, e as notas trazem os dois, por unidade (consulta de 28/12/2026: a mediana da CBS vai de 0,36% a
0,80% do preço, conforme a filial). Os pedidos de lá também não os têm (nenhum dos 35.764 itens de novembro), e o aviso da Venda vale igual. O
Gabriel mandou ligar lá em 29/12/2026, depois do `rt33` (R59). Desligada, o SQL é o da 9815, letra por letra
([rt32](validacao/rt32_cbs_e_ibs.cs) e os golden tests). **Para comparar com a 9815** (`rt14` e `rt27`), a API tem de
subir com ela desligada; os scripts avisam.

**Decisão do Gabriel, em 28/12/2026:** "igual o ST, [deduzido] na receita líquida", "Quero que desconte em 2026 também" e
"Pode manter o desconto também no Lucro Bruto". Sem ele no Lucro Bruto, Receita Líq. − CMV Liq. não daria o Lucro Bruto da
tela, e o % LB subiria por causa do imposto (23,8% contra 23,6% na 9815; com ele, 22,9%).

**Ao comparar 2027 com 2026:** a CBS substitui o PIS e a COFINS, que a 9815 não desconta da Receita Líq. nem do Lucro Bruto,
só do % MKP. Com a alíquota cheia, parte da queda do Lucro Bruto será só do imposto.

**Em aberto:**

1. **Quando os pedidos passarem a ter CBS e IBS.** O aviso some sozinho e a web desconta os dois. Nesse dia, conferir se
   são por unidade e voltar a contar os das devoluções na análise por Venda (`CbsEIbs.Descontar`, `porVenda`).
2. **O preço de 2027.** Em 2026 a CBS e o IBS são de teste (0,9% e 0,1%). Nas primeiras notas de janeiro, conferir se o
   `PUNIT` já vem sem a CBS: se vier, descontá-la seria tirar duas vezes.

---

## Em aberto no Minas Rural

**Acesso à tela (controles 2 e 19 do `PCCONTROI`).** Foram conferidos no fonte Delphi, que é único
para as duas bases (ESPECIFICACAO §5). Falta medir no Minas Rural, onde o executável é de outra
versão ([R59](MEDICOES.md#r59--cenário-base-no-minas-rural-sem-monitor)). Não é divergência de
número.
