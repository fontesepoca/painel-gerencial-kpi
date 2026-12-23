# 9815 — Rentabilidade · Levantamento do fonte

> **Estado:** rascunho de 16/12/2026, **lido do fonte e ainda não medido**. Cada regra cita a
> linha do `UBase.pas`. Uma regra só passa para o levantamento definitivo depois que o cenário
> que a prova (em [ROTEIRO_DE_CENARIOS.md](ROTEIRO_DE_CENARIOS.md)) for rodado — o DRE mostrou
> que o executável em produção nem sempre é o do fonte (`9815-dre-gerencial/DIVERGENCIAS.md`).
>
> **Fonte:** `C:\Users\user\Downloads\ARQUIVOS .PAS\ARQUIVOS .PAS\` — `UBase.pas` (28.750 linhas),
> `LIB.pas`, `UColunasCalculadasRent.pas`. **Não há `.dfm`**: os textos dos combos e os valores
> padrão vieram dos prints da fase 0 (17/12/2026, roteiro §3 "Resultado da fase 0").

**Onde está cada coisa no `UBase.pas`**

| Trecho | Linhas |
|---|---|
| Botão Apurar (`btApurVendFatClick`) | 15001–16758 |
| SQL de venda (`MontaSQLFATGER_VENDA`) | 12562–13350 |
| SQL de faturamento (`MontaSQLFATGER_FATURAMENTO`) | 13415–14220 |
| SQL de devolução (`MontaSQLFATGER_DEVOLUCAO`) | 14221–15000 |
| Colunas do grid linear e comparativo (`Cria_Ajusta_Colunas_FATGER`) | 11925–12560 |
| Tempo Real (`prc_tempo_real_rentab`) | 10010–10029 |
| Datas da comparativa (`PRC_DATAS_COMPARA_RENT`) | 4312–4400 |

O `UDevolucaoPorMotivo` **não** é chamado desta aba; a única chamada é na DRE por Grupo
(`:24614-24638`).

---

## 1. Opções da tela

| Opção | Valores e efeito | Linhas |
|---|---|---|
| **1 - Tipo análise** (`cbTipoAnalise`) | **0 = Faturamento**: `MontaSQLFATGER_FATURAMENTO`. **1 = Vendas**: `MontaSQLFATGER_VENDA`. **2 = Só devolução** (rótulo confirmado na R00a): não chama venda nem faturamento, só devolução (se deduz = 0) e estoque. **3 = Resultado**: a função de faturamento, mas a filial passa a ser `RCA.CODFILIAL` em vez da filial da nota (só no Tempo Real). Padrão 0 | `:16197-16206`, `:13943-13946`, `:14046-14059`, `:14769-14772`, `:14868-14881`, `:26304` |
| | Rótulo da quantidade: "Fat." nos tipos 0 e 3, "Ven." nos outros | `:12215-12232` |
| **2 - Situação da venda** (`ckcbSitVenFatVen`) | Só habilitada no tipo 1. Só o item 0 → `NUMNOTA IS NOT NULL`. Só o item 1 → `NUMNOTA IS NULL`, e no Tempo Real também `PED.POSICAO <> 'F'`. Os dois ou nenhum → sem filtro | `:22459`, `:15148-15154`, `:13309-13315`, `:14193-14199`, `:14976-14982` |
| **3 - Tipo pesquisa** (`cbTipoPesquisaFatVen`) | **0 = Linear**: período `dtIni/dtFimVenFat`, grid `cxFatGer`. **1 = Comparativa**: grid `cxFatComparativo`; curva ABC forçada para NÃO e desabilitada; aparece a referência mês/ano | `:15017-15036`, `:15848-15851`, `:22467-22493` |
| **4 - Comparativa** (`cbFormaComparaFatVen`) | 0 Mês · 1 Bimestre · 2 Trimestre · 3 Semestre · 4 Ano | `:4234` |
| segundo combo (`cbFormaCompara`) | 0 = intervalo contínuo `Per1Ini..Per2Fim`; 1 = dois períodos (`Per1` OR `Per2`). Vem 1 ao entrar na comparativa | `:15743-15751`, `:22490` |
| **5 - Período** | Linear: `DATA >= dtIni` e `<= dtFim`, cada um só se preenchido; exige fim ≥ início. Comparativa: valida ano e referência | `:15017-15036`, `:15735-15740` |
| **6 - Mostra cli. esp.** (`cbCliEspVenFat`) | **OFF:** 0 = sem filtro explícito; 1 = exclui `(CODFILIAL, CODCLIPRINC)` do `cliente_especial`; 2 = só os do `cliente_especial`. **Faturamento em Tempo Real (medido no R01, item 1 = "NÃO"):** 1 exclui só os de `mostra_dre = 'N'`, salvo `CONDVENDA IN (5,10)`; 2 = **só** os de `mostra_dre = 'N'`; 0 = nada (`:14064-14069`). A frase do log (`sWhere`, `:15810`) diz "exclui todos do `cliente_especial`", mas não é o SQL executado. Varia por ramo (§10.8) **Rótulos (R00a, 17/12):** 0 = **SIM**, 1 = **NÃO**, 2 = **APENAS**. No OFF (R17) o NÃO aplica as duas exclusões — todos do `cliente_especial` **e** `mostra_dre = 'N'` — no faturamento **e na devolução** | `:13032-13035`, `:13885-13888`, `:14695-14698`, `:14067-14077`, `:13212-13226` |
| | Com **FCont desmarcado** (inclusive na opção 0), exclui também `cliente_especial.mostra_dre = 'N'`, salvo `CONDVENDA = 10` (fora do Tempo Real) ou `5, 10` (venda em Tempo Real) | `:13038-13039`, `:13891-13892`, `:14701-14702`, `:13208-13217` |
| **FCont** (`ckRentFCont`) | Visível só com o acesso 15. Marcado: esconde o Tipo de venda (some o filtro de `CONDVENDA`), força o Tempo Real e preenche `edRentCFOP` com uma lista fixa de CFOPs de saída | `:26464`, `:22683-22693` |
| | Custo contábil: `IPED.vlcustocont * qt` e `MV.custocont * qt` | `:13126-13127`, `:13971-13972`, `:14803-14804` |
| | Deixam de valer: exclusão das seções 1601/1401, lista fixa de CFOP, cliente especial, exclusão dos departamentos 16/14 no estoque | `:14100-14101`, `:14184-14190`, `:14956-14957`, `:16309-16315`, `:16426-16432` |
| **7 - Deduzir devolução** (`cbDeduzDevVendFat`) | 0 = acrescenta o bloco de devolução e os `union all`; 1 = sem devolução. **R07:** com NÃO, só o bloco de devolução some — o de faturamento sai idêntico ao do R01 —, e com ele somem também o ST, o PIS, o COFINS, a bonificação e o peso **da devolução**. O %Desp **não muda**: a consulta dele sempre deduz a devolução (§10.25) | `:16192-16195`, `:12621-12622`, `:13467-13468` |
| **CKT** (`ckCKTRentab`) | Visível só com o acesso 48. **Sem efeito**: os dois ramos geram a mesma expressão (comentário de 19/08/21: regras retiradas) | `:26400`, `:13986-13997` |
| **8 - Tipo cliente** | Só F → `NVL(TIPOFJ,'') = 'F'`; só J → `'J'`; ambos ou nenhum → sem filtro | `:15095-15101`, `:13015-13018`, `:14179-14182` |
| **33 - Tipo de venda** (`ckcbTipoVendaVenFat`) | `CONDVENDA IN (marcados)`; nenhum marcado = todos. Na devolução, `nvl(CONDVENDA, 1)`. O "Limpar filtros" marca os índices 0, 2, 4, 5 e 7 (comentário "1,3,5,6,8") | `:12579-12595`, `:12967-12968`, `:14636-14637`, `:14887-14888`, `:7502-7507` |
| **Fornecedor por acesso** | Sem o acesso 10: o campo de fornecedor recebe os `CODIGON` do `PCLIB` (`CODTABELA = 3`) do usuário, fica travado, e a apuração aborta se a lista vier vazia. Vira `CODFORNEC IN (...)` | `:15045-15067`, `:12980-12981`, `:14153-14154` |
| **Combo de filial** (`ckcbFilaisVenFat`) | **Só lista as filiais marcadas na janela Filiais** do topo (`UMenu.pas:257`); `< TODOS >` = todas as da lista, não todas as da empresa (R19) | `:15075-15092`, `UMenu.pas:245-262` |
| **10 - Qde limite colunas gráfico** | `CategoriesPerPage` do gráfico | `:16750` |

---

## 2. Fontes de dados

### Período OFF (Tempo Real desligado)

- Venda `tab_ger_fato_ven` (`:12748`), faturamento `tab_ger_fato_fat` (`:13606`), devolução
  `tab_ger_fato_dev` (`:14409`).
- Descrições das tabelas `TAB_GER_*` (usuário, fornecedor, cliente, ramo, cidade, praça, região,
  rota, GA, RCA, departamento, seção, categoria, subcategoria, produto, cobrança, plano,
  distribuição, gerente, motivo de devolução) e `TAB_CATEGORIA_CLI`, por outer join com
  `CODEMPRESA` + `CODFILIAL` (`:12799-12963`). `TAB_GER_PRODUTO` entra sempre (`:12785-12786`).
- Medidas lidas prontas: NUMDIAS, VLCUSTOFIN, VLVENDA, VLTABELA, VLBONIFIC, VLDEVOLUCAO,
  VLCMVDEVOL, QDE, QDE_BNF (`:12703-12722`, `:13554-13575`, `:14356-14376`). Custo zero na seção
  1601 (1401 no Minas Rural); no faturamento OFF, também `fat.CODSEC <> 1601/1401` sem FCont
  (`:13901-13907`).
- **Quem alimenta as `tab_ger_fato_*`: não está no fonte.**

### Venda em Tempo Real

`PCPEDC PED` + `PCPEDI IPED`, com PCPRODUT, PCPRODFILIAL, PCFORNEC, PCEMPR, PCCLIENT (×2), PCUSUARI,
PCSUPERV (`:13154-13188`). Filtros fixos: `PED.DTCANCEL IS NULL AND PED.POSICAO <> 'C'`
(`:13195`), `PED.DATA` no período (`:13236-13253`), `CONDVENDA` (`:13232-13233`). Comprador =
`nvl(PF.CODCOMPRADOR, FORN.codcomprador)` (`:13169`).

### Faturamento em Tempo Real

`PCNFSAID NFS` + `PCMOV MV` (por `numnota` + `numtransvenda`), `PCMOVCOMPLE` (+) e `PCPEDC` (+) só
para a origem do pedido (`:14013-14095`). Filtros fixos:

- `MV.DTCANCEL IS NULL` e `NFS.DTCANCEL IS NULL` (`:14098-14099`);
- algum valor > 0 em VLTABELA, VLTOTGER, VLTOTAL ou VLCUSTOFIN — "retira as NFs de consumo
  interno" (`:14096`);
- sem FCont, `MV.CODFISCAL IN (5102, 5502, 5114, 5115, 5403, 6403, 5405, 5117, 5119, 5910, 5922,
  6108, 6922, 6102, 6114, 6115, 6117, 6119, 6404, 6910)` (`:14100-14101`);
- `NFS.DTSAIDA` no período (`:14108-14125`).

Filtro por `CODOPER`: **não está no fonte**.

### Devolução em Tempo Real

`PCNFENT NFE` + `PCMOV` (+) por `numnota` / `numtransent`, `PCTABDEV` (motivo), `PCPEDC` (+) para
condição, cobrança e plano (`:14822-14864`). Filtros: `TIPODESCARGA IN ('6','7')`,
`MV.DTCANCEL IS NULL`, `NVL(NFE.OBS,'X') <> 'NF CANCELADA'` (`:14884-14885`); sem FCont,
`MV.CODFISCAL IN (1202, 1411, 1949, 2202, 2411, 2949)` (`:14956-14957`); `NFE.DTENT` no período;
o RCA é `NFE.CODUSURDEVOL` (`:14830`, `:14891-14908`). Cliente especial pela subconsulta `esp`, com
`nvl(esp.mostra_dre,'S') = 'S'` (`:14829`, `:14863-14866`). O `PCESTCOM` **não** entra aqui — só no
% de despesas (§3).

### Estoque

**Confirmado no R19** (acesso 20, agrupado só por filial): `pchistest` em `EST.DATA = 30/11/2026`, `qtestger > 0` e `qtestger × custofin > 0`, sem fornecedor 3478, sem departamento 16, sem `tipomerc` IM e CI. Aparece "Estoque Apurado em: 30/11/2026" e as colunas Vl.Estoque, QDE Est. e %P. Est.

Só se `bMostraEst` (§8). OFF: `tab_est_ger`, na maior data por filial dentro do mês da data final,
com `VLCUSTOREP > 0` (`:16302-16332`). Tempo Real: `pcest` se o mês da data final é o atual, senão
`pchistest` no último dia do mês (`:16218-16222`, `:16406-16409`, `:16441-16442`).
`vlcustorep = qtestger * custofin` (`:16402`); `dep.tipomerc NOT IN ('IM','CI')` (`:16462`).

---

## 3. Métricas e fórmulas

O agregador faz `sum(NVL(x,0))` por agrupamento (`:16153-16168`).

### Origem de cada medida no Tempo Real

| Medida | Venda | Faturamento | Devolução |
|---|---|---|---|
| VLTABELA (receita bruta) | `ptabela*qt` (`:13142`) | `DECODE(CONDVENDA,4, punitcont*qtcont, ptabela*qt)` (`:13995`) | 0 |
| VLVENDA | `ROUND(DECODE(CONDVENDA,5,0, pvenda*qt),2)` (`:13141`) | `ROUND(DECODE(CONDVENDA,4, punitcont*qtcont, punit*qt),2)` (`:13993`) | 0 |
| VLBONIFIC | `pvenda*qt` nas condições 5, 6, 11, 12 (`:13143-13146`) | `pbonific*qt` nas mesmas (`:13999`) | `-(pbonific*qt)` (`:14801`) |
| VLCUSTOFIN (CMV) | `(vlcustofin − st − vlfecp)*qt`, arredondado (`:13131-13133`) | `(DECODE(custofin,0,custofinest,custofin) − st − vlfecp)*qt` (`:13976-13978`) | 0 |
| VLCMVDEVOL | — | — | `(custofin ou custofinest − st)*qt`, **sem vlfecp** (`:14808-14810`) |
| VLDEVOLUCAO / QDE_DEV | — | — | `ROUND(nvl(qt,qtcont)*nvl(punit,punitcont),2)` / `nvl(qt,qtcont)` (`:14802`, `:14815`) |
| VLST / VLST_DEV | `(st+vlfecp)*qt` (`:13137`) | idem (`:13981`) | idem (`:14796`) |
| VLPIS / VLCOFINS | 0 — fórmula comentada (`:13138-13139`) | `(vlpis − custocont*perpis/100)*qt`, e o mesmo para COFINS (`:13982-13983`) | idem, como `_dev` (`:14797-14798`) |
| QDE / QDE_BNF | `qt` / `qt` nas condições 5, 6, 11, 12 (`:13151-13152`) | `DECODE(4, qtcont, qt)` / idem (`:14004-14005`) | 0 / 0 |
| NUMDIAS | `PL.NUMDIAS * pvenda*qt` (`:13125`) | `PL.NUMDIAS * (punit+pbonific)*qt` (`:13970`) | 0 |
| Peso | `qt*pesobruto` (`:13153`) | `qde*pesobruto` (`:14006`) | `-(qt*pesobruto)` (`:14815`) |

### Agregados (`:16160-16168`)

- `vldesconto = Σvltabela − Σvlvenda`
- `VLST_LIQ = ΣVLST − ΣVLST_DEV`, e o mesmo para PIS e COFINS
- **`Venda_Liq = Σvltabela − Σvldevolucao − vldesconto − VLST_LIQ`**, isto é,
  `vlvenda − vldevolucao − ST líquido` (`:16160`). A versão que tirava também PIS/COFINS está
  comentada (`:16161-16162`).
- `qtunit` e `qtunitcx` = `max()` do grupo (`:16168`)

### Colunas do Linear (`:16003-16038`, `:15868-15877`)

| Coluna | Fórmula |
|---|---|
| ABAT_DESC / Perc_Desc | `vldesconto` / `vldesconto / vltabela × 100` |
| DEVOLUCAO / Perc_Dev | `vldevolucao` / `vldevolucao / vltabela × 100` |
| RECEITA_LIQUIDA / Perc_Part | `Venda_Liq` / `Venda_Liq / Σ Venda_Liq over() × 100` |
| CMV / CMV_DEV / CMV_LIQ | `vlcustofin` / `vlcmvdevol` / `vlcustofin − vlcmvdevol` |
| **LB** | `(vltabela − vldevolucao − vldesconto) − vlcustofin + vlcmvdevol − VLST_LIQ` = RL − CMV_LIQ (`:16015`) |
| **PERC_LB** | RL > 0,0099 → LB/RL×100; RL < 0 → LB/RL×(−100); RL entre 0 e 0,0099 → −100 se `vlcustofin > 0`, +100 se < 0; senão 0 (`:16016-16021`). Versão com PIS/COFINS comentada (`:16022-16031`) |
| **MKP** | `(LB − VLPIS_LIQ − VLCOFINS_LIQ) / CMV_LIQ × 100`, se CMV_LIQ > 0 (`:16032-16033`) |
| PzMedio | `ROUND(NUMDIAS / vltabela, 0)` (`:16034`) |
| liv_deb | `vlbonific` — a bonificação (`:16038`) |
| PUNIT_MED / PUNIT_MED_CX | `RL / (QDE − QDE_DEV) / qtunit` / `RL / (QDE − QDE_DEV)` (`:15871-15872`) |
| **LB_DE** ("%LB−%DE", acesso 17) | `PERC_LB − %Desp`, se RL > 0 (`:15874-15877`) |

**%Desp** (`:15244-15297`) = despesas ÷ (venda − devolução) × 100, onde:

- despesas = `Σ PCLANC.VPAGO` por `DTPAGTO`, nas contas do `EPCPARDRE` com `ID` antes do grupo
  "TOTAL DAS DESPESAS";
- venda = `Σ DECODE(CONDVENDA, 8, VLTOTAL, VLTOTGER)` do `PCNFSAID` (condições 1, 3, 5, 6, 8; CFOP
  fora de 522, 622, 722, 532, 632, 732);
- devolução = `Σ PCESTCOM.VLDEVOLUCAO` (descarga 6/7; CFOP 131, 132, 231, 232, 199, 299);
- exclui clientes com `mostra_dre = 'N'`.

O nome `PercLbMenosDesp` **não existe** no fonte; o equivalente é `LB_DE`.

### Rodapé

Somas, e prazo médio por média (`:12179`). %Desc, %Dev, %LB e %MKP são recalculados pelo índice do
item de rodapé (`LIB.pas:385-429`): %LB = item[11] / item[5]; %MKP = item[11] / item[9] (ver §10.7).

**Medido no R01:** %Desc = ΣDesc/ΣRB; %Dev = ΣDev/ΣRB; %LB = ΣLB/ΣRL; %P.RL = 100; **%MKP = ΣLB /
ΣCMV Dev. × 100** (1.109,508 — o defeito §10.7 confirmado); **Pz. Médio = média simples das
linhas** (25,4182, exibido 25), não ponderada; Pr.Unit, Pr.CX e %LB−%DE ficam em branco.

**O %Desp entra no SQL como literal** de três casas (`PERC_LB - 33.516`), calculado antes, numa
consulta separada.

### Comparativa (`VALORi`, `:16080-16136`)

0 RB · 1 QDE · 2 desconto · 3 %desc · 4 devolução · 5 qde dev. · 6 %dev · 7 RL · 8 %part · 9 CMV ·
10 CMV dev. · 11 CMV líq. · 12 **LB sem −VLST_LIQ** · 13 %LB (sem a faixa de 0,0099) · 14 MKP sem
ST/PIS/COFINS · 15 prazo · 16 bonificação · 17 qde estoque · 18 valor estoque · 19 peso · ≥ 20
colunas calculadas. CMV, LB, %LB e MKP só com o acesso 15 (`:15926-15937`). **Não há %AH** nesta
aba — ele só existe na Meta Compra (`:8994`).

### Colunas calculadas ("Col Calculada", `:18644-18647`)

Ficam em `tab_ger_formula` (`codrotina = 9815`, matrícula, `ativo = 'S'`) (`:15885-15895`). Tipo
COUNT → `COUNT(DISTINCT <campo>)`, com o campo extraído por `SUBSTR(formula,17,...)` e projetado nos
blocos internos (`UColunasCalculadasRent.pas:141-194`, `UBase.pas:12724-12745`). Tipo aritmético
combina as colunas do Linear (`UColunasCalculadasRent.pas:197-236`).

---

## 4. Agrupamentos

- **A ordem das colunas é fixa no código**, não a do clique (`:15318-15697`): Filial → Segmento →
  Comprador → Fornec. princ. → Fornecedor → Cliente princ. → Cliente → CNPJ → Categoria cliente →
  Motivo (código, motivo, culpa do RCA) → UF → Praça → Região → Rota → Cidade → Bairro → GG → GA →
  RCA → CPF do RCA → Departamento → Seção → Categoria → Subcategoria → Produto → Ramo → Data → Dia
  da semana → Classe → Emitente → Pedido → NF → Carregamento → Motorista → Cobrança → Plano →
  Origem → Tipo de venda → CFOP → %ICMS → Tributação.
- Cada um entra no `SELECT` e no `GROUP BY` com código e descrição (`:16487-16488`). Na comparativa
  entram também `REF` (forma < 4) e `ANO` (`:15813-15829`).
- As colunas de agrupamento ficam travadas contra movimentação (`:15700`, `:25070-25076`).
- O gráfico só sai com menos de dois agrupamentos (`:16521-16529`, `:16587`).
- Origem decodificada: R, T, F, B, W ou "NAO IDENTIFICADO" (`:13124`). Dia da semana por
  `TO_CHAR(data,'D')`, que depende do NLS (`:12624`).

**Filtros dos agrupamentos** — valem **mesmo sem o agrupamento marcado**, dentro de cada MontaSQL:
produto, comprador, fornec. princ., fornecedor, cliente princ., cliente, praça, região, rota,
cidade, GG, GA, RCA e ramo; CFOP e %ICMS só no Tempo Real; pedido e NF (`:12970-13012`,
`:13828-13870`, `:14135-14176`, `:14917-14963`). Sem campo de filtro: UF, bairro, departamento,
seção, categoria, subcategoria, segmento, classe, emitente, motorista, cobrança, plano, origem,
motivo e categoria do cliente.

O `sWhere` montado no botão **não entra no SQL** — o `SQL.Add(psWhere)` está comentado
(`:13341`, `:14210`); vai só para o log (`:16756`).

**Exclusivo** (`:20264-20310`): preenche o filtro do fornecedor principal com os
`codfornecprinc` de `tab_ger_fornec_exclusivo` das filiais selecionadas, e daí funciona como
`COD_FORN_PRINC IN (...)`.

---

## 5. Curva ABC

Só no Linear com a curva ligada (`:15158`, `:22483-22486`). Campos (`:15161-15219`):

| Campo | Expressão | Ordena por |
|---|---|---|
| RECEITA BRUTA | `vltabela` | RECEITA_BRUTA |
| QDE VEN/FAT | `QDE` | QDE |
| ABAT./DESCONTO | `vldesconto` | ABAT_DESC |
| VLR DEVOLUÇÃO | `vldevolucao` | DEVOLUCAO |
| QDE DEVOLUÇÃO | `QDE_DEV` | QDE_DEV |
| RECEITA LÍQUIDA | `Venda_Liq` | RECEITA_LIQUIDA |
| CMV VEN/FAT | `vlcustofin` | CMV |
| CMV DEVOLUÇÃO | `vlcmvdevol` | CMV_DEV |
| CMV LÍQUIDO | `vlcustofin − vlcmvdevol` | CMV_LIQ |
| LUCRO BRUTO | `(vltabela − vldevolucao − vldesconto) − vlcustofin + vlcmvdevol` | LB |
| VLR BONIFICAÇÃO | `vlbonific` | liv_deb |
| QDE BONIFICAÇÃO | `QDE_BNF` | QDE_BNF |

`Perc_Part_ABC = campo / Σcampo over() × 100` (`:16062`); acumulado corrido por `Perc_Part_ABC`
decrescente (`:15901`). Classe: acumulado ≤ A → A; ≤ B → B; ≤ C → C; ≤ D → D; ≤ E → E; senão X
(`:15902-15908`) — **cinco cortes configuráveis, mais X**. Padrões (R00b): campo **RECEITA
LÍQUIDA**, cortes **30 / 80 / 100 / 100 / 100** — com C = 100, D, E e X não aparecem no padrão.
Resultado ordenado pelo campo, decrescente (`:16493-16494`).

---

## 6. Comparativa

Períodos (`PRC_DATAS_COMPARA_RENT`, `:4312-4400`): mês = do dia 1 ao último dia; bimestre = mês
2n−1 mais 1; trimestre = 3n−2 mais 2; semestre = 6n−5 mais 5; ano = 01/01 a 31/12 do ano inicial,
e o segundo período **começa em 01/12** do ano final (§10.10).

A referência vem da fato no OFF (`:12626-12639`) e por `DECODE` do mês no Tempo Real
(`:13948-13956`). Antes de apurar, o usuário escolhe as métricas numa janela (`:15913-15988`). Uma
banda por referência e ano (`pkg_data.fnc_retornadatas`, `:12396-12432`), com as colunas de cada
métrica (`:12436-12463`); o grid é preenchido linha a linha (`:12466-12527`). Sem %AH, sem gráfico
(`:16739-16748`) e sem curva ABC.

---

## 7. Tempo Real × Período OFF

`prc_tempo_real_rentab` (`:10010-10029`, disparado em `:4085-4089`): troca o rótulo, desmarca o
carregamento ao desligar e mostra NUMCAR, CFOP, %ICMS, Tributação e os filtros de CFOP/ICMS **só no
Tempo Real**. O rótulo "Período OFF" vem de `EPCConfig.dt_ini_view_fat_ven_dev` e
`dt_fim_view_fat_ven_dev` (`:26321-26329`) e é **só informativo** — nenhuma validação do período
digitado contra ele aparece no fonte.

---

## 8. Permissões e escrita em banco

`Lib.TemAcesso(n)` lê `PCCONTROI` (`codrotina = 9815`, `codcontrole = n`, `acesso = 'S'`) para o
usuário logado (`LIB.pas:1958-1972`; carregado em `UBase.pas:26239-26254`).

| Acesso | Efeito |
|---|---|
| 10 | todos os fornecedores; sem ele, só os do `PCLIB` 3 (`:15045`) |
| 15 | CMV, CMV dev., CMV líq., LB, %LB, MKP, PIS e COFINS visíveis (`:12064-12170`, `:12351-12364`, `:16662`); FCont visível (`:26464`) |
| 17 | %Despesas e %LB−%DE (`:15244`, `:16573-16580`) |
| 20 | estoque — e só se nenhum agrupamento de cliente, geografia, data ou RCA estiver marcado (`:15332-15697`, `:15703`) | **No ramo de venda (R02) a seção 1601 não é filtrada no `WHERE`:** a receita entra, só o CMV é zerado
| 21 | todos os compradores; sem ele, `COD_COMPRADOR = matrícula` (`:15726-15730`) |
| 22 | todos os RCAs; sem ele, `CODRCA = codusur` e o filtro trava (`:15773-15781`) |
| 48 | CKT visível (`:26400`) |
| PCLIB 7 | supervisores: `codigon = 9999` = todos; senão restringe `CODGA` — **só quando o filtro de RCA está vazio** (`:15766-15807`) |

A "Rentabilidade da Empresa" (`:15303-15304`) está comentada, sem efeito.

**PCLIB 7 em detalhe (§10 nº 16).** A restrição de supervisor só age pelo campo de GA: o `CODGA IN (SELECT PCLIB…)` de `:15787` vai para o `sWhere`, que nenhum ramo escreve (`:13341`, `:14210`); o efeito real é encher `edFiltroRentCodGA` com os supervisores liberados (`:15796-15805`), e o ramo o escreve como `GA.CODSUPERVISOR IN (…)`.
- **PCLIB 7 sem o 9999 e vazio = sem restrição.** A lista sai vazia, o campo de GA fica vazio e nenhum filtro é escrito: o usuário vê todos os supervisores. A web reproduz (o filtro de GA digitado também some, porque o campo é limpo em `:15796`).
- **Estado da 9815.** Depois da primeira apuração restrita o campo de GA fica preenchido e `ReadOnly` (`:15796-15797`) e só é limpo ao desmarcar o agrupamento GA (`ckGAClick`, `:22618-22622`). Na 9815 o furo do nº 16 (filtro de RCA derruba a restrição) só abre na primeira apuração da sessão; na web, que não guarda estado entre apurações, abre em toda apuração com filtro de RCA.
- **Entrada da API.** A lista do PCLIB 7 que o `AcessosDaRentabilidade.De` espera já vem com a junção ao `PCSUPERV` (`:15768-15769`, `:15793-15794`): se o 9999 não existe no `PCSUPERV`, a 9815 não o enxerga e restringe. A tarefa 12 lê assim.
- **Código de RCA.** `sCodUsuarioComoRCA` vem de `nvl(codusur,0)` do `PCEMPR` (`:26310`, `:26314`): quem não é RCA tem `0`, e o acesso 22 ausente escreve `= 0`. O `'-1'` de `:15776-15777` nunca é alcançado.

**Escrita:** `tab_log_exec_rotina` + `COMMIT` a cada apuração (`:4425-4456`, `:16756`);
`tab_grid_control` ao mover ou redimensionar coluna (`:25081`, `:25098`; `LIB.pas:2114`, `:2132`);
`tab_ger_formula` nas colunas calculadas (`UColunasCalculadasRent.pas:337-369`). Nenhuma tabela
temporária.

---

## 9. Bifurcações por base

- `bBaseEPOCA` (EPC/EPOCA) e `bBaseMRURAL` (MINR/MRURAL) (`:26218-26219`).
- Seção excluída / CMV zerado: **1601** na Época, **1401** no Minas Rural. Departamento fora do
  estoque: **16** / **14** (`:16311-16314`). Fornecedor 3478 (pallet) fora do estoque só na Época — **medido no R28**: 13 produtos, R$ 638.804,58 em estoque na filial 7 em 30/11/2026 que a regra tira
  (`:16306-16307`, `:16424-16425`).
- **Dblink por filial:** se as filiais selecionadas têm um só `dblepcti`, é um bloco com
  `CODFILIAL IN (...)`; senão, um bloco `UNION ALL` por filial, cada um no dblink dela
  (`:15131-15134`, `:12606-12609`, `:13190-13193`, `:13333-13336`). PCFORNEC (principal),
  PCDISTRIB, PCGERENTE, PCCOB e TAB_CATEGORIA_CLI ficam sem dblink na venda e no faturamento
  (`:13158`, `:14019`); na devolução usam dblink, menos a subconsulta `esp` (`:14828-14829`).
- **Mapa medido em 17/12/2026** (`empresa.dblepcti`): sem dblink, no banco local, ficam a empresa 1 EPC (filiais 7, 12, 20, 28, 31, 91), a 6 FUT (19, 27) e a 7 VIVALOG (24, 25, 34, 35). **Com dblink:** 2 GB `@DBLEPCTI` (22), 3 MRURAL `@DBLEPCTICF` (13), 4 SUP `@DBLEPCTISUP` (16, 17, 18) e 5 VALE `@DBLEPCTIVALE` (1). A DRE web já tira as filiais de outra base da lista (`AND F.DBLEPCTI IS NULL` em `DreGerencialQueries.cs`, desde 31/08/2026), porque o banco local não tem o movimento delas.

**Inventário completo da aba (21/12/2026).** Todos os `if bBaseMRURAL` / `if bBaseEPOCA` dentro
do Apurar e das três montagens de SQL — `LIB.pas` e `UColunasCalculadasRent.pas` não têm nenhum:

| Regra | Época | Minas Rural | Outra base (nem uma nem outra) | Onde |
|---|---|---|---|---|
| CMV e CMV dev. zerados para a seção | 1601 | 1401 | 1601 (cai no `else`) | venda `:12703`, `:13130`; faturamento `:13554`, `:13975`; devolução `:14356`, `:14807` |
| Seção fora do faturamento (sem FCont) | `CODSEC <> 1601` | `<> 1401` | 1601 | `:13903` (OFF), `:14186` (Tempo Real) |
| Departamento fora do estoque (sem FCont) | 16 | 14 | 16 | `:16311` (OFF), `:16428` (Tempo Real) |
| Fornecedor fora do estoque (pallet) | 3478 | — | — | `:16306` (OFF), `:16424` (Tempo Real) |

Nada mais muda por base nesta aba: fórmulas, CFOPs, tipos de venda, cliente especial, %Desp (que lê
o `EPCPARDRE` **da base** — a configuração é dado, não código) e colunas são as mesmas. A base é
decidida pelo nome do banco no login: `EPC`/`EPOCA` e `MINR`/`MRURAL` (`:26218-26219`).

Pela regra do projeto, isto vira configuração em `appsettings.json` → `Bases`, nunca `if`.

---

## 10. Pontos que parecem defeito ou são ambíguos

Cada um tem um cenário no roteiro para confirmar. **Pela regra do projeto, a web reproduz o que a
rotina produz**, e qualquer divergência vai medida para o `DIVERGENCIAS.md`.

| # | Ponto | Linhas | Cenário |
|---|---|---|---|
| 1 | Os ramos **OFF** não projetam VLST, VLST_DEV, VLPIS nem VLCOFINS, mas o agregador soma essas colunas: o OFF deveria dar erro. O `UNION` com o estoque OFF também diverge em colunas ✅ **Confirmado no R17:** `ORA-00904: "VLCOFINS_DEV": invalid identifier` e `rollback`. **Com o Tempo Real desligado a aba não apura** — o Período OFF é inutilizável em produção | `:12703-12722`, `:13554-13575`, `:14356-14376`, `:16160-16166`, `:16231-16276` | R17 |
| 2 | O dblink da % de despesas e do estoque usa o cursor errado — sempre o da 1ª filial **Só ocorre com filiais de outra base** (22, 13, 16–18, 1), que a web não oferece (§9) | `:15253`, `:16391` | R19, R55 |
| 3 | Tipo 3 + deduzir NÃO + estoque: falta um `union all`, SQL inválido | `:16224` | R06 com deduzir NÃO |
| 4 | O FCont preenche o filtro de CFOP com CFOPs de **saída**, que também filtra a devolução — **devolução zerada** | `:22687`, `:14959-14960` | R08 |
| 5 | `NFS.CONDVENDA` (alias inexistente) na consulta de pedidos com vários dblinks **Só ocorre com filiais de outra base** (§9) | `:13222`, `:13226` | R02 com filiais de bases diferentes |
| 6 | **LB diferente em três lugares:** o Linear tira o ST líquido; a curva ABC e o comparativo não. O MKP tira PIS/COFINS; LB e %LB não. O CMV da devolução não desconta `vlfecp`; o do faturamento desconta | `:16015`, `:15208`, `:16105`, `:16033`, `:14808`, `:13976` | R47, R51 |
| 7 | ✅ **Confirmado no R01:** %MKP do rodapé = ΣLB / **ΣCMV Dev.** × 100 = 1.109,508%. O certo seria sobre o CMV líquido (30,9% sem PIS/COFINS). **R07:** sem devolução o CMV Dev. é 0 e o rodapé mostra **0,000** | `LIB.pas:421-422`, `:15868` | R01, R07 |
| 8 | Cliente especial com regra diferente por ramo; a devolução ignora o combo; o faturamento em Tempo Real não exclui `mostra_dre = 'N'` na opção 0 **R02 confirmou para o combo NÃO (item 1):** no ramo de **venda** em Tempo Real ele exclui **todos** os clientes do `cliente_especial`; no **faturamento**, só os de `mostra_dre = 'N'`. O item 0 inverte: venda exclui `mostra_dre = 'N'`, faturamento não exclui nada (`:13210-13226` × `:14062-14077`). A mesma escolha na tela dá universos diferentes conforme o Tipo análise | `:14065-14077`, `:14863-14866` | R10, R11 |
| 9 | Join interno com o cliente principal descarta clientes sem principal | `:13173`, `:14040`, `:14839` | R20: **não ocorre na Época** — 0 notas sem principal válido na filial 7 em nov/2026 |
| 10 | Comparativa por ano: o 2º período começa em **01/12** | `:4395` | R54 |
| 11 | Comparativa: o laço que zera valores testa a última coluna em vez de `posVal` | `:12489` | R51 |
| 12 | CKT com os dois ramos idênticos | `:13988-13996` | R09 |
| 13 | Rótulos de preço médio aparentemente trocados ("Pr.Unit" divide por `qtunit`, que é o máximo do grupo). **R01:** "Pr.CX" = RL ÷ (QDE − QDE dev.) bateu nas 275 linhas — é preço por **unidade**; "Pr.Unit" = isso ÷ `qtunit` (ex.: 22,68 → 0,945 com `qtunit` 24) **R22, por produto:** "Pr.CX" é o preço da unidade de venda (display de 50 isqueiros a 244,02), não da caixa de "QDE CX Fat." (÷ qtunitcx); "Pr.Unit" é o item avulso (4,88). **Decidido em 17/12/2026 (Gabriel): a web mantém o rótulo "Pr.CX" (Preço caixa), sem renomear** | `:15871-15872`, `:16168` | R01, R22 |
| 14 | Prazo médio: numerador ponderado por `(punit + pbonific)`, denominador por preço de tabela; e o rodapé é a **média simples** das linhas (confirmado no R01; R23: a linha zerada do depto 16 entra na média e puxa de 28,45 para 26,083; R29, o caso extremo: 4 compradores com venda e 5 só com estoque derrubam o rodapé de 28,75 para 12,778) | `:13125`, `:13970`, `:16034`, `:12179` | R01, R22, R23, R29 |
| 15 | Filtro F/J duplicado; na devolução, dentro de um `for` desnecessário | `:15095-15101`, `:15139-15145`, `:14967-14973` | — (cosmético) |
| 16 | O `sWhere` do botão não é aplicado; com filtro de RCA, a restrição de GA cai — dá para consultar RCA fora da carteira | `:13341`, `:14210`, `:15785`, `:13881` | R44 |
| 17 | A venda em Tempo Real não projeta CFOP, %ICMS nem Tributação: agrupar por eles com Vendas falha. Os checkboxes ficam marcados ao desligar o Tempo Real | `:13114-13153`, `:10024-10026` | R43 |
| 18 | %Despesas usa sempre o período linear, inclusive na comparativa, e qualquer NF, independente dos filtros **R02:** com Tipo análise = VENDA o %Desp continua saindo do `PCNFSAID` (33,516, igual ao R01) | `:15263`, `:15282` | R55 |
| 19 | Indentação de `if ckRegiao.checked` | `:14534` | — (cosmético) |
| 20 | CMV da seção 1601 zerado por `CASE` e também filtrado no `WHERE` | `:13976-13978`, `:14184-14190` | R24 |
| 21 | Chaves `max + 1` sem sequence em `tab_ger_formula` e no log | `UColunasCalculadasRent.pas:356`, `:4432` | — |
| 22 | **%Desp em regime de caixa** (`PCLANC.DTPAGTO`), enquanto a DRE web usa competência por padrão; e a receita dele (`VLTOTGER` do `PCNFSAID`) não é a RL da grade: inclui a seção 1601 e não tira o ST. Filtra as contas por `PCCONTA.CODCONTA IN (EPCPARDRE.CODGRUCONTA …)` | `:15244-15297`; R01 linhas 35–74 do monitor | R01, R55 |
| 23 | A devolução **não tira a seção 1601** (só zera o CMV dela), enquanto o faturamento exclui a seção inteira (`prod.CODSEC <> 1601`). **R24:** a 1601 (BRINDES NAO PAGOS) aparece como linha só de devolução, com QDE Dev. 12 e valores zerados — é a mesma linha do depto 16 no R23 | R01 linhas 202 e 340 do monitor | R01, R24 |
| 24 | O texto gravado em `tab_log_exec_rotina` ("Condições") é o `sWhere`, que **não é o SQL executado**: diz que exclui todos os clientes especiais, e o SQL só exclui `mostra_dre = 'N'` | `:15810`; R01 linha 426 do monitor | R01 |
| 25 | **%Desp ignora o "Deduzir devolução"**: o denominador é sempre venda − devolução, então com NÃO a grade soma a devolução e o %LB−%DE usa um %Desp calculado sem ela (33,516 nos dois) | `:15244-15297`; R07 linhas 35–74 do monitor | R07 |
| 26 | Ramo de venda em Tempo Real: `PED.codcob = COB.codcob` é join **interno** (pedido sem cobrança some), sem filtro de CFOP, sem `DTCANCEL` no item, PIS e COFINS **zerados** (fórmula comentada) — o MKP da venda vira praticamente LB ÷ CMV líq. | R02 linhas 261–333 do monitor | R02 |
| 27 | **%Desp único para todas as filiais selecionadas:** a consulta faz um bloco por filial (na ordem 12, 27, 7) e devolve **um** percentual — Σdespesas ÷ Σ(venda − devolução). O %LB−%DE de cada filial usa esse número, não o dela: a filial 7 tem −9,90 sozinha e −7,68 junto com a 12 e a 27 | R19b linhas 37–137 do monitor | R19 |
| 28 | **Sub-categoria sempre vazia (R25):** agrupando por 21 + 22, as 192 linhas saem com CODSUBCATEGORIA e SUBCATEGORIA nulos, e o resultado é o mesmo de agrupar só por categoria. O join é `PROD.codsubcategoria = SUBCAT.codsubcategoria (+) AND PROD.codcategoria = SUBCAT.codcategoria (+)`. **Causa: cadastro.** Consulta de 17/12/2026: dos 65.633 produtos, 53.466 têm categoria e **só 1** tem sub-categoria — e esse 1 não casa com nenhuma das 754 linhas de `PCSUBCATEGORIA`. A Época não usa sub-categoria no produto; a rotina não erra. A web reproduz (coluna vazia). Também há uma linha com categoria nula (estoque 1.269.320,42, RB 361.500,29) | monitor R25, linhas 248-249 (devolução) e 332-333 (faturamento) | R25 |
| 29 | **Bairro agrupado pelo texto cru (R34):** `GROUP BY ... BAIRROENT` sem `TRIM` nem `UPPER`, então "CENTRO", "CENTRO " e "Centro" da mesma cidade viram linhas separadas. No R34, 514 pares cidade + bairro se repetem só por espaço no fim (723 linhas com espaço final) e mais 15 por grafia (caixa, ponto, espaço no meio). **A web não pode normalizar o bairro**, senão o número de linhas e os valores por linha deixam de bater | `GROUP BY CODCIDADE, NOMECIDADE, BAIRROENT` no monitor R34 | R34 |
| 30 | **Com uma só filial de outra base, todas as filiais vão pelo dblink dela (R58a):** marcando as 9 filiais (a 1 é VALE), a consulta principal sai num bloco só, com **todas** as tabelas em `PC*@DBLEPCTIVALE` e `CODFILIAL IN` das 9 — as 8 filiais locais seriam lidas no banco remoto. O %Desp, ao contrário, faz um bloco por filial **sem** dblink nenhum (a filial 1 no banco local). Aqui o dblink nem existe e a apuração para em ORA-02019. **Só ocorre com filiais de outra base** (§9) | `referencia-oficial/R58/monitor_erro.txt` | R58a |
