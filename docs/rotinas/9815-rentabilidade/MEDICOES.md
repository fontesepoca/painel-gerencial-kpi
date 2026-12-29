# 9815 — Rentabilidade · Medições

O que cada cenário rodado na rotina Delphi provou. As regras confirmadas aqui voltam para o
[LEVANTAMENTO_FONTE.md](LEVANTAMENTO_FONTE.md); os arquivos ficam em `referencia-oficial/Rxx/`.

---

## R01 — cenário-base

**Rodado em 17/12/2026, das 10:49:47 às 10:50:53 (66 s).** No log há duas apurações porque o
Apurar foi clicado duas vezes. A outra foi das 10:46:54 às 10:48:45 (97 s). O SQL das duas é
idêntico, e só o tempo muda.

| | |
|---|---|
| Parâmetros | Filial 7 (no combo, sem marcar o agrupamento 1) · FATURAMENTO · LINEAR · 01/11–30/11/2026 · cli. esp. NÃO · deduzir SIM · tipo cliente todos · TV 1,3,5,6,8 · Tempo Real ligado · agrupar **17 - RCA** |
| Arquivos | `R01_print_filtros.png`, `R01_print_resultado.webp`, `R01_export.xlsx` (275 RCAs + rodapé), `R01_monitor.txt` |
| %Despesas | **33,516** |
| Totais | RB 38.903.669,88 · Desc. 2.768.903,84 · Dev. 961.455,64 · ST líq. 3.776.754,00 · **RL 31.396.556,40** · CMV 24.650.437,25 · CMV Dev. 668.257,96 · CMV líq. 23.982.179,29 · **LB 7.414.377,11** · Bonif. 100.317,08 · QDE 2.285.317 · QDE dev. 48.218 · QDE bonif. 8.274 · Peso 1.234.013,19 |

### Sequência de consultas no monitor

1. As filiais e os dblinks (`filiais` × `empresa`): base única.
2. **%Despesas** (linhas 35–74 do log), que é uma consulta à parte:
   - fórmula: `Σ PCLANC.VPAGO ÷ (Σ VLTOTGER do PCNFSAID − Σ PCESTCOM.VLDEVOLUCAO) × 100`;
   - despesa por `DTPAGTO`, sobre as contas do `EPCPARDRE` antes de "TOTAL DAS DESPESAS";
   - na nota fiscal, as condições de venda 1, 3, 5, 6 e 8 e fora dos CFOPs 522, 622, 722, 532, 632 e 732;
   - exclui os clientes com `mostra_dre = 'N'`.
3. Restrição de supervisor: `PCLIB` com `CODTABELA = 7` e `codigon = 9999`. Você tem acesso a todos os RCAs, então não entra filtro.
4. Colunas calculadas: as três leituras de `tab_ger_formula` vieram vazias.
5. **Consulta principal** (linhas 133–346), que é o ramo de faturamento em Tempo Real:
   - o bloco da devolução (`PCNFENT` × `PCMOV`) e o bloco do faturamento (`PCNFSAID` × `PCMOV`), juntados com `union all`, agrupados por `CODRCA, RCA` e ordenados por `RECEITA_LIQUIDA desc`;
   - o %Desp entra como literal: `PERC_LB - 33.516`.
6. Leitura de `tab_grid_control`, depois `INSERT` em `tab_log_exec_rotina` e `COMMIT`.

### O que a consulta principal aplicou

| Filtro | Faturamento | Devolução |
|---|---|---|
| Data | `NFS.DTSAIDA` entre 01 e 30/11 | `NFE.DTENT` entre 01 e 30/11 |
| Filial | `NFS.CODFILIAL IN ('7')` | `NFE.CODFILIAL IN ('7')` |
| Tipo de venda | `NFS.CONDVENDA IN (1,3,5,6,8)` | `nvl(PED.CONDVENDA,1) IN (1,3,5,6,8)` |
| CFOP | 20 CFOPs de saída (5102, 5403, 5405, 6102, 6403…) | 1202, 1411, 1949, 2202, 2411, 2949; `TIPODESCARGA IN ('6','7')` |
| Seção 1601 | **excluída** (`prod.CODSEC <> 1601`) e o CMV zerado | **não excluída**: só o CMV dev. zerado (§10.23) |
| Cliente especial (NÃO) | fora `mostra_dre = 'N'`, salvo `CONDVENDA IN (5,10)` | fora `mostra_dre = 'N'` (por `esp.codcli`) |
| Cancelamento | `NFS.DTCANCEL` e `MV.DTCANCEL` nulos | `MV.DTCANCEL` nulo e `OBS <> 'NF CANCELADA'` |
| Valor | alguma das quatro colunas da nota > 0 | — |
| RCA | `NFS.CODUSUR` | `NFE.CODUSURDEVOL` |

### Fórmulas conferidas linha a linha (275 de 275, tolerância de meio centavo)

| Identidade | Resultado |
|---|---|
| RL = RB − Desc. − Dev. − ST líq. | ✅ 275/275 |
| CMV líq. = CMV − CMV Dev. | ✅ |
| LB = RL − CMV líq. | ✅ |
| %LB: LB ÷ RL × 100; com RL < 0, × −100 (duas linhas, ex.: RL −16,62 → −23,62%) | ✅ |
| %Desc = Desc. ÷ RB; %Dev = Dev. ÷ RB | ✅ |
| %LB−%DE = %LB − 33,516 quando RL > 0, senão 0 | ✅ |
| Pr.CX = RL ÷ (QDE − QDE dev.) | ✅ |
| %MKP = (LB − PIS líq. − COFINS líq.) ÷ CMV líq. | não dá para conferir: PIS e COFINS não são exportados |

### Rodapé

| Coluna | Exibido | Cálculo |
|---|---|---|
| %Desc / %Dev / %LB | 7,117 / 2,471 / 23,615 | razão das somas, ✅ |
| **%MKP** | **1.109,508** | ΣLB ÷ **ΣCMV Dev.** × 100: o defeito §10.7 confirmado. Sobre o CMV líquido daria 30,916 |
| Pz. Médio | 25 | **média simples** das 275 linhas (25,4182) |
| Pr.Unit, Pr.CX, %LB−%DE | vazio | — |

### Pendências do R01

- **Combo 6 - Mostra cli. esp.:** o código tem três itens (0, 1 e 2), e o "NÃO" é o item 1. Falta o
  print do combo aberto para saber os nomes do 0 e do 2.
- **%Despesas:** a fonte confere com o código, mas o valor 33,516 só se prova com uma consulta de
  conferência. Fica para quando a API existir, com uma consulta e uma apuração feitas em sequência,
  porque a base é viva.

---

## R07 — Deduzir devolução = NÃO

**Rodado em 17/12/2026, das 11:04:01 às 11:05:24 (82 s).** O resto é igual ao R01. Arquivos em
`referencia-oficial/R07/`: 273 RCAs mais o rodapé.

| | |
|---|---|
| SQL | o bloco de devolução **some**. O de faturamento e o cabeçalho saem **idênticos** aos do R01 (conferido com `diff`) |
| %Despesas | **33,516**, o mesmo do R01: a consulta do %Desp deduz a devolução sempre (§10.25) |
| Totais | RB 38.903.669,88 e Desc. 2.768.903,84 iguais ao R01 · Dev. 0 · ST líq. 3.878.185,59 · **RL 32.256.580,45** · CMV 24.650.437,25 · CMV Dev. 0 · **LB 7.606.143,20** · Bonif. 100.663,01 · Peso 1.258.037,09 |

**Conferido contra o R01, RCA por RCA (273 em comum):**

| Identidade | Resultado |
|---|---|
| RB, Desc., CMV e QDE iguais aos do R01 | ✅ 273/273 |
| Devolução, QDE dev. e CMV dev. = 0 | ✅ |
| RL = RB − Desc. − ST (agora só o ST da saída) | ✅ |
| ΔRL (R07 − R01) = Dev. − ST da devolução | ✅ 273/273 |
| ΔLB = Dev. − ST da devolução − CMV dev. | ✅ 273/273 |
| %LB−%DE = %LB − 33,516 | ✅ |

**O que a devolução levava junto, e some com NÃO:**
- **ST da devolução:** 101.431,59 no total, que é a diferença de ST líq. entre o R07 e o R01.
- **Bonificação devolvida:** 345,93. O bloco de devolução grava a bonificação negativa, então a coluna "Bonificação" do R01 é líquida de devolução.
- **Peso devolvido:** 24.023,90.

**Dois RCAs somem:** o 6896 e o 5960, que no R01 só tinham devolução (RB = 0).

**Rodapé:**
- **%MKP = 0,000:** o CMV Dev. é zero, e o rodapé divide por ele (§10.7). É a segunda confirmação desse defeito.
- **Pz. Médio = 26:** é a média simples, 25,6044, que muda só porque as linhas são outras.

---

## R02 — Tipo análise = VENDA

**Rodado em 17/12/2026, das 11:12:53 às 11:13:35 (42 s).** O resto é igual ao R01: Situação da venda
`FAT;NAO FAT`. Os arquivos estão em `referencia-oficial/R02/`: 276 RCAs mais o rodapé.

| | |
|---|---|
| SQL | o cabeçalho e o **bloco de devolução saem idênticos aos do R01** (conferido com `diff`). O de faturamento é trocado pelo de **pedidos** (`PCPEDC` × `PCPEDI`, linhas 261–333 do log) |
| Rótulos | "QDE Ven." e "QDE CX Ven." no lugar de "Fat." |
| %Despesas | **33,516**: continua vindo das notas (`PCNFSAID`), mesmo na análise por venda |
| Totais | RB 39.768.549,25 · Desc. 2.784.040,53 · Dev. 961.455,64 (igual ao R01) · ST líq. 3.853.898,79 · **RL 32.169.154,29** · CMV 25.278.084,26 · CMV Dev. 668.257,96 · CMV líq. 24.609.826,30 · **LB 7.559.327,99** · Bonif. 99.996,60 · QDE 2.333.175 · QDE bonif. 13.589 |

**O bloco de pedidos**

| | Pedido (VENDA) | Nota (FATURAMENTO, R01) |
|---|---|---|
| Data | `PED.DATA` | `NFS.DTSAIDA` |
| Cancelamento | `PED.DTCANCEL IS NULL AND PED.POSICAO <> 'C'` | `NFS.DTCANCEL` e `MV.DTCANCEL` nulos |
| CFOP | **sem filtro** | 20 CFOPs de saída |
| Seção 1601 | **entra na receita**, só o CMV é zerado | excluída inteira |
| Receita bruta / venda | `ptabela × qt` / `ROUND(pvenda × qt, 2)`, e **0 na condição 5** | `ptabela × qt` / `ROUND(punit × qt, 2)` |
| CMV | `ROUND((vlcustofin − st − vlfecp) × qt, 2)` | `(custofin ou custofinest − st − vlfecp) × qt` |
| Bonificação | `pvenda × qt` nas condições 5, 6, 11, 12 | `pbonific × qt` |
| PIS / COFINS | **0** (fórmula comentada) | calculados |
| Prazo | `PL.NUMDIAS × pvenda × qt` | `PL.NUMDIAS × (punit + pbonific) × qt` |
| Cobrança | `PED.codcob = COB.codcob` **interno** | externo |
| Cliente especial com "NÃO" | exclui **todos** os do `cliente_especial`, salvo condições 5 e 10 | exclui só `mostra_dre = 'N'` |
| Situação da venda (os dois marcados) | sem filtro de `NUMNOTA`: entram pedidos faturados e em aberto | — |

**Conferido linha a linha (276 de 276):**
- ✅ RL = RB − Desc. − Dev. − ST.
- ✅ LB = RL − CMV líq.
- ✅ %LB.
- ✅ %LB−%DE.
- ✅ Em todos os RCAs a devolução e o CMV dev. são iguais aos do R01.
- **%MKP:** nos 35 RCAs sem devolução, é exatamente LB ÷ CMV líq. A venda não tem PIS nem COFINS, então só os da devolução mexem no MKP; nos outros 241 RCAs a diferença ficou abaixo de 0,0005 ponto em 238.

**Contra o R01:**
- **Receita bruta:** maior em 156 RCAs, menor em 56 e igual em 62. O que faz ela mudar: pedido e nota com datas diferentes, pedidos ainda não faturados, a seção 1601 e os CFOPs fora da lista.
- **RCAs:** 2 só aparecem no R02 e 1 só no R01.

**Rodapé:**
- **%MKP = 1.131,199** = ΣLB ÷ ΣCMV Dev. × 100: é a terceira confirmação do defeito do §10.7.
- **%P.RL = 100,0001** na exportação, por arredondamento. A tela mostra 100,000.

---

## R17 — Tempo Real desligado

**Rodado em 17/12/2026 às 11:24:11.** Parâmetros do R01, com o Tempo Real em **Off**. Os arquivos
estão em `referencia-oficial/R17/`: o print dos filtros, o **print do erro** e o log do monitor. Não há
exportação, porque não houve resultado.

**Resultado:** `[FireDAC][Phys][Ora] ORA-00904: "VLCOFINS_DEV": invalid identifier`, seguido de
`rollback`. É o defeito do §10.1 confirmado: os blocos OFF não projetam ST, PIS e COFINS, e o
agregador soma essas colunas. **Com o Tempo Real desligado, a aba não apura.**

Antes do erro, o monitor mostra:

- **%Despesas:** a mesma consulta e o mesmo valor do Tempo Real. O %Desp **não usa** as tabelas off.
- **Consulta principal:** `tab_ger_fato_dev` mais `tab_ger_fato_fat`, unidos com `TAB_GER_RCA` e `TAB_GER_PRODUTO`. Os dois joins são externos por empresa e filial.
- **Data:** `DATA` da fato, a mesma coluna na devolução e no faturamento.
- **Cliente especial com NÃO:** aplica as **duas** exclusões, todos os do `cliente_especial` **e** os de `mostra_dre = 'N'`. Vale no faturamento e também na devolução. É a terceira variação do mesmo combo, depois do faturamento e da venda em Tempo Real (§10.8).
- **Seção 1601:** o faturamento a exclui no `WHERE`; a devolução só zera o CMV dela, igual ao Tempo Real.
- **Colunas a mais:** a devolução off traz `VLVENDA`, `VLTABELA` e `VLBONIFIC` da fato, e o Tempo Real põe 0 nas duas primeiras.

**Decisão pendente:** se o modo OFF entra na web. Por enquanto, a regra do projeto ("os mesmos
números da 9815") não tem número nenhum a reproduzir aqui.

---

## R19 — agrupar por filial (parcial)

**Rodado em 17/12/2026, das 11:51:41 às 11:52:41 (60 s).** Parâmetros do R01, agrupando só por **1 - Filial**, com o combo em `< TODOS >`.
Os arquivos estão em `referencia-oficial/R19/`.

**Parcial:** o SQL saiu com `CODFILIAL IN ('7')`. O combo de filial só lista as filiais
**marcadas na janela Filiais** do topo da rotina (`UMenu.pas:257`), e só a 7 estava marcada. Por isso o
caminho com várias filiais e vários dblinks ainda não foi medido. **Repetir:** marcar várias filiais
na janela Filiais, de preferência de empresas diferentes, e só então apurar.

**O que já provou:**

| | |
|---|---|
| Linha da filial 7 | RB, Desc., Dev., RL, ST, CMV, CMV Dev., LB, QDE e bonificação **iguais ao centavo aos totais do R01**. A soma dos 275 RCAs é a filial |
| %MKP da linha | **28,525**: o MKP de verdade, (LB − PIS − COFINS) ÷ CMV líq. O rodapé continua 1.109,508 (§10.7) |
| Pz. Médio da linha | **31**: o prazo ponderado da filial. A média simples dos RCAs, no rodapé do R01, era 25 (§10.14) |
| Pr.Unit | 0,0911: divide pelo `qtunit` **máximo** da filial, e no agregado da filial isso não tem significado (§10.13) |
| Estoque | aparece porque há o acesso 20 e nenhum agrupamento de cliente, RCA, geografia ou data: **Vl.Estoque 59.234.569,50**, QDE Est. 5.016.138, %P. Est. 100. Sai de `pchistest` em 30/11/2026, a data final, porque o mês não é o corrente (levantamento §2) |
| SQL | o bloco de estoque entra como terceiro `union all`, só com produto, fornecedor e comprador preenchidos e o resto `null`. As outras dimensões ficam vazias nessa linha |

### R19b — refeito com as filiais 7, 12 e 27 marcadas na janela Filiais

**Rodado em 17/12/2026, das 12:00:20 às 12:02:42 (142 s, dos quais 122 na consulta principal).**
Arquivos `R19b_*` em `referencia-oficial/R19/`. O print dos filtros não veio; o log mostra
`CODFILIAL IN ('7','12','27')`.

| | |
|---|---|
| Dblink | as três filiais estão no mesmo dblink (base única). Saiu **uma** consulta com `IN ('7','12','27')`, sem o `UNION ALL` por dblink. O caminho de vários dblinks (§10.2 e §10.5) **não se mede com estas filiais** |
| Filial 7 | **todas as colunas iguais ao R19 de uma filial só**, exceto %P. Est., %P. RL e %LB−%DE |
| **%Despesas** | **31,291**, contra 33,516 com a filial 7 sozinha. A consulta faz um bloco por filial (na ordem 12, 27, 7) e devolve **um único** percentual: Σdespesas ÷ Σ(venda − dev.) das três |
| **%LB−%DE** | cada filial desconta os mesmos 31,291. A filial 7 passa de **−9,90** sozinha para **−7,68** acompanhada, com o mesmo %LB de 23,615. Defeito novo, §10.27 |
| ST líq. | **0,00** nas filiais 12 e 27 em novembro, contra R$ 3,78 mi na 7 |
| Estoque | 7: 59.234.569,50 · 27: 12.640.587,12 · 12: 7.196.705,04. Total 79.071.861,66, e %P. Est. é a participação de cada uma |
| Rodapé | RB 51.184.449,97 = soma das três ✅ · %LB 22,825 · **%MKP 1.271,222** = ΣLB ÷ ΣCMV Dev. (§10.7, quinta vez) |
| Ordenação | por receita líquida decrescente: 7, 27, 12 |

---

## R20 — agrupar por cliente principal

**Rodado em 17/12/2026, das 12:25:32 às 12:27:36 (124 s, dos quais 71 na consulta principal).**
Parâmetros do R01, só com a filial 7, agrupando por **6 - CLIENTE PRINCIPAL** em vez de 17 - RCA.
Os arquivos estão em `referencia-oficial/R20/`.

| | |
|---|---|
| Linhas | **11.175 clientes principais**, nenhum sem código ou sem nome |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11: **iguais ao R01 ao centavo** |
| Fórmulas | RL = RB − Desc. − Dev. − ST líq. e LB = RL − CMV líq. conferem nas 11.175 linhas |
| Só devolução | **65** principais têm RB 0 e só devolução no mês (ex.: 33413, RL −6,70) |
| RL negativa | **86** linhas. Em todas, %LB−%DE = 0 (regra `RL <= 0 → 0`), e %MKP = 0 quando o CMV líq. é ≤ 0 |
| %Dev. acima de 100 | possível: SUPERMERCADO KI-BOCADA tem 289,365%, porque a devolução do mês (51.093,83) é maior que a venda (17.657,23). O percentual é sobre a RB, sem teto |
| Rodapé | **%MKP 1.109,508**, o mesmo do R01 (§10.7) · **Pz. Médio 23**: a média simples dos 11.175 principais. Com o mesmo dado, o R01 mostrou 25 (média dos RCAs) e o R19, 31 (ponderado). O rodapé do prazo depende do agrupamento (§10.14) |
| %P. RL do rodapé | 99,999: a soma das participações já arredondadas a 3 casas, não 100 |
| %Desp | 33,516, igual ao R01 |

**Sobre a suspeita do §10.9:** o join `CLI.codcliprinc = CLIPRINC.codcli` é interno nos dois blocos e
**em todos os agrupamentos**, não só neste. Então o total igual ao R01 não mostra se algum cliente sem
principal some: se sumir, some nos dois. Para responder, rodar esta consulta:

```sql
SELECT COUNT(*) AS notas, SUM(NFS.VLTOTAL) AS valor
  FROM PCNFSAID NFS, PCCLIENT CLI
 WHERE NFS.CODCLI = CLI.CODCLI
   AND NFS.CODFILIAL = '7'
   AND NFS.DTCANCEL IS NULL
   AND NFS.DTSAIDA BETWEEN DATE '2026-11-01' AND DATE '2026-11-30'
   AND (CLI.CODCLIPRINC IS NULL
        OR NOT EXISTS (SELECT 1 FROM PCCLIENT P WHERE P.CODCLI = CLI.CODCLIPRINC));
```

**Resultado da consulta (17/12/2026):** **0 notas.** Na filial 7, em novembro de 2026, todo cliente com
nota tem um cliente principal válido. O join interno não perde nada na Época, e a web pode replicá-lo
sem diferença de número.

---

## R21 — agrupar por cliente, CNPJ e categoria

**Rodado em 17/12/2026, das 12:39:01 às 12:40:52 (111 s, dos quais 74 na consulta principal).**
Parâmetros do R01, só com a filial 7, agrupando por **7 - CLIENTE**, **7.1 - CNPJ/CPF** e **7.2 - Categoria Cliente**.
Os arquivos estão em `referencia-oficial/R21/`.

| | |
|---|---|
| SQL | marcar 7.1 e 7.2 acrescenta colunas ao `GROUP BY`: `CODCLI, CLIENTE, CGCENT, CODCATCLI, CATEGCLI`. CODCATCLI é `PCCLIENT.LISTAPLPAG`, e CATEGCLI vem de `TAB_CATEGORIA_CLI.DESCRICAO` por join externo em `SIGLA` |
| Linhas | **12.977 clientes**, cada código uma vez só (o CNPJ e a categoria não abrem o cliente em mais de uma linha) |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11: **iguais ao R01 ao centavo** |
| CNPJ/CPF | sai formatado, como está no cadastro (`05.159.973/0049-3…`): 12.081 com 14 dígitos e 896 com 11 |
| Categoria | todas preenchidas. RB por categoria: A OURO 20.161.996,43 · D COMUM 14.142.509,03 · E "CPF ou CNPJ (Fundacao < 1ano)" 2.647.054,86 · B PRATA 1.950.446,97 · C BRONZE 1.662,59 |
| Só devolução | 77 clientes com RB 0 |
| Rodapé | %MKP 1.109,508 (§10.7) · **Pz. Médio 24**, a média simples de 12.977 clientes: o quarto valor diferente para o mesmo dado (§10.14) · %P. RL 99,999 |
| %Desp | 33,516, igual ao R01 |

---

## R22 — agrupar por produto

**Rodado em 17/12/2026, das 12:46:00 às 12:48:06 (126 s, dos quais 87 na consulta principal).**
Filial 7, novembro de 2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real
ligado, agrupando só por **18 - PRODUTO**. Os arquivos estão em `referencia-oficial/R22/`.

| | |
|---|---|
| Linhas | **5.508 produtos** |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11: **iguais ao R01 ao centavo**. As fórmulas de RL e LB conferem em todas as linhas |
| Estoque | o bloco de estoque entra, porque produto não é agrupamento que o esconda (§8). Total **59.234.569,50** e QDE Est. 5.016.138, iguais ao R19 |
| Só estoque | **596** produtos sem venda nem devolução no mês aparecem só pelo estoque, com RB 0 |
| Sem estoque | 240 produtos com movimento e Vl.Estoque 0 |
| Só devolução | 13 produtos |
| **Desconto negativo** | **731** produtos. Abat./Desc. = RB − venda, e a venda (`ROUND(punit × qt, 2)`) passa da RB (`ptabela × qt`) quando se vende acima do preço de tabela. Na maioria é arredondamento de centavos (SODA CAUST 5798: −0,19), mas há casos reais (AP B PRESTO 51158: −1.765,57). A rotina mostra o negativo sem tratar |
| ST líq. negativo | 18 produtos: o ST devolvido passa do ST faturado (SODA CAUST 5798: −16,18) |
| Pr.CX | RL ÷ (QDE − QDE Dev.) confere em todas as linhas. Por produto, o `max(qtunit)` é o qtunit do próprio produto, e o Pr.Unit passa a ter significado (§10.13 só pesa nos agregados) |
| Seção 1601 | **nenhum** produto com venda e CMV zero. Esperado: o bloco de faturamento tira a 1601 no `WHERE`, e no mês não houve devolução da 1601 (nenhuma linha só de devolução com CMV Dev. 0) |
| Rodapé | %MKP 1.109,508 (§10.7) · Pz. Médio **22,819** no export (média simples de 5.508 linhas, incluindo as 596 com prazo 0 por não terem venda): o quinto valor para o mesmo dado (§10.14) · %P. Est. 100,0001 e %P. RL 100,0003 por soma de arredondamentos |
| %Desp | 33,516 |

**Rótulos Pr.CX, Pr.Unit e QDE CX Fat. (§10.13), medidos por produto:**

| Produto | QDE Fat. | QDE CX Fat. | Pr.CX | Pr.Unit |
|---|---|---|---|---|
| 20180 ISQUEIRO BIC MAXI 50X1UN | 2.103 | 350,5 (÷ 6) | 244,02 | 4,88 (÷ 50) |
| 5798 SODA CAUST 12X1000G | 662 | 662 | 331,58 | 27,63 (÷ 12) |
| 55043 AMAC DOWNY 1LT | 18.784 | 1.565,3 (÷ 12) | 18,98 | 18,98 (÷ 1) |

- **"Pr.CX" não é o preço da caixa da coluna "QDE CX Fat.".** Ele é a RL dividida pela quantidade vendida
  (`PCMOV.QT`), ou seja, o preço da **unidade de venda**: o display de 50 isqueiros sai a 244,02.
- **"QDE CX Fat."** divide a mesma quantidade por `qtunitcx`, a caixa de embarque (6 displays).
- **"Pr.Unit"** divide o Pr.CX por `qtunit`, e dá o preço do item avulso (4,88 o isqueiro).
- Com os rótulos atuais, Pr.CX × QDE CX Fat. **não** dá a RL. A web reproduz os números; os rótulos
  ficam como estão: em 17/12/2026 o Gabriel decidiu manter "Pr.CX" (Preço caixa) na web (§10.13).
- **Peso Br.** = QDE × `pesobruto` do produto, menos o peso devolvido.

## R23 — agrupar por departamento

**Rodado em 17/12/2026, das 14:38:10 às 14:41:23 (193 s, dos quais 172 na consulta principal).**
Filial 7, novembro de 2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real
ligado, agrupando só por **19 - DEPARTAMENTO**. Os arquivos estão em `referencia-oficial/R23/`.

| | |
|---|---|
| Linhas | **12 departamentos** |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11: **iguais ao R01 ao centavo**. As fórmulas de RL e LB conferem nas 12 linhas |
| Estoque | entra (§8). Total **59.234.569,50** e QDE Est. 5.016.138, iguais ao R19 e ao R22. O depto 3 (PERFUMARIA / HIG.PESSOAL) tem 51,3% do estoque e 40,1% da RL |
| **Depto 16 (BRINDES MARKETING)** | aparece com tudo zerado, exceto QDE Dev. 12, Bonificação −0,12 e Peso Br. −0,2: devolução de brinde com `punit` 0 e `pbonific` 0,01. O depto 16 sai **só do estoque** (`DEP.codepto <> 16`); faturamento e devolução não o excluem. Estoque 0, como esperado |
| %LB−%DE | negativo nos 11 departamentos com venda (de −4,47 a −12,95); o depto 16 dá 0 porque a RL é ≤ 0 (`CASE WHEN RECEITA_LIQUIDA <= 0 THEN 0`) |
| Pr.CX / Pr.Unit | Pr.CX = RL ÷ (QDE − QDE Dev.) confere. O Pr.Unit divide pelo **maior** `qtunit` do departamento (§10.13) e não significa nada no agregado: MERCEARIA 8,13 ÷ 154 = 0,0528 |
| Rodapé | %MKP 1.109,508 (§10.7) · Pz. Médio **26,083** no export: média simples das 12 linhas, **incluindo o zero do depto 16** (sem ele seria 28,45) — o sexto valor para o mesmo dado (§10.14) · QDE CX Fat. 224.430,03 (o print corta o primeiro dígito) |
| %Desp | 33,516 |

## R24 — agrupar por seção

**Rodado em 17/12/2026, das 14:47:48 às 14:49:43 (115 s, dos quais 105 na consulta principal).**
Filial 7, novembro de 2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real
ligado, agrupando só por **20 - SEÇÃO**. Os arquivos estão em `referencia-oficial/R24/`.

| | |
|---|---|
| Linhas | **68 seções** |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11: **iguais ao R01 ao centavo**. As fórmulas de RL e LB conferem nas 68 linhas |
| Estoque | 59.234.569,50 e QDE Est. 5.016.138, iguais ao R19, R22 e R23 |
| **Seção 1601 (BRINDES NAO PAGOS)** | aparece, mas **só pela devolução**: QDE Dev. 12, Bonificação −0,12, Peso Br. −0,2 e todo o resto zero. O faturamento tira a seção no `WHERE` (`prod.CODSEC <> 1601`); a devolução não a tira, só zera o CMV dela por `CASE` (§10.20, §10.23). É a mesma linha do depto 16 no R23. Nenhuma seção com venda tem CMV zero |
| Só estoque | **1001 INFORMÁTICA**: Vl.Estoque 930,20 e nenhum movimento no mês |
| Desconto negativo | 1 seção: 317 CUIDADOS COM CABELO KIDS, Abat./Desc. −165,05 (venda acima da tabela, como no R22) |
| ST líq. negativo | nenhuma seção (os 18 produtos do R22 se compensam no agregado) |
| Rodapé | %MKP 1.109,508 (§10.7) · Pz. Médio **26,529** no export: média simples das 68 linhas, com as duas zeradas (1601 e 1001) dentro; sem elas seria 27,333 — o sétimo valor para o mesmo dado (§10.14) |
| %Desp | 33,516 |

## R25 — agrupar por categoria e sub-categoria

**Rodado em 17/12/2026, das 14:58:16 às 15:01:27 (191 s, dos quais 169 na consulta principal).**
Filial 7, novembro de 2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real
ligado, agrupando por **21 - CATEGORIA** e **22 - SUB-CATEGORIA**. Os arquivos estão em `referencia-oficial/R25/`.

| | |
|---|---|
| Linhas | **192** |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11: **iguais ao R01 ao centavo**. As fórmulas de RL e LB conferem nas 192 linhas. Nenhum código de categoria repetido: o join só por `codcategoria` não multiplicou linhas |
| Estoque | 59.234.569,50, igual ao R19, R22, R23 e R24 |
| **Sub-categoria** | **vazia nas 192 linhas** (código e descrição). O agrupamento 22 não muda nada: cada linha é uma categoria. **Causa: cadastro** — dos 65.633 produtos, só 1 tem `codsubcategoria`, e ele não casa com `PCSUBCATEGORIA` (754 linhas). 12.167 produtos não têm nem categoria (§10.28) |
| Categoria nula | 1 linha sem categoria: estoque 1.269.320,42, RB 361.500,29, RL 321.607,53, QDE Dev. 218. A devolução de brinde (1601 / depto 16) que aparecia sozinha no R23 e no R24 não aparece como linha própria aqui — deve ter caído nesta |
| Só estoque | 3 categorias: 30303 CREME FINALIZADORES (50,20), 80102 ESPUMANTES (5.974,95), 80105 LICORES (3.488,73) |
| Desconto negativo | 7 categorias, a maior 31201 SABONETES LIQUIDOS (−1.626,88); o print mostra 40301 SACOS como (53,05) entre parênteses |
| ST líq. negativo | 1: 40909 TECIDO (−39,31) |
| Rodapé | %MKP 1.109,508 · Pz. Médio **25,786** no export (média simples de 192 linhas, com as 3 de só estoque) — o oitavo valor (§10.14) |
| %Desp | 33,516 |

## R26 — agrupar por fornecedor principal

**Rodado em 17/12/2026, das 15:12:09 às 15:14:06 (117 s, dos quais 101 na consulta principal).**
Filial 7, novembro de 2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real
ligado, agrupando só por **4 - FORNEC PRINC**, sem o botão Exclusivo. Os arquivos estão em `referencia-oficial/R26/`.

| | |
|---|---|
| Linhas | **220 fornecedores principais**, nenhum código repetido |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11: **iguais ao R01 ao centavo**. As fórmulas de RL e LB conferem nas 220 linhas |
| Estoque | 59.234.569,50, igual aos cenários anteriores |
| Sem fornecedor principal | **nenhuma linha**: todo produto com movimento ou estoque tem `codfornecprinc` que casa com `PCFORNEC` (o join é externo, então uma linha nula apareceria) |
| Fornecedor 3478 | não dá para ver aqui: a exclusão do estoque é pelo fornecedor **do produto** (`PROD.codfornec <> 3478`), e a grade agrupa pelo **principal**. O R28 (5 - Fornecedor) também não mostra o 3478: ele não teve movimento na filial 7 no mês |
| Concentração | 29 PROCTER & GAMBLE: 33,19% da RL e 35,26% do estoque |
| Só estoque | **30** fornecedores sem movimento no mês |
| Desconto negativo | 27 fornecedores; o print mostra 1001 J R S COMERCIO com (0,33) e ST líq. (16,18) |
| ST líq. negativo | 2 fornecedores |
| Rodapé | %MKP 1.109,508 · Pz. Médio **21,841** no export (média simples de 220 linhas, com as 30 de só estoque) — o nono valor (§10.14) |
| %Desp | 33,516 |

## R27 — fornecedor principal com o botão Exclusivo

**Rodado em 17/12/2026.** Mesmo cenário do R26 (filial 7, nov/2026, só **4 - FORNEC PRINC**), clicando
antes no botão **Exclusivo**. Os arquivos estão em `referencia-oficial/R27/`.

- O clique dispara `select codfornecprinc from tab_ger_fornec_exclusivo where codfilial in (7)` (monitor,
  15:20:32 e de novo às 15:21:00), mas **o campo de filtro continua vazio**: nada visível acontece.
- A apuração (15:38:21 às 15:40:18) saiu **idêntica ao R26**, célula por célula nas 220 linhas: sem filtro,
  o Exclusivo não restringiu nada.
- **Causa: cadastro.** Consulta de 17/12/2026: `tab_ger_fornec_exclusivo` tem **0 linhas** em toda a base da Época. O botão funciona, mas não há o que trazer; o cenário não é testável aqui. Medir no Minas Rural, se lá houver cadastro.

## R28 — agrupar por fornecedor

**Rodado em 17/12/2026, das 15:47:49 às 15:49:44 (115 s, dos quais 101 na consulta principal).**
Filial 7, novembro de 2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real
ligado, agrupando só por **5 - FORNECEDOR**. Os arquivos estão em `referencia-oficial/R28/`.

| | |
|---|---|
| Linhas | **227 fornecedores**, nenhum código repetido (7 a mais que os 220 principais do R26) |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11: **iguais ao R01 ao centavo**. As fórmulas de RL e LB conferem nas 227 linhas |
| Estoque | 59.234.569,50, igual aos cenários anteriores |
| Fornecedor × principal | o principal 29 PROCTER & GAMBLE do R26 (RL 10.420.659,74) se abre aqui em 815 GILLETTE (6.878.243,93), 29 PROCTER (2.216.860,89), 2453 PROCTER (1.325.554,91), que somam exatamente a RL do principal |
| Fornecedor 3478 | **não aparece**: sem venda nem devolução na filial 7 no mês, e o estoque dele é excluído (`PROD.codfornec <> 3478`). **A exclusão é real:** consulta de 17/12/2026 mostra 13 produtos dele com R$ 638.804,58 em `pchistest` na filial 7 em 30/11/2026 (sem os outros filtros do bloco de estoque), valor que a grade não mostra |
| Só estoque | 32 fornecedores |
| Desconto negativo / ST negativo | 27 / 2 fornecedores, como no R26 |
| Rodapé | %MKP 1.109,508 · Pz. Médio **21,802** no export — o décimo valor (§10.14) |
| %Desp | 33,516 |

## R29 — agrupar por comprador

**Rodado em 17/12/2026, das 16:00:31 às 16:02:24 (113 s, dos quais 99 na consulta principal).**
Filial 7, novembro de 2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real
ligado, agrupando só por **3 - COMPRADOR**. Os arquivos estão em `referencia-oficial/R29/`.

| | |
|---|---|
| Linhas | **9 compradores**: 4 com venda e 5 só com estoque (ADM 9024: 5,45 · 1002300: 28,34 · 28 FILIPE: 1.401,44 · 36 CELIO: 1.302,68 · 1002423: 271,56) |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11: **iguais ao R01 ao centavo**. As fórmulas de RL e LB conferem |
| Estoque | 59.234.569,50; 183 PEDRO VB tem 53,7% do estoque e 42,6% da RL |
| Acesso 21 | o SQL **não** tem `COD_COMPRADOR = matrícula`, e aparecem todos os compradores: o usuário 4893 tem o acesso 21 (§8). O join do comprador é interno, e mesmo assim nada se perdeu |
| Rodapé | %MKP 1.109,508 · Pz. Médio **12,778**: média simples de 9 linhas, 5 delas com prazo 0. Sem elas seria 28,75. É o caso mais forte do defeito §10.14 |
| %Desp | 33,516 |

## R30 — agrupar por UF

**Rodado em 17/12/2026, das 16:12:40 às 16:14:26 (106 s, dos quais 94 na consulta principal).**
Filial 7, novembro de 2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real
ligado, agrupando só por **9 - UF**. Os arquivos estão em `referencia-oficial/R30/`.

| | |
|---|---|
| Linhas | **1: MG**. Nenhuma linha com UF nula: todo cliente da filial 7 com venda ou devolução no mês tem cidade em MG |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11: **iguais ao R01 ao centavo** |
| Estoque | **some**: o SQL não tem o bloco do `pchistest`, e a grade não tem Vl.Estoque, QDE Est. nem %P. Est. UF vem do cliente (`CID.uf`), e estoque não tem cliente — a mesma regra do R20/R21 |
| Rodapé | %MKP **1.109,508** contra **28,525** na única linha: com uma linha só, o defeito §10.7 fica escancarado, porque o rodapé deveria repetir a linha · Pz. Médio **31**, igual à linha e ao agrupamento por filial: com uma linha, média simples e ponderada coincidem |
| %Desp | 33,516 |

## R31 — agrupar por região

**Rodado em 17/12/2026, das 16:19:43 às 16:21:19 (96 s, dos quais 82 na consulta principal).**
Filial 7, novembro de 2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real
ligado, agrupando só por **11 - REGIÃO**. Os arquivos estão em `referencia-oficial/R31/`.

| | |
|---|---|
| Linhas | **5 regiões**: 1 MINAS GERAIS (RL 18.029.654,01; 57,4%) · 49 DISTRIBUICAO P&G (10.395.562,17) · 20 SUPERMERCADOS BH (1.589.937,06) · 90 ECOMMERCE EPOCA MG (1.357.456,72) · 68 TRANSF EPC F7 > MG C/ ST (23.946,44) |
| Origem | a região é a do **item da nota** (`MV.numregiao = REG.numregiao`, nos dois blocos), não a do cadastro do cliente. Por isso a P&G aparece como região de preço própria |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11: **iguais ao R01 ao centavo** |
| Estoque | some, como no R30: não há bloco do `pchistest` no SQL |
| Região 68 | transferência faturada como venda: RB 24.575,04, desconto **negativo** (−1,46), LB **0,02**, %MKP −0,156, Pz 7. Sai a preço de custo e entra no total como qualquer venda. Comportamento da 9815, a web replica |
| Rodapé | %MKP 1.109,508 (§10.7) · Pz. Médio **26** na tela, **26,4** no export: média simples das 5 regiões (§10.14) |
| %Desp | 33,516 |

## R32 — agrupar por praça

**Monitor de 17/12/2026, das 16:54:49 às 16:56:20 (91 s, dos quais 77 na consulta principal).**
O print do resultado é de uma apuração anterior (barra de status: 16:51:25 a 16:53:11), com os
mesmos filtros; a primeira linha e o rodapé do print conferem com o export. Filial 7, novembro de
2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real ligado, agrupando só
por **10 - PRAÇA**. Os arquivos estão em `referencia-oficial/R32/`.

| | |
|---|---|
| Linhas | **800 praças**; a maior é 714 REGIAO ARAUJO (RL 1.787.837,99; 5,694%). Nenhuma sem praça: o join `CLI.codpraca = PCA.codpraca` é interno |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11: **iguais ao R01 ao centavo**. As fórmulas de RL e LB conferem nas 800 linhas |
| Estoque | some: praça vem do cliente, como no R30 e no R31 |
| RL negativa | 3 praças. 747 DOM SILVERIO e 333 BAMBUI só têm devolução (RB 0). **61 POMPEU** vendeu 42.586,85 e recebeu 46.811,23 de devolução: RL −7.491,41, mas LB **+2.398,64** (o CMV devolvido, 37.412,28, passa do CMV da venda) e %LB **+32,019**, porque com RL negativa a fórmula multiplica por −100 |
| Desconto negativo | 4 praças; a maior é 933 FUTURA DISTRIBUIDORA (−1,46), a transferência que no R31 apareceu como região 68 |
| Rodapé | %MKP 1.109,508 (§10.7) · Pz. Médio **25** na tela, **25,067** no export: média simples das 800 praças, com as 2 de prazo 0 dentro (§10.14) |
| %Desp | 33,516 |

## R33 — agrupar por rota

**Rodado em 17/12/2026, das 17:12:58 às 17:14:38 (100 s, dos quais 89 na consulta principal).**
Print, export e monitor da mesma apuração. Filial 7, novembro de 2026, faturamento, linear, cli.
esp. NÃO, deduzir devolução SIM, Tempo Real ligado, agrupando só por **12 - ROTA**. Os arquivos
estão em `referencia-oficial/R33/`.

| | |
|---|---|
| Linhas | **107 rotas**. A rota vem da praça do cliente (`PCA.rota = ROTA.codrota`, join interno): nenhuma linha sem rota |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11: **iguais ao R01 ao centavo**. As fórmulas de RL e LB conferem nas 107 linhas |
| Estoque | some, como no R30 a R32 |
| Maior rota | 999 ENTREGAS AGENDADAS: RL 1.787.837,99, **idêntica, coluna a coluna, à praça 714 REGIAO ARAUJO do R32**. No mês, só essa praça teve movimento nessa rota |
| RL negativa | nenhuma: a devolução de POMPEU (R32) se dilui na rota |
| Desconto negativo | 1: rota 68 FUTURA (−1,46), a transferência do R31 |
| Rodapé | %MKP 1.109,508 (§10.7) · Pz. Médio **28** na tela, **28,056** no export: média simples das 107 rotas (§10.14) |
| %Desp | 33,516 |

## R34 — agrupar por cidade e bairro

**Rodado em 17/12/2026, das 17:21:23 às 17:23:18 (115 s, dos quais 91 na consulta principal).**
Print, export e monitor da mesma apuração. Filial 7, novembro de 2026, faturamento, linear, cli.
esp. NÃO, deduzir devolução SIM, Tempo Real ligado, agrupando por **13 - CIDADE** e **14 - BAIRRO**.
Os arquivos estão em `referencia-oficial/R34/`.

| | |
|---|---|
| Linhas | **6.055** pares cidade + bairro, em 779 cidades. A grade traz três colunas: CODCIDADE, NOMECIDADE e BAIRROENT. Nenhum bairro vazio |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11: **iguais ao R01 ao centavo**. As fórmulas de RL e LB conferem nas 6.055 linhas |
| Estoque | some: cidade e bairro vêm do cliente |
| Bairro sem normalização | o agrupamento usa o texto cru de `CLI.BAIRROENT`. 514 pares se repetem só por espaço no fim ("CENTRO" e "CENTRO "), e mais 15 por grafia ("Centro", "N. SRA DE FATIMA" × "N. SRA. DE FATIMA", "PASSATEMPO" × "PASSA TEMPO "). Ver §10.29: a web agrupa igual, sem `TRIM` |
| RL negativa | 43 linhas, somando −67.413,69; 26 delas só têm devolução |
| Rodapé | %MKP 1.109,508 (§10.7) · Pz. Médio **24,635** no export: média simples das 6.055 linhas (§10.14) |
| %Desp | 33,516 |

## R35 — agrupar por gerente geral e gerente de área

**Rodado em 18/12/2026, das 09:20:33 às 09:22:07 (94 s, dos quais 81 na consulta principal).**
Print, export e monitor da mesma apuração. Filial 7, novembro de 2026, faturamento, linear, cli.
esp. NÃO, deduzir devolução SIM, Tempo Real ligado, agrupando por **15 - GERENTE GERAL (GG)** e
**16 - GERENTE DE ÁREA (GA)**. Os arquivos estão em `referencia-oficial/R35/`.

| | |
|---|---|
| Linhas | **24** pares GG + GA, em **8 gerentes gerais**. Cada GA aparece debaixo de um GG só, e nenhuma linha sem GG (o join `GA.codgerente = GER.codgerente` é externo, mas não sobrou ninguém sem gerente) |
| Por GG (RL) | 12 ATACADO - EMERSON 10.850.029,61 · 11 ATACADO - JOAO B. 9.869.162,26 · 20 GG P&G (F7) TOP CONTAS 7.685.336,65 · 10 GG P&G (F7) VAREJO BH 1.278.205,95 · 18 GG P&G (F7) VAREJO NORTE 1.031.828,74 · 16 GG PASTA MISTA (F7) 553.159,91 · 23 ECOMMERCE EPOCA MG 94.446,64 · 4 DIRETORIA 34.386,64 |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11: **iguais ao R01 ao centavo**. As fórmulas de RL e LB conferem nas 24 linhas |
| Acesso | o log só tem a checagem `PCLIB.CODTABELA = 7 ... codigon = 9999`, e o SQL principal **não** filtra supervisor: o usuário 4893 vê todos. Sem esse acesso, a rotina restringiria aos supervisores liberados em `PCLIB` (não medido) |
| Só devolução | 2 GAs com RB 0: 6108 GUILHERME HENRIQUE (RL −16,62) e 120 TRIANGULO MINEIRO - MARCUS VINICIUS (RL −213,14) |
| Estoque | some: GG e GA vêm do RCA da nota |
| Rodapé | %MKP 1.109,508 (§10.7) · Pz. Médio **25,917** no export: média simples das 24 linhas, com as 2 de prazo 0 (§10.14) |
| %Desp | 33,516 |

## R36 — agrupar por data e por dia da semana

**Duas apurações em 18/12/2026, sem fechar a rotina:** A (**24 - DATA**) das 09:26:53 às 09:28:40,
94 s na consulta principal; B (**25 - DIA SEMANA**) das 09:31:07 às 09:32:47, 88 s. Filial 7,
novembro de 2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real ligado.
Os arquivos estão em `referencia-oficial/R36/`, com prefixo `R36A_data` e `R36B_diasemana`.

| | |
|---|---|
| Totais | nas duas: RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11, **iguais ao R01 ao centavo** |
| A: linhas | **23 datas**, de 03/11 a 30/11. Só aparecem dias com movimento: nenhum domingo, nem 02/11 (feriado) nem 21/11. Nenhuma data fora do período: estoque não entra |
| A: ordem | `ORDER BY DATA`, não por RL como nos outros agrupamentos, e o gráfico vira **de linha** ("Gráfico em Linha") |
| A: RL negativa | 03/11 (RB 18.450,18 contra 30.902,41 de devolução: RL −10.405,49) e 16/11 (RL −173,19, devolução de 94% da RB) |
| B: linhas | **6 dias**, sem domingo, rotulados em português com acento ("Terça", "Sábado"): o rótulo vem de um `DECODE(TO_CHAR(data,'D'), 1,'Domingo', ..., 7,'Sábado')` escrito no SQL, então só o **número** do dia depende do NLS (`NLS_TERRITORY`), não o nome |
| A × B | somando as datas de A por dia da semana (calculado da própria data, domingo = 1), cada uma das 6 linhas de B bate **ao centavo** em RB, desconto, devolução, RL, ST, CMV, CMV dev., LB, QDE e QDE dev. O NLS da base numera domingo = 1, como o `DECODE` supõe |
| Rodapé | %MKP 1.109,508 nas duas (§10.7) · Pz. Médio **29,174** em A (23 linhas) e **31,333** em B (6 linhas): média simples (§10.14) |
| %Desp | 33,516 |

Para a web: `TO_CHAR(data,'D')` numera os dias conforme o `NLS_TERRITORY` da sessão. A sessão do
ODP.NET pode não ter o mesmo território da 9815, e aí "Segunda" sairia como "Terça". A API deve
calcular o dia de forma independente do NLS (por exemplo, `TRUNC(data) - TRUNC(data,'IW')`, que
dá 0 para segunda em qualquer território) e montar o mesmo rótulo.

## R37 — agrupar por número de pedido e por número de NF

**Duas apurações em 18/12/2026, sem fechar a rotina, só a semana de 01/11 a 07/11/2026:**
A (**27 - NÚMERO PEDIDO**) das 09:50:35 às 09:51:23, 22 s na consulta principal; B
(**28 - NÚMERO DE NF**) das 09:53:24 às 09:54:07, 24 s. Filial 7, faturamento, linear,
cli. esp. NÃO, deduzir devolução SIM, Tempo Real ligado. Arquivos em `referencia-oficial/R37/`.
O print do resultado de B veio de uma reapuração idêntica, das 09:58:23 às 09:59:14
(`R37B_nf_print_resultado_reapuracao.webp`), não da mesma execução da exportação. Rodapé e as 15
primeiras notas do print batem com a exportação das 09:53:24 ao centavo.

| | |
|---|---|
| Totais | iguais nas duas: RB 5.872.188,77 · desc. 327.862,38 · dev. 104.543,78 · RL 4.965.026,66 · ST 474.755,95 · CMV líq. 3.720.141,02 · LB 1.244.885,64. Sem referência de R01 para a semana; as fórmulas RL e LB fecham em todas as linhas das duas |
| %Desp | **46,660** (só a semana; o mês dá 33,516) |
| A: linhas | **5.352 pedidos**: 5.153 com venda, 198 só com devolução (R$ 102.262,48) e 21 com venda e devolução na mesma semana (R$ 2.281,30 de devolução) |
| A: pedido 0 | a devolução cujo item não aponta pedido (`MV.numped` da entrada) cai numa linha **0**, com R$ 11.805,02 de devolução e nenhuma venda. Não vem vazia nem `NULL` |
| B: linhas | **5.403 notas**: 5.153 de venda e 249 de devolução (notas de entrada, R$ 104.543,78). Nenhum número coincide entre nota de saída e nota de entrada, então nenhuma linha mistura venda e devolução |
| Pedido × nota | as 5.153 linhas de venda de A e de B têm exatamente os mesmos valores de RB: **na semana, cada pedido virou uma nota só e cada nota tem um pedido só** |
| Ordem | por RL decrescente nas duas; o maior pedido (6890000585, RL 306.129,32) é a maior nota (6713740) |
| RL negativa | 312 pedidos e 363 notas (as de devolução) |
| Desconto negativo | 579 linhas nas duas, a maioria de centavos (−0,02, −0,16), algumas maiores (−21,91) |
| Rodapé | %MKP 1.741,849 (§10.7) · Pz. Médio **22,497** em A e **22,285** em B: média simples das linhas (§10.14), por isso difere entre as duas mesmo com os mesmos totais |

Para a web: a nota de devolução é a nota **de entrada** (`PCNFENT.numnota`), e o pedido dela vem
do item (`PCMOV.numped`), que pode ser 0. Agrupar por pedido junta, no mesmo número, a venda e a
devolução daquele pedido; agrupar por nota nunca junta.

## R38 — agrupar por motivo

**Apuração em 18/12/2026, das 10:09:47 às 10:11:31** (87 s na consulta principal). Filial 7,
novembro de 2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real ligado,
só **34 - MOTIVO** marcado. Arquivos em `referencia-oficial/R38/`.

| | |
|---|---|
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11, **iguais ao R01 ao centavo**; fórmulas fecham nas 28 linhas |
| Colunas de grupo | o 34 agrupa por **três** campos: `CODMOTIVO, MOTIVO, CULPARCA`. CULPARCA é o `PCTABDEV.ESTORNACOMISSAO` (S/N), que a grade mostra numa coluna estreita "CU" |
| Venda | **uma linha** com código, motivo e culpa vazios (`null` na parte de saída do SQL): RB 38.903.669,88, devolução 0, RL 32.256.580,45, LB 7.606.143,20. %P. RL dessa linha é **102,739**, acima de 100, porque as outras são negativas |
| Devolução | **27 motivos**, todos com RB 0 e RL negativa, somando exatamente a devolução do mês, **961.455,64**. Não há devolução sem motivo: nenhuma linha de motivo vazio com devolução |
| Maiores | 117 NF VIRTUAL LOGÍSTICA 235.387,68 · 43 DESACORDO COM O PEDIDO 212.456,03 · 7 MERCADORIA NÃO SOLICITADA 126.265,38 |
| Culpa do RCA | S soma 482.958,14 (9 motivos), N soma 478.497,50 (18 motivos) |
| Texto cru | "6 - PEDIDO DUPLICADO " vem com espaço no fim, como está no cadastro (mesma regra do §10.29: não normalizar) |
| Ordem | por RL decrescente: a venda primeiro, depois do motivo com menor devolução para o de maior |
| Rodapé | %MKP 1.109,508 (§10.7) · Pz. Médio **1,107**: média simples das 28 linhas, 27 delas com Pz 0, porque devolução não tem prazo (§10.14). É o caso mais extremo até agora: a linha da venda tem Pz 31 |
| %Desp | 33,516 |

## R39 — agrupar por cobrança, plano, origem e tipo de venda

**Quatro apurações em 18/12/2026, sem fechar a rotina**, filial 7, novembro de 2026,
faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real ligado, combo do 33 em
1,3,5,6,8. Um único log de monitor cobre as quatro (`R39_monitor_ABCD.txt`). Arquivos em
`referencia-oficial/R39/`.

| Apuração | Marcado | Horário | `GROUP BY` | Linhas |
|---|---|---|---|---|
| A | 30 - COBRANÇA | 10:17:17–10:19:28 | `CODCOB, COBRANCA` | 14 |
| B | 32 - PLANO DE PAGAMENTO | 10:23:47–10:25:22 | `CODPLPAG, PLANOPG` | 31 |
| C | 31 - ORIGEM DA VENDA | 10:28:02–10:30:06 | `ORIGEMPED` | 4 |
| D | 33 - TIPO DE VENDA | 10:30:56–10:32:45 | `CONDVENDA` | 3 |

**Totais iguais ao R01 ao centavo nas quatro** (RB 38.903.669,88 · dev. 961.455,64 · RL
31.396.556,40 · LB 7.414.377,11), e as fórmulas fecham em todas as linhas.

| | |
|---|---|
| De onde vem a chave | na venda, cobrança, plano e tipo vêm da **nota** (`NFS.CODCOB`, `NFS.CODPLPAG` — este por junção obrigatória —, `NFS.CONDVENDA`); a origem vem do **pedido** (`PED.ORIGEMPED`). Na devolução, as quatro vêm do **pedido** (`PED.codcob`, `PED.CodPlPag`, `PED.CONDVENDA`, `PED.ORIGEMPED`), ligado por `MV.numped = PED.numped (+)` |
| Devolução sem pedido | quando o item devolvido não acha pedido, as quatro chaves ficam nulas: **uma linha só de devolução com R$ 84.081,21** (QDE dev. 2.711, RL −83.392,28, LB −17.713,51), **igual nas quatro apurações**. Em A, B e D a chave sai **vazia**; em C sai **NAO IDENTIFICADO**, porque o `DECODE(NVL(ORIGEMPED,''),...)` tem esse valor por padrão |
| Filtro do tipo de venda na devolução | a devolução sem pedido entra porque o filtro é `nvl(PED.CONDVENDA,1) IN (1,3,5,6,8)`: pedido ausente conta como tipo 1, mas a **coluna** CONDVENDA continua nula, por isso não se junta à linha "1" em D |
| A: cobrança | Bradesco 237 (RL 16.569.834,14) e Itaú 341 (13.687.024,92) somam 96% da RL. **BNF - BONIFICACAO**: RB 107.359,82 com desconto de 100%, RL −10.002,17 (só a ST) |
| B: plano | 31 planos; o plano **0 é real** ("A - .A VISTA (F7)", RB 1.166.898,64), não chave vazia. Plano 31 "A VISTA - BONIFICACAO" repete a bonificação (RL −10.002,17). Plano 2 "TRANSF 07 DD" tem desconto −1,46: é a transferência FUTURA já vista no R31 |
| C: origem | só três origens com venda: FORCA DE VENDAS (RL 21.737.827,65), TELEMARKETING (8.391.409,41) e WEB (1.350.711,62). Nenhum BALCAO nem BALCAO RESERVA no mês |
| D: tipo de venda | só os tipos **1** (RL 31.489.950,85) e **5** (bonificação, igual à linha BNF de A). Os tipos 3, 6 e 8 do combo não tiveram movimento |
| Prazo | à vista (dinheiro, PIX, cheque à vista, depósito, plano 0) tem Pz 0. Rodapé: **15,857** (A), **25,581** (B), **23,500** (C), **10,333** (D), média simples das linhas (§10.14) |
| Prints | os prints de filtros de B e C foram tirados depois de marcar o item e antes de apurar, com a grade da apuração anterior; os de resultado (`*_print_resultado`) são os da própria apuração |

Para a web: na devolução, essas quatro dimensões precisam do pedido por junção externa, e o
item sem pedido tem de cair numa linha própria com chave nula (e "NAO IDENTIFICADO" na origem),
não sumir nem ir para o tipo 1.

## R40 — agrupar por CFOP, %ICMS e tributação

**Três apurações em 18/12/2026, sem fechar a rotina**, filial 7, novembro de 2026,
faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real ligado. Um único log de
monitor cobre as três (`R40_monitor_ABC.txt`). Arquivos em `referencia-oficial/R40/`.

| Apuração | Marcado | Horário (monitor) | Coluna projetada nas duas partes do `UNION` | Linhas |
|---|---|---|---|---|
| A | 35 - CFOP | 11:06:38–11:08:23 | `MV.CODFISCAL as CFOP` | 6 |
| B | 36 - %ICMS | 11:09:49–11:11:25 | `MV.percicm` | 6 |
| C | 37 - TRIBUTAÇÃO | 11:12:36–11:14:13 | `PF.CHAVENATURAL as TRIBUTACAO` | 13 |

O CFOP foi apurado duas vezes: o primeiro print de resultado é da execução das 11:04:28; o
monitor e o segundo print (com o 36 já marcado) são da execução das 11:06:38. Os valores dos
dois prints são iguais aos da exportação.

**Totais iguais ao R01 ao centavo nas três** (RB 38.903.669,88 · dev. 961.455,64 · RL
31.396.556,40 · LB 7.414.377,11), e as fórmulas fecham em todas as linhas.

| | |
|---|---|
| A: CFOP | venda em **5403** (RL 22.758.625,65), **5102** (9.456.422,58), **5405** (51.557,05) e **5910** (bonificação, desconto de 100%); devolução só em **1202** (172.656,34) e **1411** (788.799,30). Nenhum CFOP interestadual (6xxx/2xxx) no mês. Como o CFOP de entrada é diferente do de saída, **venda e devolução nunca dividem linha** |
| A: bonificação | a linha 5910 dá RL **−10.024,83**, e a BNF do R39 dava −10.002,17. A diferença, 22,66, é a ST de devolução de bonificação: no R39 ela ia para a cobrança BNF, junto com QDE dev. 32 e CMV dev. 199,34 de devolução sem valor (bonificação devolvida tem `punit` 0); aqui vai para o CFOP de entrada |
| B: %ICMS | 6 alíquotas: **12** (RL 20.891.283,15), **18**, **4**, **0**, **31** e **7**. Vem do item (`MV.percicm`), na venda e na devolução, então a devolução se distribui pelas alíquotas e não há linha só de devolução |
| C: tributação | 13 valores, de **ST-E12%/S12%** (RL 16.425.784,53) a **X** (RB 325,42). Vem de `PCPRODFILIAL.CHAVENATURAL`, o **cadastro atual** do produto na filial, não do item da nota: apurar o mesmo mês depois de mudar o cadastro muda essa distribuição, e o total continua igual. A devolução também se distribui pelos valores |
| Prazo | rodapé **14,167** (A), **30,000** (B), **26,923** (C): média simples das linhas (§10.14). Em A, quatro das seis linhas têm Pz 0 |
| %MKP rodapé | 1.109,508 nas três (§10.7) |

Para a web: CFOP e %ICMS saem do `PCMOV`; a tributação sai do `PCPRODFILIAL` atual, e por
isso não é reprodutível no tempo. Na migração isso fica igual (regra do 27/08), mas vale avisar
quem usa.

## R41 — filial e RCA, marcando o RCA primeiro

**Apuração em 18/12/2026, das 11:22:45 às 11:24:25** (86 s na consulta principal). Filial 7,
novembro de 2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real ligado.
O **17 - RCA** foi marcado antes do **1 - FILIAL**. Arquivos em `referencia-oficial/R41/`.

| | |
|---|---|
| Ordem das colunas | o SQL agrupa por `CODFILIAL, CODRCA, RCA` e a grade mostra a filial primeiro: **a ordem é a do código (número do item), não a do clique** |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11, iguais ao R01; fórmulas fecham nas 275 linhas |
| Contra o R01 (só RCA) | **275 RCAs, todos na filial 7, na mesma ordem e com os mesmos valores** do R01 em RB, desconto, devolução, RL, ST, CMV, CMV dev., LB, %LB, %MKP e Pz. Com uma filial só, a coluna de filial não muda nada além de aparecer |
| Rodapé | Pz. Médio 25,418, igual ao R01; %MKP 1.109,508 (§10.7) |

Para a web: a ordem das colunas de agrupamento segue a numeração fixa dos itens (1 antes de
17), independentemente da ordem em que o usuário marca.

## R42 — departamento, seção e produto

**Apuração em 18/12/2026, das 11:55:44 às 11:57:47** (95 s na consulta principal). Filial 7,
novembro de 2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real ligado,
**18 - PRODUTO**, **19 - DEPARTAMENTO** e **20 - SEÇÃO** marcados. Arquivos em
`referencia-oficial/R42/`.

| | |
|---|---|
| Colunas | `CODEPTO, DEPARTAMENTO, CODSEC, SECAO, CODPROD, PRODUTO`: departamento → seção → produto, pela ordem dos itens, não pela do clique (mesma regra do R41) |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11 · **estoque 59.234.569,50**, iguais ao R01; fórmulas fecham nas 5.508 linhas |
| Estoque | o bloco aparece (cabeçalho "Estoque Apurado em: 30/11/2026"), porque todos os níveis são de produto. A parte de estoque do `UNION` projeta departamento, seção e produto, então **cada produto aparece uma vez só** e o estoque não se repete nem se divide. 596 linhas só de estoque |
| Contra o R22 (só produto) | 5.508 produtos, os mesmos, com os mesmos valores (estoque, RB, desc., dev., RL, ST, CMV, CMV dev., LB, QDE fat. e dev.) |
| Contra o R23 e o R24 | somando as linhas por departamento dá os 12 departamentos do R23; por seção, as 68 seções do R24, ao centavo. Nenhuma seção aparece em mais de um departamento |
| Rodapé | Pz. Médio 22,819, igual ao R22 (mesmas linhas); %MKP 1.109,508 (§10.7) |

## R43 — venda agrupada por CFOP

**Apuração em 18/12/2026, às 15:18:21**, com a mensagem de erro às 15:18:43. Filial 7, novembro de
2026, **VENDA** com situação `FAT;NAO FAT`, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo
Real ligado, só **35 - CFOP** marcado. Arquivos em `referencia-oficial/R43/` (sem exportação: não
houve resultado).

| | |
|---|---|
| Resultado | **`ORA-01789: query block has incorrect number of result columns`**, numa caixa "9815 - Gerencial" com o prefixo `[FireDAC][Phys][Ora]`. A grade fica em "<Sem dados para mostrar>" e o monitor registra `rollback` |
| Causa | o código acrescenta `, MV.CODFISCAL as CFOP` **só ao bloco de devolução** (`PCNFENT`, linha 207 do monitor). O bloco de pedidos (`PCPEDC` × `PCPEDI`) sai sem a coluna, e o `UNION ALL` fica com um número de colunas diferente em cada lado. Confirma o §10.17 do levantamento |
| Antes do erro | o %Despesas (33,516) é calculado normalmente; só a consulta principal falha |
| Alcance | pela mesma montagem, %ICMS e Tributação com VENDA devem falhar igual (não testados) |

Para a web: CFOP, %ICMS e Tributação **não existem na análise por VENDA**: o pedido não tem CFOP
por item. Os três ficam indisponíveis quando o tipo de análise é VENDA, em vez de reproduzir o
erro. Proposta de entrada no `DIVERGENCIAS.md`, a decidir.

## R44 — produto com filtro de RCA

**Apuração em 18/12/2026, das 15:24:43 às 15:25:53** (30 s na consulta principal). Filial 7,
novembro de 2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real ligado,
só **18 - PRODUTO** marcado e o **filtro do 17 - RCA com 3381** (caixa do 17 desmarcada).
Arquivos em `referencia-oficial/R44/`.

| | |
|---|---|
| SQL | o filtro entra **mesmo com o item desmarcado**: `NFE.CODUSURDEVOL IN (3381)` na devolução e `RCA.CODUSUR IN (3381)` na venda. **O bloco de estoque não recebe filtro nenhum** |
| Totais | RB 188.827,32 · Desc. 7.461,82 · Dev. 2.737,69 · ST 15.216,48 · RL 163.411,33 · CMV 131.746,84 · CMV dev. 2.093,69 · **LB 33.758,17**: exatamente a linha do RCA 3381 no R01. Fórmulas fecham nas 5.277 linhas |
| Estoque | **59.234.569,50, o estoque inteiro da filial**, igual ao R22 produto a produto. O RCA não tem estoque, então o estoque não é filtrado: das 5.277 linhas, só 528 têm movimento do RCA (2 só de devolução) e **4.749 são só estoque**. Ficam de fora os 231 produtos do R22 que tiveram venda de outros RCAs e não têm estoque |
| %P. Est. | calculado sobre o estoque da filial inteira |
| Rodapé | **Pz. Médio 3,310**: média simples das 5.277 linhas (§10.14), puxada para baixo pelas 4.749 linhas só de estoque, que têm prazo 0. Só nas 528 com movimento, a média seria 33,081. %MKP 1.612,378 · %LB 20,658 |
| Lupa do RCA | o texto digitado na pesquisa da lupa filtra **pelo nome** (`upper(nome) like upper('3381%')`), não pelo código: digitar o código na pesquisa não acha o RCA |

Para a web:
- o filtro de uma dimensão vale com o agrupamento dela desmarcado;
- o estoque ignora filtros de dimensões que ele não tem (RCA, cliente etc.).

Mostrar o estoque inteiro numa análise filtrada por RCA é o comportamento da 9815. O web
reproduz, mas vale anotar no `DIVERGENCIAS.md` como candidato a decisão: o rodapé de prazo
fica distorcido e a lista enche de produtos que o RCA não vendeu.

## R45 — RCA com filtro de fornecedor

**Apuração em 18/12/2026, das 16:19:42 às 16:20:49** (51 s na consulta principal). Filial 7,
novembro de 2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real ligado,
só **17 - RCA** marcado e o **filtro do 5 - FORNECEDOR com 197** (MONDELEZ BRASIL LTDA; caixa do
5 desmarcada). Arquivos em `referencia-oficial/R45/`.

| | |
|---|---|
| SQL | `PROD.codfornec IN (197)` na devolução e na venda: o fornecedor é o **do cadastro do produto**, não o da nota. Sem bloco de estoque (RCA não é nível de produto) |
| Totais | RB 400.172,43 · Desc. 3.304,93 · Dev. 7.694,63 · ST 14.864,89 · RL 374.307,98 · CMV 276.983,17 · CMV dev. 5.054,79 · **LB 102.379,60**: exatamente a linha do 197 no R28, também em QDE fat. e dev. Fórmulas fecham nas 199 linhas |
| Contra o R01 | os 199 RCAs existem no R01, e nenhum tem receita bruta maior que a do R01 |
| Rodapé | Pz. Médio 23,849 (média simples das 199 linhas, §10.14); na linha única do R28 o prazo era 25. %MKP 2.025,396 (§10.7) |
| Lupa do fornecedor | pesquisa **pelo nome**, como a do RCA (`upper(FORNECEDOR) like upper('197%')`), e lista só fornecedores com `REVENDA <> 'T'` |

Para a web: o filtro de fornecedor vale sem o agrupamento marcado e filtra pelo fornecedor do
produto. A pesquisa das lupas deve aceitar código e nome; isso é melhoria de tela, não muda
número.

## R46 — RCA com filtro de três produtos

**Apuração em 18/12/2026, das 16:26:54 às 16:27:50** (44 s na consulta principal). Filial 7,
novembro de 2026, faturamento, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real ligado,
só **17 - RCA** marcado e o **filtro do 18 - PRODUTO** preenchido pela lupa, marcando três
produtos (caixa do 18 desmarcada). Arquivos em `referencia-oficial/R46/`.

| | |
|---|---|
| Produtos | o pedido era 20180, 57152 e 55043. A lupa pesquisa pelo início da descrição, e o que foi marcado foram **44621, 4929 e 55044**: variantes com nome parecido (55044 é o AMAC DOWNY **1,5LT**, não o de 1LT). O teste do mecanismo continua válido |
| SQL | `PROD.codprod IN (44621,4929,55044)` na devolução e na venda: a lista da lupa vira um `IN` separado por vírgula. **Diferente do RCA e do fornecedor**, o filtro de produto também aparece nas "Condições" gravadas em `tab_log_exec_rotina` (`AND CODPROD IN (...)`) |
| Totais | RB 84.607,95 · Desc. 12.977,36 · Dev. 4.676,10 · ST 1.963,80 · RL 64.990,69 · CMV 55.161,66 · CMV dev. 3.832,94 · **LB 13.661,97** · QDE 2.568 / dev. 183: exatamente a linha do 55044 no R22. **44621 e 4929 não existem no R22** (sem venda, devolução nem estoque na filial 7 em novembro), então não somam nada |
| Linhas | 33 RCAs, todos presentes no R01; fórmulas fecham em todas. Sem bloco de estoque |
| Rodapé | Pz. Médio 29,030 (média simples, §10.14); %MKP 356,436 (§10.7) |

Para a web: o filtro de produto aceita vários códigos e vira `IN`. Um código sem movimento não
gera linha nem erro.

## R03 — venda só faturada

**Apuração em 18/12/2026, das 16:32:54 às 16:33:41** (35 s na consulta principal). Igual ao R02
(filial 7, novembro de 2026, **VENDA**, linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real
ligado, só **17 - RCA**), com a Situação da venda em **só FAT**. Arquivos em
`referencia-oficial/R03/`.

| | |
|---|---|
| SQL | a situação acrescenta `ped.numnota IS NOT NULL` no bloco de pedidos **e** `NFE.numnota IS NOT NULL` no de devolução, onde não corta nada (toda nota de entrada tem número). A condição também vai para as "Condições" do `tab_log_exec_rotina` |
| Totais | RB 39.757.731,70 · Desc. 2.783.828,97 · **Dev. 961.455,64** (igual ao R01 e ao R02) · ST 3.853.153,67 · **RL 32.159.293,42** · CMV 25.271.358,46 · CMV dev. 668.257,96 · **LB 7.556.192,92** · QDE 2.332.444. Fórmulas fecham nas 275 linhas |
| Contra o R02 (FAT + NAO FAT) | sai **RB 10.817,55**, desc. 211,56, ST 745,12, **RL 9.860,87**, CMV 6.725,80, LB 3.135,07 e QDE 731 de pedidos sem nota. A diferença está em 10 RCAs; o maior é o 3408 (RB 5.934,00), e o 5169 some (só tinha pedido não faturado). A devolução de cada RCA é idêntica à do R02 |
| Ressalva | o R02 foi apurado em 17/12 e o R03 em 18/12. Um pedido de novembro faturado nesse intervalo sairia do "não faturado" sem mudar a soma; o R04 fecha a conta |
| Rodapé | Pz. Médio 25,447 (média simples, §10.14); %MKP 1.130,730 (§10.7) |

## R04 — venda só não faturada

**Apuração em 18/12/2026, das 16:37:39 às 16:37:55** (6 s na consulta principal). Igual ao R03,
com a Situação da venda em **só NAO FAT**. Arquivos em `referencia-oficial/R04/`. **Falta o
`R04_monitor.txt`**: o arquivo saiu da pasta Downloads antes de ser arquivado; as condições abaixo
foram lidas dele durante a análise.

| | |
|---|---|
| SQL | no bloco de pedidos, `ped.numnota IS NULL AND PED.POSICAO <> 'F'`. No bloco de devolução, `NFE.numnota IS NULL`, que **não deixa passar nenhuma devolução**: toda nota de entrada tem número. Nas "Condições" do `tab_log_exec_rotina` vai só `NUMNOTA IS NULL` |
| Totais | RB 10.817,55 · Desc. 211,56 · **Dev. 0,00** · ST 745,12 · **RL 9.860,87** · CMV 6.725,80 · CMV dev. 0,00 · **LB 3.135,07** · QDE 731. Fórmulas fecham nas 10 linhas |
| R03 + R04 = R02 | somando R03 e R04 RCA a RCA, **todas as colunas batem com o R02** (RB, desc., dev., RL, ST, CMV, CMV dev., LB, QDE, QDE dev., QDE e valor de bonificação). Como a devolução só entra no R03, a soma não duplica nada. A ressalva de datas do R03 não se confirmou: nada mudou entre 17 e 18/12 |
| Linhas | os mesmos 10 RCAs que faltavam no R03. O 5169 tem RB 13,02 e desconto 13,02 (100%): RL −0,46 e %LB −849,893 |
| Rodapé | **%MKP 0,000**, porque o CMV dev. é 0 (§10.7, igual ao R07); %LB 31,793; Pz. Médio 26,3 (média simples, §10.14) |

Para a web: a situação NAO FAT zera a devolução. Isso faz R03 + R04 = R02 e é coerente (devolução
é sempre de nota faturada), então o web reproduz.

## R05 — só devolução

**Apuração em 18/12/2026, das 16:41:15 às 16:41:35** (7 s na consulta principal). Filial 7,
novembro de 2026, **SÓ DEVOLUÇÃO** (a Situação da venda fica bloqueada em `< TODOS >`), linear,
cli. esp. NÃO, deduzir devolução SIM, Tempo Real ligado, só **17 - RCA**. Arquivos em
`referencia-oficial/R05/`.

| | |
|---|---|
| SQL | o `UNION ALL` tem **só o bloco de devolução** (`PCNFENT`), igual ao do R01. Sem bloco de venda e, por ser RCA, sem estoque. O %Despesas (33,516) continua calculado com a venda das notas |
| Totais | RB 0,00 · Desc. 0,00 · **Dev. 961.455,64** · ST líq. **−101.431,59** · **RL −860.024,05** · CMV 0,00 · CMV dev. 668.257,96 · **LB −191.766,09** · QDE dev. 48.218. Fórmulas fecham nas 241 linhas |
| Contra o R01 | **241 RCAs, exatamente os que têm devolução no R01**, com a mesma devolução, CMV dev. e QDE dev. ao centavo |
| Sinais | sem venda, o ST líquido é só o ST devolvido, com sinal negativo: RL = −dev. − ST líq. = −961.455,64 + 101.431,59. O %LB da linha usa o ramo `Venda_Liq < 0` (×−100) e sai negativo; %MKP da linha é 0 (CMV líq. ≤ 0); Pz 0 |
| Rodapé | **%LB 0,000** (o rodapé não calcula com RL negativa) · **%MKP −28,696** = ΣLB ÷ ΣCMV dev. (§10.7) · Pz 0 · %P.RL 0 (a participação só é calculada com soma positiva) |
| Ordem | `ORDER BY RECEITA_LIQUIDA desc`: a menor devolução fica no topo |

## R06 — resultado, filiais 7 e 12

**Apuração em 18/12/2026, das 16:47:15 às 16:48:57** (86 s na consulta principal). Filiais 7 e
12 na janela Filiais, novembro de 2026, **RESULTADO** (a Situação da venda fica bloqueada em
`< TODOS >`), linear, cli. esp. NÃO, deduzir devolução SIM, Tempo Real ligado, **1 - FILIAL** e
**17 - RCA**. Arquivos em `referencia-oficial/R06/`. Referências: R01 (filial 7 por RCA) e R19b
(filiais 7, 12 e 27 por filial).

| | |
|---|---|
| SQL | os dois blocos (devolução e venda) trocam `NFE.CODFILIAL`/`NFS.codfilial` por **`RCA.CODFILIAL`** no SELECT **e no filtro**: sai `AND RCA.CODFILIAL IN ('7','12')` e **nenhum** filtro pela filial da nota. Nota de qualquer filial entra se o RCA for da 7 ou da 12. O cliente especial da venda usa `codfil IN ('7','12')`; o da devolução continua casado por `NFE.CODFILIAL`. Sem bloco de estoque (há RCA no agrupamento) |
| %Despesas | **33,106**: calculado pela filial **da nota**, um bloco por filial (7 e 12), como no R19b |
| Venda | **igual ao R19b nas duas filiais, ao centavo**: 7 = RB 38.903.669,88 · CMV 24.650.437,25; 12 = RB 3.515.263,35 · CMV 2.583.775,74. Em novembro nenhum RCA dessas filiais vendeu por nota de outra filial |
| Filial 7 | 275 RCAs, os mesmos do R01. **274 iguais em todas as colunas**; só o **RCA 35 (DIRETORIA)** muda: devolução +77,43, QDE dev. +1, CMV dev. +59,68, LB −17,75 — uma devolução lançada em outra filial com RCA da 7. Totais: dev. 961.533,07 · RL 31.396.478,97 · LB 7.414.359,36 |
| Filial 12 | 44 RCAs. Devolução 85.753,17, igual ao R19b, mas **CMV dev. 64.776,96 contra 64.723,61 (+53,35)** e LB 789.809,76 contra 789.756,42. Aparece o **RCA 2330** (LJ - 12) só com devolução (97,92; CMV dev. 71,64). A devolução fecha por coincidência de entradas e saídas, ou a diferença é só de custo — **não dá para separar sem o R19 da 12 por RCA** |
| Nenhum RCA nas duas filiais | cada RCA cai numa filial só (a do cadastro) |
| Totais | RB 42.418.933,23 · RL 34.705.287,51 · LB 8.204.169,12. Fórmulas fecham nas 319 linhas. Rodapé %LB 23,640 · **%MKP 1.119,115** = ΣLB ÷ ΣCMV dev. (§10.7) |

**Consulta de conferência (21/12/2026)** — devoluções de novembro com filial da nota diferente da filial do RCA, envolvendo a 7 ou a 12: **uma só**, a nota **95673 da filial 27**, RCA 35 (filial 7), devolução 77,43, CMV dev. 59,68. Explica a diferença inteira da filial 7. **A filial 12 não tem nota cruzada**: o CMV dev. +53,35 e o RCA 2330 não vêm do RESULTADO. A explicação provável é a base viva: o R19b foi apurado em 17/12 e o R06 em 18/12 — uma devolução atribuída ao RCA 2330 ou um custo atualizado nesse intervalo. Não afeta a regra medida.

**Para a web:** no RESULTADO, o filtro de filial é pela filial do RCA, e a nota de qualquer
filial entra — inclusive de filial que o usuário não marcou. Com o filtro de filiais por
permissão (trava de acesso na API), isso deixa entrar movimento de filial não liberada.
Decidido no [DIVERGENCIAS #3](DIVERGENCIAS.md#3-resultado-limitado-às-filiais-liberadas-ao-usuário) (21/12/2026): filtrar também a filial da nota pelas filiais liberadas ao usuário.

## R08a — tentativa do FCont que saiu com o FCont desmarcado

**Apuração em 21/12/2026, das 09:03:56 às 09:05:28.** Arquivos `R08a_*` em
`referencia-oficial/R08/`. O print dos filtros mostra o **FCont desmarcado**, e o SQL é o do R01:
`custofin`, `CODSEC <> 1601`, CFOPs e cliente especial. Não mede o FCont.

**Serve como repetição do R01, três dias depois:** as 275 linhas são **idênticas ao R01 em todas as
colunas**. RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11. Novembro está estável na base,
o que sustenta a explicação da filial 12 no R06 como coisa pontual, não deriva geral.

## R08 — FCont marcado

**Apuração em 21/12/2026, das 09:13:37 às 09:15:27** (95 s na consulta principal), logo depois do
R08a e **sem fechar a rotina**. Filial 7, novembro de 2026, faturamento, linear, cli. esp. NÃO com
**FCont marcado**, deduzir devolução SIM, Tempo Real ligado, só **17 - RCA**. Arquivos `R08_*` em
`referencia-oficial/R08/`.

| | |
|---|---|
| Tela | ao marcar o FCont, o combo do **33 - Tipo de venda some**, o campo do **35 - CFOP** (com a caixa desmarcada) é preenchido com a lista fixa (`5102,5502...`) e aparece a caixa **DET. CARREGAMENTO** ao lado do 29. Confirma o levantamento (FCont: `:26464`, `:22683-22693`) |
| SQL venda | CMV = **`MV.custocont * MV.qt`** (custo contábil, sem descontar ST/FECP e **sem** a exceção da seção 1601). **Somem** o filtro de `CONDVENDA`, o de cliente especial e o `prod.CODSEC <> 1601`. A lista de CFOP perde o **5910 e o 6910** (bonificação/remessa) |
| SQL devolução | CMV dev. = `MV.QT * MV.CUSTOCONT`; somem o `CONDVENDA` e o `mostra_dre`; e o CFOP passa a ser a **mesma lista de saída** (`5102, 5502...`). Nenhuma nota de devolução tem CFOP de saída: **devolução zerada**, como previsto (levantamento §10 item 4) |
| %Despesas | 33,516, igual ao R01: a consulta do %Desp não muda com o FCont |
| Totais | RB **44.865.798,62** (R01 38.903.669,88) · Desc. 2.647.308,47 · **Dev. 0,00** · ST líq. 4.742.533,98 · CMV 26.278.409,81 · **CMV dev. 0,00** · RL 37.475.956,17 · LB 11.197.546,35. Fórmulas fecham nas 273 linhas |
| Por RCA | **273 linhas**: os 275 do R01 menos **6896 e 5960**, que só tinham devolução. Nenhum RCA novo. 85 com RB igual ao R01, 188 diferentes. O **RCA 35 (DIRETORIA) ganha R$ 6.069.488,55** de RB e vai ao topo — é onde caem as vendas sem filtro de tipo de venda e de cliente especial; tem desconto **negativo** (−13.865,99). Os demais perdem pouco (6890: −36.467,84), coerente com a saída do 5910/6910 |
| Rodapé | %LB 29,879 · **%MKP 0,000** (ΣLB ÷ ΣCMV dev., que é zero — §10.7) · Pz 25,6996 (exibido 26) |

**Valor acumulado da apuração anterior: não há.** A rotina não foi fechada entre o R08a e o R08,
e a grade foi reconstruída: nenhum código repetido, nenhuma linha zerada, nenhuma linha do R08a
que não venha da consulta (os dois RCAs só de devolução sumiram, como o SQL manda), e o rodapé é a
soma das linhas. O print dos filtros ainda mostra a grade do R08a porque foi tirado antes de apurar.

**Para a web:** o FCont muda quatro coisas de uma vez (custo, tipo de venda, cliente especial e
seção 1601) e zera a devolução por um defeito de filtro. Decidir se a web oferece o FCont, e com
qual comportamento, antes de implementar.

## R09 — CKT marcado

**Apuração em 21/12/2026, das 09:21:11 às 09:22:58**, sem fechar a rotina depois do R08 (FCont
desmarcado, CKT marcado, combo do 33 de volta em 1,3,5,6,8, campo do 35 vazio, DET. CARREGAMENTO
visível e desmarcado). Demais opções do R01: filial 7, faturamento, linear, novembro, cli. esp.
NÃO, deduzir SIM, Tempo Real, só **17 - RCA**. Arquivos em `referencia-oficial/R09/`; o monitor
veio com o R08 junto (`R09_monitor_completo.txt`), e `R09_monitor.txt` é só a apuração do R09.

| | |
|---|---|
| SQL | **idêntico ao do R01/R08a, exceto um par de parênteses**: no bloco de venda, `VLVENDA` e `VLTABELA` perdem os parênteses externos (`( ROUND(...) )` → `ROUND(...)`). Sem efeito no valor. A consulta do %Desp e a Condições da tab_log são iguais |
| Resultado | a exportação é **idêntica byte a byte** à do R01 e à do R08a (275 linhas, todas as colunas). RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11 |
| Acúmulo | nenhum: depois do R08 (273 linhas, devolução zero) a grade voltou exatamente ao R01, inclusive com os RCAs 6896 e 5960 |

Confirma o levantamento (§10 item 12): **o CKT não muda nada**. A web não precisa oferecer o CKT.

## R10 — Mostra cli. esp. = SIM

**Apuração em 21/12/2026, das 09:38:19 às 09:39:59**, sem fechar a rotina depois do R09 (CKT
desmarcado, FCont desmarcado). Filial 7, faturamento, linear, novembro, **Mostra cli. esp. SIM**,
deduzir SIM, Tempo Real, só **17 - RCA**. Arquivos em `referencia-oficial/R10/`.

| | |
|---|---|
| SQL venda | a **única** diferença para o R01 é que some a linha do cliente especial: `CLI.CodCliPrinc not in (... cliente_especial where codfil IN ('7') AND mostra_dre = 'N') OR ... OR NFS.CONDVENDA in (5,10)` |
| SQL devolução | **não muda**: continua com `nvl(esp.mostra_dre,'S') = 'S'`. A devolução ignora o combo (§10.8) |
| %Despesas | 33,516, igual: a consulta do %Desp continua excluindo os `mostra_dre = 'N'` em venda e devolução |
| tab_log | a Condições perde a frase do `cliente_especial` |
| Resultado | **exportação idêntica byte a byte ao R01.** Em novembro, na filial 7, o filtro do NÃO não exclui nenhuma venda: não há venda (tipos 1,3,4… fora 5) para cliente principal com `mostra_dre = 'N'` na filial 7, ou não há cliente nessa situação |

**O cenário não discrimina o SIM do NÃO com estes dados.** A consulta de conferência abaixo diz se
existe cliente especial com `mostra_dre = 'N'` na filial 7 e se ele comprou em novembro.

**Consulta de conferência (21/12/2026)** — `cliente_especial` da filial 7: **quatro** clientes
principais, **todos com `mostra_dre = 'N'`** (127460, 29646, 73895, 20668). Em novembro só dois
compraram: 127460 (19 notas, R$ 1.039.291,89) e 29646 (7 notas, R$ 270.507,47), **ambos só com
`CONDVENDA = 10`**. O tipo 10 já fica fora do filtro de tipo de venda (1,3,5,6,8) e, além disso, é
exceção explícita da regra do NÃO (`OR NFS.CONDVENDA in (5,10)`). Por isso o NÃO não tira nada:
na filial 7, a regra do cliente especial em Tempo Real é **inócua** com o tipo de venda padrão.
Só teria efeito se um desses clientes comprasse com tipo 1, 3, 6 ou 8.

## R11 — Mostra cli. esp. = APENAS

**Apuração em 21/12/2026, das 09:44:31 às 09:44:55** (9 s na consulta principal), sem fechar a
rotina depois do R10. Filial 7, faturamento, linear, novembro, **Mostra cli. esp. APENAS**,
deduzir SIM, Tempo Real, só **17 - RCA**. Arquivos em `referencia-oficial/R11/`.

| | |
|---|---|
| SQL venda | o filtro do cliente especial **inverte**: `CLI.CodCliPrinc in (select 0 ... union select codcli from cliente_especial where codfil IN ('7') AND mostra_dre = 'N')`, **sem** a exceção dos tipos 5 e 10 que o NÃO tem |
| SQL devolução | **não muda** (`nvl(esp.mostra_dre,'S') = 'S'`): traz a devolução de **todos os outros** clientes — o oposto do que o APENAS pede (§10.8) |
| %Despesas | 33,516, igual |
| Resultado | **venda vazia**: os quatro clientes especiais da filial 7 só compraram com tipo 10 em novembro (consulta do R10), fora do 1,3,5,6,8. Sobra só a devolução: **242 linhas com os mesmos valores do R05 (SÓ DEVOLUÇÃO), célula por célula**. RB 0,00 · Dev. 961.455,64 · RL −860.024,05 · LB −191.766,09 |
| Cabeçalho | a única diferença para o R05 é o rótulo das quantidades: **"QDE Fat." / "QDE CX Fat."** no faturamento, **"QDE Ven." / "QDE CX Ven."** no SÓ DEVOLUÇÃO |

**Defeito confirmado:** com APENAS, a grade mistura a venda dos clientes especiais com a devolução
de todos os **outros** clientes. O resultado aqui é uma grade só de devolução, com receita líquida
negativa, que não representa nem os clientes especiais nem a empresa. Decidido no [DIVERGENCIAS #4](DIVERGENCIAS.md#4-mostra-cli-esp-apenas-filtra-também-a-devolução) (21/12/2026): a web filtra a devolução também.

## R12 — Tipo cliente = só FÍSICO

**Apuração em 21/12/2026, das 09:49:19 às 09:49:53** (18 s na consulta principal), sem fechar a
rotina depois do R11. Filial 7, faturamento, linear, novembro, cli. esp. NÃO, deduzir SIM, **Tipo
cliente = só FÍSICO** (o combo exibe "CPF"), Tempo Real, só **17 - RCA**. Arquivos em
`referencia-oficial/R12/`.

| | |
|---|---|
| SQL | venda ganha `AND NVL(CLI.TIPOFJ,'') = 'F'`; a devolução ganha a mesma linha **duas vezes** (inócuo). Fora isso, igual ao R01 |
| %Despesas | **33,516, igual ao R01**: a consulta do %Desp **não** filtra o tipo de cliente. O %LB−%DE desconta da pessoa física o percentual de despesa da empresa inteira |
| tab_log | a Condições ganha `NVL(TIPOFJ,'') = 'F'` |
| Totais | RB **847.989,28** · Desc. 16.846,69 · Dev. 7.531,29 · ST líq. 63.289,64 · CMV 567.181,51 · CMV dev. 5.208,68 · RL **760.321,66** · LB **198.348,83**. Fórmulas fecham nas 176 linhas; todos os RCAs existem no R01 |
| Rodapé | %LB 26,087 · **%MKP 3.808,046** = ΣLB ÷ ΣCMV dev. (§10.7) · Pz 18,43 |
| Acúmulo | nenhum: 176 linhas, sem código repetido, rodapé = soma. O print dos filtros ainda mostra a grade do R11 (tirado antes de apurar) |

A soma com o R13 (só JURÍDICO) deve dar o R01 — conferência no R13.

## R13 — Tipo cliente = só JURÍDICO

**Apuração em 21/12/2026, das 09:53:00 às 09:54:35** (83 s na consulta principal), sem fechar a
rotina depois do R12. Mesmo cenário do R12 com **Tipo cliente = só JURÍDICO** (o combo exibe
"CNPJ"). Arquivos em `referencia-oficial/R13/`.

| | |
|---|---|
| SQL | igual ao R12 com `'J'` no lugar de `'F'` (de novo duplicado na devolução) |
| %Despesas | 33,516, igual: não filtra o tipo de cliente |
| Totais | RB **38.055.082,18** · Desc. 2.752.057,09 · Dev. 953.924,35 · ST líq. 3.713.401,05 · CMV 24.082.842,17 · CMV dev. 663.049,28 · RL **30.635.699,69** · LB **7.215.906,80**. Fórmulas fecham nas 275 linhas; nenhum código repetido |
| Rodapé | %LB 23,554 · %MKP 1.088,291 (§10.7) · Pz 25,59 |
| **R12 + R13 contra o R01** | **274 dos 275 RCAs batem em todas as colunas.** Sobra **um**: o **RCA 5227**, com RB 598,42 · desc. 0,06 · QDE fat. 20 · ST 63,31 · CMV 413,56 · RL 535,05 · LB 121,48 que não aparecem nem no F nem no J. É venda (sem devolução) a cliente com `TIPOFJ` **fora de F/J** — nulo ou outro valor. Devolução fecha inteira |

**Para a web:** a regra é a mesma (só F, só J, ou os dois = sem filtro). Com os dois marcados não há
filtro, então o cliente sem tipo aparece no total e some quando se escolhe um dos tipos. Reproduzir
igual — não é divergência.

## R14a — tentativa do R14 que saiu com o padrão 1,3,5,6,8

**Apuração em 21/12/2026, das 10:06:35 às 10:08:25.** O combo do 33 ficou em `1,3,5,6,8`, e o
SQL confirma: `CONDVENDA IN ('1','3','5','6','8')` na venda e na devolução. Tipo cliente voltou a
`CPF,CNPJ` e o filtro de `TIPOFJ` saiu do SQL. A exportação é **idêntica byte a byte ao R01**
(275 linhas) — vale como repetição do R01 sem fechar a rotina depois de um filtro de tipo de
cliente: **nada acumulado do R13**. Arquivos em `referencia-oficial/R14/R14a_*`.

## R14 — Tipo de venda = só 1

**Apuração em 21/12/2026, das 10:14:21 às 10:16:03** (84 s na consulta principal), sem fechar a
rotina. Combo do 33 em `1`, caixa desmarcada. Arquivos em `referencia-oficial/R14/R14_*`.

| | |
|---|---|
| SQL | `NFS.CONDVENDA IN ('1')` na venda e `nvl(PED.CONDVENDA,1) IN ('1')` na devolução — o combo vale para os dois blocos, mesmo com a caixa do 33 desmarcada |
| %Despesas | 33,516, igual: a consulta do %Desp tem `CONDVENDA IN (1,3,5,6,8)` **fixo**, não segue o combo |
| Totais | RB **38.796.310,07** · Desc. 2.661.544,03 · Dev. **961.455,64** · ST líq. 3.766.751,83 · CMV 24.605.544,96 · CMV dev. 668.058,61 · RL **31.406.558,57** · LB **7.469.072,22**. 275 linhas, as mesmas RCAs do R01; fórmulas fecham; nenhum código repetido nem linha zerada |
| Rodapé | %LB 23,782 · %MKP 1.118,026 (§10.7) · Pz 25,49 |

**R14 − R01** (o que os tipos 3, 5, 6 e 8 colocavam no R01):

| RB | Desc. | Dev. | QDE dev. | QDE fat. | ST | CMV | CMV dev. | RL | LB |
|---|---|---|---|---|---|---|---|---|---|
| −107.359,82 | −107.359,82 | 0,00 | −32 | −8.274 | −10.002,17 | −44.892,29 | −199,34 | **+10.002,17** | **+54.695,11** |

Leitura:

- **RB e desconto caem exatamente o mesmo valor.** Tudo o que saiu tinha `VLVENDA` zero: é
  bonificação, que entra na receita bruta pelo preço de tabela e sai inteira como desconto. Na
  filial 7 em novembro, os tipos 3 e 8 não acrescentam venda com valor — o R15 e o R16 confirmam.
- **A bonificação reduz a receita líquida pelo ST dela** (10.002,17) e o lucro bruto pelo ST mais
  o CMV (54.695,11). Por isso, tirando-a, RL e LB **sobem**.
- **Devolução em valor não muda; saem 32 unidades com CMV dev. de 199,34.** São devoluções de
  bonificação: quantidade e custo, sem valor.
- 187 RCAs mudam; nenhum some e nenhum valor aumenta.

**Para a web:** reproduzir. O combo filtra venda e devolução; o %Desp fica fixo em 1,3,5,6,8 —
mesmo padrão dos outros filtros que não chegam ao %Desp.

## R15 — Tipo de venda = só 5 e 6 (bonificação)

**Apuração em 21/12/2026, das 10:31:25 às 10:31:52** (14 s na consulta principal), sem fechar a
rotina. Combo do 33 em `5,6`, caixa desmarcada. Arquivos em `referencia-oficial/R15/`.

| | |
|---|---|
| SQL | `NFS.CONDVENDA IN ('5','6')` na venda e `nvl(PED.CONDVENDA,1) IN ('5','6')` na devolução; %Desp com `1,3,5,6,8` fixo (33,516) |
| Totais | RB **107.359,82** = Desc. 107.359,82 (%Desc 100,000 em toda linha) · Dev. 0,00 · QDE dev. 32 · ST líq. 10.002,17 · CMV 44.892,29 · CMV dev. 199,34 · RL **−10.002,17** · LB **−54.695,11** · QDE BNF 8.274 · Bonificação 100.317,08 |
| Rodapé | %LB 0,000 · %MKP **−27.437,481** (§10.7: LB ÷ CMV dev.) · Pz 0 |
| Linhas | 187, todas presentes no R01; fórmulas fecham; nenhum código repetido |
| **R14 + R15 contra o R01** | **bate em todas as 275 RCAs e em todas as colunas.** Os tipos 3 e 8 não acrescentam nada na filial 7 em novembro |

Leitura:

- **Confirma o R14 ao centavo:** o que saiu ali é exatamente o que aparece aqui.
- **A bonificação tem dois valores diferentes.** A receita bruta usa o preço de tabela
  (`ptabela × qt` = 107.359,82); a coluna **Bonificação** usa `pbonific × qt` = 100.317,08. As
  duas convivem na mesma linha.
- **QDE BNF e Bonificação são iguais no R01 e no R15** (8.274 e 100.317,08) e zero no R14: as
  duas colunas só existem por causa dos tipos 5 e 6.
- **%LB: a linha mostra −100,000 e o rodapé 0,000.** Na linha, RL negativa cai no ramo `* -100` do `PERC_LB`; o rodapé é calculado pela grade, que com RL total negativa exibe 0 — mecanismo do rodapé não verificado no fonte. %MKP do rodapé sai −27.437,481 pelo defeito de sempre (§10.7).

**Para a web:** reproduzir. Bonificação a preço de tabela na RB e integralmente no desconto;
coluna Bonificação a `pbonific`.

## R16 — Tipo de venda = todos (1 a 15)

**Apuração em 21/12/2026, das 10:36:37 às 10:38:37** (105 s na consulta principal), sem fechar a
rotina. O combo do 33 lista 15 tipos e mostra `1,2,3,4,5,6,7,…`. Arquivos em
`referencia-oficial/R16/`.

| | |
|---|---|
| SQL | `CONDVENDA IN ('1',…,'15')` na venda e `nvl(PED.CONDVENDA,1) IN ('1',…,'15')` na devolução — com todos marcados o filtro **continua** no SQL, enumerado; %Desp com `1,3,5,6,8` fixo (33,516) |
| Totais | RB **44.973.158,44** · Desc. 2.754.668,29 · Dev. 961.455,64 · ST líq. 4.651.127,22 · CMV 29.800.124,84 · CMV dev. 668.257,96 · RL **36.605.907,29** · LB **7.474.040,41**. 275 linhas, as mesmas do R01; fórmulas fecham; nenhum código repetido |
| Rodapé | %LB 20,418 · %MKP 1.118,436 (§10.7) |

**R16 − R01: muda um RCA só, o 35 DIRETORIA**, que vira o primeiro da grade:

| RB | Desc. | QDE fat. | ST | CMV | RL | LB |
|---|---|---|---|---|---|---|
| +6.069.488,55 | **−14.235,56** | +479.893 | +874.373,22 | +5.149.687,59 | +5.209.350,89 | +59.663,30 |

Leitura:

- **É a mesma venda que o FCont acrescentava no R08**: RB, desconto, quantidade, ST e RL do RCA
  35 iguais ao centavo. O que muda é o CMV — aqui `custofin`, lá `custocont` (+703.741,64 de
  CMV a mais aqui, e por isso LB de 59.663,30 contra 763.404,94). Confirma que o FCont, além de
  trocar o custo, **tira o filtro de tipo de venda**.
- **Desconto negativo:** essa venda sai com preço acima da tabela, ou é de um tipo em que
  `ptabela` não é o preço de referência (ex.: transferência). Margem de 1,1% sobre a RL.
- **Devolução não muda:** nenhuma devolução dos tipos fora do padrão.
- Os tipos exatos dessa venda não aparecem na grade; a consulta de conferência abaixo os separa.

**Consulta de conferência (21/12/2026)** — notas de saída não canceladas da filial 7 em
novembro, por `CONDVENDA` (valor = `VLTOTGER`, ou `VLTOTAL` no tipo 8):

| CONDVENDA | notas | valor | RCAs |
|---|---:|---:|---|
| 1 | 22.541 | 36.134.775,01 | 274 (35 a 6909) |
| 4 | 4 | nulo | 2 (35 e 3570) |
| 5 | 1.454 | 1,42 | 196 |
| **10** | **265** | **6.354.231,65** | **só o 35** |
| **nulo** | **24** | **35.049,73** | 4 (35 a 8004) |

- **A venda do RCA 35 é o tipo 10**, só dele — 6.354.231,65 com ST contra os 6.069.488,55 de RB
  da grade. É o candidato "transferência contada como venda" que já estava na lista de
  divergências possíveis.
- **Não há tipos 3, 6 nem 8 em novembro na filial 7**, o que confirma o R14 + R15.
- **O tipo 4** (4 notas, valor nulo nas notas) não mudou nenhum RCA no R16: os itens não passam
  pelo CFOP ou chegam zerados — não investigado.
- **24 notas com `CONDVENDA` nulo** (35.049,73) **ficam fora até com todos os tipos marcados**: o
  `IN ('1',…,'15')` não casa nulo. Na devolução o `nvl(PED.CONDVENDA,1)` trata o nulo como 1;
  na venda, não.

**Para a web:** o padrão `1,3,5,6,8` deixa a venda tipo 10 fora, e o usuário pode incluí-la pelo
combo. Reproduzir. **Não** omitir o filtro quando todos estiverem marcados: a 9815 mantém o
`IN` enumerado e, com ele, deixa de fora as notas de tipo nulo.

## R18 — Mês corrente: 01/12/2026 a 21/12/2026

**Apuração em 21/12/2026, das 10:45:54 às 10:46:45** (44 s na consulta principal), sem fechar a
rotina depois do R16. Combo do 33 de volta a `1,3,5,6,8`. Arquivos em `referencia-oficial/R18/`
— o print dos filtros foi tirado antes de apurar e ainda mostra a grade do R16; o do resultado
não veio. **Mês aberto: os números valem só para esse instante.**

| | |
|---|---|
| SQL | igual ao R01, só com as datas 01/12–21/12 nos três blocos e no %Desp |
| %Despesas | **41,871** — despesas pagas até 21/12 sobre a venda até 21/12; muda ao longo do mês |
| Totais | RB **27.449.942,57** · Desc. 1.441.182,93 · Dev. 789.288,68 · ST líq. 2.530.174,15 · CMV 17.702.224,01 · CMV dev. 557.336,69 · RL **22.689.296,81** · LB **5.544.409,49** |
| Rodapé | %LB 24,436 · %MKP 994,804 (§10.7) · Pz 25,44 |
| Linhas | 274; 10 RCAs que não estavam em novembro, 11 de novembro sem movimento em dezembro; fórmulas fecham; rodapé = soma das linhas; nenhum código repetido nem linha zerada |
| Acúmulo do R16 | **nenhum**: o RCA 35 voltou a ter só a venda tipo 1, sem os 6 milhões do tipo 10 |

**Para a web:** nada diferente do R01 na regra. Na conferência, apurar a web **minutos** depois
da 9815 — o mês aberto muda entre uma apuração e outra.

## R47 — Curva ABC pelo LUCRO BRUTO, agrupado por Produto

**Apuração em 21/12/2026, das 11:04:20 às 11:06:27** (94 s na consulta principal), sem fechar a
rotina. Filial 7, novembro/2026, Tempo Real ligado, só 18 - Produto, curva = **LUCRO BRUTO**,
cortes padrão **A 30 · B 80 · C 100 · D 100 · E 100**. Arquivos em `referencia-oficial/R47/` — o
print dos filtros foi tirado antes de apurar (grade do R18), mas mostra o quadro ABC.

| | |
|---|---|
| Totais | iguais ao R01 ao centavo: RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11 · ST 3.776.754,00 — agrupar por produto não muda o total |
| Linhas | **5.508** produtos, nenhum repetido, fórmulas fecham; **597 só com estoque** (sem venda, devolução nem CMV) |
| Ordem da grade | `ORDER BY LB desc` — a coluna Lucro Bruto da grade, **com** ST |
| Estoque | agrupar por Produto liga um 3º bloco no `UNION`: `PCHISTEST` na **data final** (30/11), `qtestger × custofin`, fora fornecedor 3478, depto 16 e `tipomerc` IM/CI; colunas Vl.Estoque (59.234.569,50), QDE Est. e % P. Est.; o cabeçalho mostra "Estoque Apurado em: 30/11/2026" |

**A curva (§10.6 confirmado):**

- `Perc_Part_ABC` = `(RB − Dev − Desc − CMV + CMV dev)` ÷ a soma dessa expressão × 100 — é o
  lucro bruto **sem tirar o ST líquido**. Recalculado do export com LB + ST: diferença máxima
  2,7e-15. Com o LB da grade a diferença chega a 0,72 ponto, e **753 produtos mudariam de classe**.
- O acumulado ordena por `Perc_Part_ABC desc` (não pela ordem da grade) e a classe é o primeiro
  corte que o acumulado não passa: ≤30 A, ≤80 B, ≤100 C, ≤100 D, ≤100 E, senão **X**.
  Recalculado: acumulado e classe batem nos 5.508.
- Resultado: **A 87 · B 927 · C 3.331 · X 1.163**. D e E nunca aparecem com os cortes padrão.
- **A classe X não é "sem lucro"**: os 58 produtos de lucro negativo puxam o total para baixo, os
  positivos somam **100,123%** e o acumulado passa de 100 ainda nos positivos. Ficam em X 491
  produtos de lucro **positivo** (a partir de 60,49), os 614 de lucro zero (acumulado parado em
  100,123) e os 58 negativos, que descem o acumulado de volta até 100 sem voltar a C.
- O último produto fecha com acumulado exibido **100** e classe X: a soma no Oracle passa de 100 por
  resíduo de arredondamento. Na web, comparar com tolerância e conferir esse caso de borda.

**Para a web:** reproduzir a base da curva (LB sem ST), a ordem própria do acumulado, os cinco
cortes configuráveis e o X. A ordem da grade continua pelo LB com ST.

## R48 — Curva ABC pela RECEITA BRUTA, agrupado por Produto

**Apuração em 21/12/2026, das 11:13:32 às 11:15:32** (82 s), sem fechar a rotina. Igual ao R47,
só com o campo da curva em **RECEITA BRUTA** (cortes 30/80/100/100/100). Arquivos em
`referencia-oficial/R48/`; o print dos filtros, de novo, foi tirado antes de apurar.

| | |
|---|---|
| Linhas e valores | os mesmos 5.508 produtos do R47, **todos iguais em todas as colunas** — o campo da curva não muda o que é apurado |
| `Perc_Part_ABC` | `vltabela ÷ soma(vltabela) × 100` — a **mesma** receita bruta da coluna; recalculado, diferença máxima 1e-14 |
| Ordem da grade | **`ORDER BY RECEITA_BRUTA desc`** — a ordem da grade acompanha o campo da curva (no R47 era `LB desc`) |
| Classes | **A 79 · B 895 · C 4.534**, nenhum X; recalculado, nenhuma divergência |

- **Sem X aqui** porque não há receita bruta negativa: o acumulado termina exatamente em 100, e os
  **610 produtos de receita bruta zero** (597 só com estoque, mais os só com devolução) ficam com
  acumulado 100 e caem em **C**. No R47 os de lucro zero foram para X porque o acumulado já tinha
  passado de 100.
- **A classe de um produto sem venda depende do campo:** C na receita bruta, X no lucro bruto.

**Para a web:** a ordem da grade é o campo da curva, decrescente; para o LUCRO BRUTO, a grade
ordena pelo LB **com** ST e a curva pelo LB **sem** ST (R47). Produtos sem valor no campo entram
na curva com acumulado igual ao final.

## R49 — Curva ABC pelo CMV DEVOLUÇÃO, agrupado por Produto

**Apuração em 21/12/2026, das 11:19:17 às 11:21:29** (95 s), sem fechar a rotina. Igual ao R47,
só com o campo da curva em **CMV DEVOLUÇÃO** (cortes 30/80/100/100/100). Arquivos em
`referencia-oficial/R49/`; o print dos filtros foi tirado antes de apurar (grade do R48).

| | |
|---|---|
| Linhas e valores | os mesmos 5.508 produtos do R47, todos iguais em todas as colunas |
| `Perc_Part_ABC` | `vlcmvdevol ÷ soma(vlcmvdevol) × 100` — a coluna CMV Dev.; soma 668.257,96, recalculado com diferença máxima 4e-15 |
| Ordem da grade | **`ORDER BY CMV_DEV desc`** — confirma que a grade segue o campo da curva |
| Classes | **A 25 · B 229 · C 5.254**, nenhum X; recalculado, nenhuma divergência |

- Só **1.632** produtos têm CMV de devolução, todos positivos. Os **3.876 sem devolução** fecham
  o acumulado em 100 e caem em **C** — a classe C aqui é quase toda "produto sem devolução".

**Para a web:** mesma regra do R48. Vale avaliar, para a versão web, se produto com zero no campo
deveria ficar fora da curva — hoje ele engorda a classe C; manter igual até decisão.

## R50 — Curva ABC pela QDE BONIFICAÇÃO, agrupado por Produto

**Apuração em 21/12/2026, das 11:23:26 às 11:25:30** (91 s), sem fechar a rotina. Igual ao R47,
só com o campo da curva em **QDE BONIFICAÇÃO** (cortes 30/80/100/100/100). Arquivos em
`referencia-oficial/R50/`; o print dos filtros foi tirado antes de apurar (grade do R49).

| | |
|---|---|
| Linhas e valores | os mesmos 5.508 produtos do R47, todos iguais em todas as colunas |
| `Perc_Part_ABC` | `QDE_BNF ÷ soma(QDE_BNF) × 100` — a coluna QDE BNF (quantidade, não valor); soma 8.274 = rodapé; recalculado, diferença máxima 4e-14 |
| Ordem da grade | **`ORDER BY QDE_BNF desc`** |
| Classes | **B 4 · C 5.504 — nenhum A**; recalculado, nenhuma divergência |

- Só **99** produtos tiveram bonificação. O primeiro (60701, 5.888 unidades) sozinho é **71,2%**
  do total: o acumulado dele já passa do corte A (30) e ele cai em **B**. **A classe A fica vazia
  quando o primeiro item sozinho passa do corte A** — a regra é "acumulado ≤ corte", sem garantir
  o primeiro item na classe mais alta.
- Os 5.409 sem bonificação ficam em C, como no R48 e no R49.
- A curva usa a **quantidade** bonificada; o valor (coluna Bonificação, R$ 100.317,08) não é campo
  da curva neste combo.

**Para a web:** reproduzir a regra pura do acumulado, inclusive a classe A vazia.

**Eixo I fechado (R47–R50):** a grade ordena pelo campo da curva, decrescente; a curva usa a
própria coluna, **exceto no LUCRO BRUTO**, que usa o LB sem ST; classe = primeiro corte que o
acumulado (ordenado pelo percentual, decrescente) não ultrapassa, senão X; produtos com zero no
campo ficam com o acumulado final — C quando ele é 100, X quando passou de 100.

## R51 — Comparativa por MÊS, outubro E novembro/2026, agrupado por RCA

**Apuração em 21/12/2026, das 11:31:56 às 11:41:38 — 9 min 41 s** (188 s na consulta; o resto,
das 11:36:13 às 11:41:38, é a tela montando as colunas). Filial 7, Tempo Real ligado, só 17 - RCA,
COMPARATIVA · MES, **Outubro 2026 `E` Novembro 2026**, as 18 métricas habilitadas marcadas.
Arquivos em `referencia-oficial/R51/`.

**A tela da comparativa** (prints `R51_print_periodo_comparativa`, `_combo_A_E`, `_janela_metricas`):

- O item 5 deixa de ter datas: vira **mês + ano**, um combo **`E`/`A`** e **mês + ano**. `E` = os
  dois meses como períodos separados; `A` = intervalo contínuo (R52).
- O item 9 (curva ABC) fica bloqueado em NÃO.
- Ao apurar abre "ESCOLHA QUAL CAMPO DESEJA COMPARAR": 20 métricas, **Qde Estoque e Valor Estoque
  bloqueadas** (o estoque só entra agrupando por Produto). As 18 viram `VALOR0`…`VALOR16` e
  `VALOR19` no SQL.

**O SQL:**

| | |
|---|---|
| Período | `(DATA BETWEEN 01/10 AND 31/10) OR (DATA BETWEEN 01/11 AND 30/11)` na venda e na devolução |
| Agrupamento | `CODRCA, RCA, REF, ANO` — uma linha por RCA e mês; a tela pivota em colunas, uma banda por mês, a partir de `pkg_data.fnc_retornadatas` |
| Ordem | **`ORDER BY CODRCA`** — não pela receita líquida, como na linear |
| %Despesas | a consulta usou **01/11–30/11**, as datas do item 5 que ficaram escondidas da apuração linear anterior — **não acompanha os meses da comparativa** (33,516 = o de novembro). Só o cabeçalho usa esse número; nenhuma métrica da comparativa depende dele |
| Rodapé | **não há** linha de totais na comparativa |

**Conferência:** 286 RCAs (a união dos dois meses), nenhum repetido; 24 têm um dos meses todo
zerado (ex.: 399, só devolução em outubro). **Novembro bate com o R01 nos 275 RCAs** em RB,
desconto, devolução, RL, CMV e CMV dev.

| Mês | RB | Desconto | Devolução | RL | CMV líq. | LB da comparativa |
|---|---:|---:|---:|---:|---:|---:|
| Outubro | 44.166.501,58 | 3.158.444,54 | 1.022.914,54 | 35.369.823,35 | 26.744.127,90 | 13.241.014,60 |
| Novembro | 38.903.669,88 | 2.768.903,84 | 961.455,64 | 31.396.556,40 | 23.982.179,29 | **11.191.131,11** |

**Três diferenças da comparativa para a linear, na mesma aba:**

1. **Lucro Bruto sem ST.** `VALOR12 = (RB − Dev − Desc) − CMV + CMV dev`, sem `− VLST_LIQ`: confere
   em 572 de 572 células. Novembro dá **11.191.131,11** contra **7.414.377,11** na linear (R01) — a
   diferença é exatamente o ST líquido, 3.776.754,00. É o mesmo LB da curva ABC (R47). **%LB** e
   **%MKP** também saem sem ST (e o %MKP sem PIS/COFINS). A Receita Líquida continua **com** ST.
   Ex.: RCA 42 em novembro — LB 35.802,38 na comparativa, 25.195,76 no R01.
2. **% Part Receita Liq. sobre os dois meses juntos.** O `sum() over (partition by '')` cobre as
   linhas dos dois meses: outubro soma 52,98% e novembro 47,02%. RCA 42 em novembro: 0,15416
   (sobre outubro + novembro), e não 0,32783 (só novembro).
3. **Sem %AH**, como o roteiro previa: só os valores de cada mês, lado a lado.

**Para a web — decidido em 21/12/2026** ([DIVERGENCIAS nº 5](DIVERGENCIAS.md#5-comparativa-com-as-mesmas-contas-da-linear)):
as diferenças 1 e 2 se alinham com a linear. O %Despesas e a ordem por código são detalhes de tela.

## R00d — Janela do Col Calculada (sem gravar nada)

Prints em `referencia-oficial/R00d/`, 21/12/2026. A grade de fórmulas está vazia (matrícula 4893
não tem coluna calculada), e a janela foi fechada sem Confirmar.

| Operação | Campo | Demais controles |
|---|---|---|
| **Contar** | Cliente, Cliente Princ., Ramo Ativ., Ger.Geral, Ger.Área, RCA, Cidade, Praça, Rota, Região, UF, Motorista, Produto, Departamento, Seção, Categoria, Sub-Categoria, Comprador, Fornecedor, Fornecedor Princ. | — |
| **Cálculo** | Rec.Bruta, Desconto, %Desc., Devolução, %Dev., Rec.Liq., CMV, CMV Dev., CMV Liq., LB, %LB, Markup, Prazo Méd., Qde Ven/Fat, Qde Cx. Ven/Fat, Qde Dev., Qde BNF, Peso Bruto, Vlr BNF | Operador `+ − * / ( )` e um Valor numérico |

- **A coluna calculada só acrescenta colunas** (`FORM_n`); não altera a fórmula de nenhuma coluna
  existente — o LB sem ST da comparativa (R51) é fixo no código, não depende dela.
- **O ST líquido não é campo da fórmula.** Dá para chegar no LB com ST por `Rec.Liq. − CMV Liq.`,
  mas não verificado se a coluna calculada aparece na comparativa nem qual LB o campo "LB" usa lá:
  exigiria gravar em `tab_ger_formula` na produção (R56).

## R52 — Comparativa por MÊS, outubro A novembro/2026 (intervalo contínuo)

**Apuração em 21/12/2026, das 12:02:30 às 12:12:31 — 10 min** (179 s na consulta; das 12:07:02 às
12:12:31 a tela montando as colunas). Igual ao R51, só com o combo do meio em **`A`**. Arquivos em
`referencia-oficial/R52/` — o print dos filtros foi tirado antes de apurar (grade do R51).

| | R51 (`E`) | R52 (`A`) |
|---|---|---|
| Período no SQL | `(DATA BETWEEN 01/10 AND 31/10) OR (DATA BETWEEN 01/11 AND 30/11)` | **`DATA >= 01/10 AND DATA <= 30/11`** |
| Meses da grade | `fnc_retornadatas` de cada período, unidos | `fnc_retornadatas(01/10, 30/11)` |
| Resultado | 286 RCAs | **idêntico ao R51 célula a célula** (286 RCAs, as duas bandas) |

- Com meses seguidos, `E` e `A` dão o mesmo resultado: o `A` só troca os dois intervalos por um.
  A diferença aparece com meses **não** seguidos (ex.: setembro `E` novembro pula outubro; `A`
  traz os três) — dedução do SQL, não medida.
- %Despesas, fórmulas e ordem: iguais ao R51 (a divergência nº 5 vale igual).

**Para a web:** `E` = lista de períodos; `A` = do primeiro ao último, uma banda por mês do
intervalo.

## R53 — Comparativa por TRIMESTRE, 3º E 4º/2026

**Apuração em 21/12/2026, das 12:17:45 às 12:32:27 — 14 min 41 s** (462 s na consulta; das
12:25:54 às 12:32:27 a tela montando as colunas). Filial 7, por RCA, 18 métricas, combo `E`.
Arquivos em `referencia-oficial/R53/` (o print dos filtros foi tirado antes de apurar, com a grade
do R52).

**Montagem dos períodos:**

| | 3º trimestre | 4º trimestre |
|---|---|---|
| Período no SQL | `BETWEEN 01/07/2026 AND 30/09/2026` | `BETWEEN 01/10/2026 AND **31/12/2026**` — o fim do trimestre, não a data de hoje |
| `REF` | `DECODE(mês, 1,1,2,1,3,1, 4,2,5,2,6,2, 7,3,8,3,9,3, 10,4,11,4,12,4)` | idem |

- **Uma banda por trimestre** ("3º Trimestre/2026", "4º Trimestre/2026"), não por mês.
- O 4º trimestre vai até 31/12 e, por isso, traz o **dezembro parcial**: 4º tri − (outubro +
  novembro do R51) dá RB 27.472.630,30, contra 27.449.942,57 do dezembro do R18 (apurado às
  10:45; a diferença, +22.687,73, é faturamento das 10:45 às 12:18).
- 326 RCAs; 29 zerados no 3º e 30 no 4º.

| Total | 3º trimestre | 4º trimestre |
|---|---:|---:|
| Receita Bruta | 114.810.739,57 | 110.542.801,76 |
| Desconto | 8.533.693,42 | 7.370.991,36 |
| Devolução | 2.482.449,01 | 2.773.736,66 |
| Receita Líquida | 92.414.074,19 | 89.472.782,58 |
| % Part RL | 50,81 | 49,19 |
| CMV | 72.270.708,20 | 69.824.003,17 |
| CMV Dev. | 1.732.870,47 | 1.939.237,97 |
| Lucro Bruto (sem ST, como na 9815) | 33.256.759,40 | 32.513.308,55 |

- Fórmulas iguais às do R51: LB sem ST em 652 de 652 células, % Part sobre os dois trimestres
  juntos — a [divergência nº 5](DIVERGENCIAS.md#5-comparativa-com-as-mesmas-contas-da-linear)
  vale igual.

**Para a web:** o trimestre é `REF = ceil(mês/3)`; o período é o trimestre inteiro, mesmo que
ainda não tenha terminado. O %Despesas continua com as datas residuais do linear (33,516).

## R54 — Comparativa por ANO, 2025 E 2026

**Apuração em 21/12/2026, das 12:36:38 às 13:11:17 — 34 min 38 s** (1.380 s, 23 min, só na
consulta; das 13:02:10 às 13:11:17 a tela montando as colunas). Filial 7, por RCA, 18 métricas,
combo `E`. No ANO, os combos de mês ficam vazios (`--------`); só os anos valem. Arquivos em
`referencia-oficial/R54/` (o print dos filtros foi tirado antes de apurar, com a grade do R53).

**Suspeita do levantamento confirmada (§10 nº 10):**

| | 1º período | 2º período |
|---|---|---|
| Período no SQL | `BETWEEN 01/01/2025 AND 31/12/2025` | `BETWEEN **01/12/2026** AND 31/12/2026` |
| Banda da grade | "2025" | "2026" — **só dezembro** |

A banda "2026" é o **dezembro de 2026**, não o ano:

| Total | 2025 | "2026" | Dezembro (R53: 4º tri − outubro − novembro do R51) |
|---|---:|---:|---:|
| Receita Bruta | 511.192.519,68 | 27.472.774,32 | 27.472.630,30 |
| Devolução | 10.893.156,02 | 789.366,48 | 789.366,48 |
| Receita Líquida | 409.764.900,76 | 22.706.522,20 | 22.706.402,83 |
| CMV | 319.687.494,70 | 17.715.938,33 | 17.715.841,66 |
| Lucro Bruto (sem ST) | 147.415.827,32 | 8.081.203,89 | 8.081.162,83 |
| % Part RL | 94,75 | 5,25 | — |

- A diferença de 144,02 na RB é faturamento entre as duas apurações (12:18 e 12:39); a devolução
  bate ao centavo.
- 434 RCAs; 67 zerados em 2025 e 160 na banda "2026". LB sem ST em 868 de 868 células.
- O usuário que compara 2025 com 2026 vê um ano inteiro contra um mês: % Part 94,75 × 5,25.

**Para a web:** o 2º período é o ano final inteiro, de 01/01 a 31/12 — decidido em 21/12/2026
([DIVERGENCIAS nº 6](DIVERGENCIAS.md#6-comparativa-por-ano-com-o-ano-final-inteiro)).

## R55 — coluna %LB−%DE, agrupado por Produto

**Apuração em 21/12/2026, das 14:58:36 às 15:01:07 (2 min 30 s; 114 s na consulta principal).**
Filial 7, 01/11 a 30/11/2026, faturamento, `< TODOS >`, linear, cli. esp. NÃO com FCont desmarcado,
deduzir devolução SIM com CKT desmarcado, `CPF,CNPJ`, curva ABC NÃO, 10 colunas, Tempo Real
ligado, agrupando só por **18 - PRODUTO**, 33 desmarcado com `1,3,5,6,8`. Arquivos em
`referencia-oficial/R55/` (com um print da grade rolada até o %LB−%DE).

A parte "por RCA" do roteiro já estava coberta pelo [R01](#r01--cenário-base): a coluna %LB−%DE é a
última da grade, depois de Pr.CX, e vem visível para o usuário 4893 (acesso 17).

| | |
|---|---|
| %Despesas | **33,516**, igual ao R01: a consulta do %Desp usa só filial, período, tipo de venda e cliente especial — não muda com o agrupamento |
| SQL | `Case when RECEITA_LIQUIDA <= 0 then 0 else (PERC_LB - 33.516) end as LB_DE` — o %Desp entra como **literal** no SQL principal |
| %LB−%DE | confere em **5.508 de 5.508** produtos (tolerância de 0,0005) |
| RL ≤ 0 | 652 produtos com %LB−%DE = 0, entre eles os 596 que só aparecem pelo estoque |
| Sinal | só **529** produtos com %LB−%DE positivo; 4.327 com RL > 0 ficam zero ou negativos |
| Rodapé | %LB−%DE **em branco** no total, como no R01 |
| Contra o R22 | o SQL principal é **idêntico** ao do R22 (`diff`), e a exportação bate **célula por célula** nas 5.508 linhas e 27 colunas numéricas, quatro dias depois — novembro não mudou na base |
| Totais | RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11: iguais ao R01 ao centavo |

## R57 — Imprimir no cenário-base

**Apuração em 21/12/2026, das 15:06:51 às 15:08:06; impressões às 15:10:52 (relatório) e 15:11:57
(gráfico).** Cenário do R01: filial 7, 01/11 a 30/11/2026, faturamento, linear, cli. esp. NÃO,
deduzir devolução SIM, `CPF,CNPJ`, Tempo Real ligado, agrupando só por **17 - RCA**. Arquivos em
`referencia-oficial/R57/`: `relatorio.pdf`, `grafico.pdf`, os prints da janela de escolha e das
duas pré-visualizações, e `monitor.txt` (o log também traz a apuração do R55, das 14:58).

| | |
|---|---|
| Janela "Listar" | o Imprimir pergunta **RELATÓRIO** ou **GRÁFICO** (rádio, RELATÓRIO marcado); um de cada vez |
| Banco | a impressão **não consulta nada**: o log não tem nenhuma linha depois da apuração das 15:07. O relatório é a grade que está na tela |
| Pré-visualização | janela de relatório com Print, Exportar para PDF, Page Setup, Design, margens; A4 em retrato, ajustado a **1 página de largura** |
| Cabeçalho | `9815 - GERENCIAL [v.25.06.18.01] - Rentabilidade  Fil: '7'  Período [FATURAMENTO]: 01/11/2026 a 30/11/2026`, e abaixo `<Filtro Vazio>` (o resumo dos filtros do Agrupar por) |
| Relatório | **5 páginas**; as 27 colunas da grade, na ordem da grade, com o título repetido em cada página; **275 RCAs**, os mesmos do R01 |
| Valores | rodapé igual ao R01 ao centavo (RB 38.903.669,88 · RL 31.396.556,40 · LB 7.414.377,11 · Pz. Médio 25 · %LB−%DE em branco); %LB−%DE confere com o R01 nos 275 RCAs; negativos entre parênteses, como na grade |
| Legibilidade | as 27 colunas cabem numa folha em retrato à custa da fonte: na pré-visualização o texto é **ilegível**, e no PDF o nome do RCA invade a coluna de Receita Bruta |
| Rodapé da página | `EMISSÃO: <data> <hora>` e `Página n Of N` |
| Gráfico | **1 página**: o mesmo gráfico de colunas da tela (Receita Líquida dos 10 primeiros RCAs), sem a grade |

**Para a web:** o impresso é a grade da tela, com título, filtros e paginação. Os pontos a melhorar
são de forma, não de número: paisagem ou seleção de colunas para caber legível, e o rótulo do RCA
sem invadir a coluna vizinha.

## R58a — todas as filiais: erro de dblink

**21/12/2026, 15:19:28 a 15:19:53.** Cenário do R58 (01/09 a 30/11/2026, por Produto), com as **9
filiais** da janela marcadas: 7, 12, 24, 25, 27, 34, 35 (01-ATACADO / DITRIB) e 1 ALFALOG, 28 EPC -
TRANSP (05-TRANSPORTA / ARMAZEM). Arquivos em `referencia-oficial/R58/` (`print_filiais.png`,
`print_filtros.png`, `print_erro.png`, `monitor_erro.txt`).

| | |
|---|---|
| Erro | `[FireDAC][Phys][Ora] ORA-02019: connection description for remote database not found`, seguido de `rollback` |
| Causa | a filial **1** é da base VALE: a consulta principal lê `PC*@DBLEPCTIVALE`, e esse dblink não existe no banco |
| %Desp | calculado antes do erro: **31,229**, um bloco por filial (1, 28, 7, 25, 24, 34, 35, 12, 27), todos **no banco local**, inclusive o da filial 1 |
| SQL principal | **um bloco só**, com todas as tabelas pelo dblink e `CODFILIAL IN` das 9 filiais. Se o dblink existisse, as 8 filiais locais seriam procuradas no banco remoto (LEVANTAMENTO §10 nº 30) |

Fora do escopo da web (DIVERGENCIAS nº 2: só filiais do banco local). O R58 é refeito sem a filial 1.

## R58 — oito filiais, setembro a novembro/2026, por Produto

**Apuração em 21/12/2026, das 15:36:39 às 15:42:55 — 6 min 15 s.** Filiais 7, 12, 24, 25, 27, 34, 35
e 28 (todas as da janela menos a 1, ver R58a), 01/09 a 30/11/2026, faturamento, `< TODOS >`,
linear, cli. esp. NÃO com FCont desmarcado, deduzir devolução SIM com CKT desmarcado, `CPF,CNPJ`,
curva ABC NÃO, 10 colunas, Tempo Real ligado, agrupando só por **18 - PRODUTO**, 33 desmarcado com
`1,3,5,6,8`. Arquivos em `referencia-oficial/R58/` (`print_filtros_2.png`, `print_resultado.webp`,
`export.xlsx`, `monitor.txt`).

| | |
|---|---|
| Tempo | **%Desp 33,1 s** (8 blocos, um por filial) · **consulta principal 307,6 s** (5 min 8 s) · o resto é a tela. Nenhum dblink |
| SQL principal | um bloco só, `CODFILIAL IN` das 8 filiais na devolução, no faturamento e no estoque |
| Linhas | **7.289 produtos** · 484 só com estoque · 468 com movimento e sem estoque · 552 com RL ≤ 0 |
| Totais | RB 220.603.971,34 · Desc. 15.113.796,59 · Dev. 5.549.742,46 · RL 187.792.088,91 · ST líq. 12.148.343,38 · CMV 153.325.506,54 · CMV Dev. 4.221.236,71 · CMV líq. 149.104.269,83 · **LB 38.687.819,09** · Vl.Estoque 106.036.204,42 · QDE 16.454.042 · QDE dev. 441.021 · Bonif. 800.362,69 · Peso 7.815.533,62 |
| Fórmulas | RL = RB − Desc. − Dev. − ST líq. e LB = RL − CMV líq. em **7.289 de 7.289** linhas |
| %Desp | **30,701**, um percentual único para as 8 filiais (§10 nº 27); %LB−%DE = %LB − 30,701 com RL > 0, senão 0, nas 7.289 linhas |
| %Desp com a filial 1 | no R58a, com a filial 1 marcada, deu **31,229**: os blocos do %Desp da filial 1 rodaram no banco local e acharam movimento dela aqui |
| Rodapé na tela | Abat./Desc., QDE Fat. e QDE CX Fat. aparecem **cortados** (`5.113.796,59`, `.6.454.042`, `!76.345,03`): a coluna é estreita para o número. A exportação traz o valor inteiro |
| Pz. Médio | **23,6954** no export: a média simples das 7.289 linhas (§10 nº 14) |

**Para a web:** o volume de três meses e oito filiais cabe numa consulta de cerca de 5 minutos na
9815. Na web, a meta é não passar disso: paginação ou virtualização da grade de 7 mil linhas, e
largura de coluna que acomode o total.

## R56 — Col Calculada: contagem de clientes e RL − CMV líq.

**21/12/2026.** Fórmulas criadas das 15:56 às 16:05; apuração das 16:09:19 às 16:11:08 (1 min 49 s;
92,7 s na consulta). Cenário do R01 (filial 7, novembro/2026, por RCA); no print dos filtros o Tipo
cliente estava em `< TODOS >`, e não em `CPF,CNPJ` — o SQL saiu idêntico ao do R01 (`diff`, tirando
as linhas FORM_), então na Época as duas opções não filtram nada. Arquivos em
`referencia-oficial/R56/` (prints numerados de 01 a 05, `export.xlsx`, `monitor.txt`).

**A janela grava na hora, não no Confirmar:**

| Ação na janela | O que o log mostra |
|---|---|
| ✔ verde ao lado de cada caixa | acrescenta o item ao campo FÓRMULA |
| **Adicionar** | valida com `select <fórmula> from dual` (com `COUNT(DISTINCT 1)` no lugar do campo), pega `NVL(max(codformula),0)+1` e faz **INSERT + commit** em `EPCTI.TAB_GER_FORMULA` |
| Adicionar com a FÓRMULA vazia | `select  from dual` → ORA-00936, `rollback`, nada gravado |
| Campo + Adicionar, sem operador | grava `<CAMPO> - 0.00` (o operador e o Valor 0,00 da tela entram) |
| **Lixeira** | só tira a linha da grade. O DELETE vai ao banco **no próximo Adicionar**, junto com o INSERT da fórmula nova (16:02:47: DELETE 2464 e 2465, INSERT 2466; 16:05:53: DELETE 2467 e 2468, INSERT 2469) |
| Lixeira + **Confirmar** | **não grava nada**: a janela fecha, o log não tem DELETE (16:12:41, `monitor_exclusao_1.txt`) e, ao reabrir, as fórmulas continuam lá. **Pela tela, não dá para ficar sem nenhuma fórmula** |

Gravadas: 2464 a 2469; ao fim da apuração ficaram **2466** (` COUNT(DISTINCT CODCLI) `) e **2469**
(` RECEITA_LIQUIDA - CMV_LIQ`), as duas com `NOME_CAMPO = 'NOVOCAMPO'` e `ATIVO = 'S'`. O código vem
de `max + 1` sem sequence nem lock.

**Na consulta:**

- COUNT: `, ( COUNT(DISTINCT CODCLI) ) as FORM_2466` no `GROUP BY` mais interno, repassado pelos níveis de cima.
- Cálculo: `, ( RECEITA_LIQUIDA - CMV_LIQ) as FORM_2469` no SELECT de fora, com os nomes das colunas da grade.
- O resto do SQL é idêntico ao do R01.

| | |
|---|---|
| Grade | as 27 colunas do R01 com os mesmos valores, nos 275 RCAs; mais duas colunas no fim, **as duas com o título "NOVOCAMPO"** |
| Contagem (FORM_2466) | clientes distintos **com venda ou devolução** no período: 2 RCAs só com devolução contam 1 cliente cada (6896, 5960). Máximo 140 (577 PEDRO VITOR); soma 14.000. **Rodapé em branco** |
| RL − CMV líq. (FORM_2469) | igual ao **Lucro Bruto** da grade em 275 de 275 (o LB da linear já desconta o ST). Rodapé em branco |
| Tempo | 92,7 s na consulta, na faixa do R01 |

**Para a web:**

- As fórmulas do usuário continuam na `tab_ger_formula`, a mesma da 9815, para quem já tem coluna lá continuar com ela na web. **Decisão do Gabriel em 28/12/2026**, no lugar da sugestão de 21/12/2026 (uma tabela nova).
- A contagem é a da 9815, e conta quem só devolveu: a mesma coluna aparece nas duas telas e não pode dar dois números. Também de 28/12/2026, no lugar da sugestão de contar só quem comprou.
- Na web, excluir uma fórmula grava na hora. Na 9815 a exclusão depende do próximo Adicionar (tabela acima).
- O desenho é o da [ESPECIFICACAO_COLUNAS_CALCULADAS.md](ESPECIFICACAO_COLUNAS_CALCULADAS.md); o que difere da 9815 está no [DIVERGENCIAS nº 9](DIVERGENCIAS.md#9-colunas-calculadas-com-total-e-sem-erro-na-divisão-por-zero).

**Limpeza:** o ✔ do rodapé da grade não habilita depois da lixeira (`print_06_grade_vazia_sem_gravar.png`). Em 21/12/2026 o Gabriel rodou no banco `DELETE FROM tab_ger_formula WHERE codrotina = 9815 AND matricula = 4893 AND codformula IN (2466, 2469)` → 2 linhas, `COMMIT`. A consulta de conferência voltou vazia: a matrícula 4893 está sem coluna calculada, como antes do R56.

## R59 — cenário-base no Minas Rural (sem monitor)

**21/12/2026, 16:25:42 a 16:25:54 (11 s).** Base Minas Rural, executável **v.24.12.30.01** (a da Época
é v.25.06.18.01), usuário 1752, **filial 10 [GBH] CT - CONTAGEM**, novembro/2026, faturamento,
linear, cli. esp. NÃO, deduzir SIM, `CPF,CNPJ`, Tempo Real ligado, por RCA. Arquivos em
`referencia-oficial/R59/` (filiais, filtros, resultado, `export.xlsx` (19 RCAs). **Sem log do monitor**, que não está disponível nessa base. Por isso
as regras do Minas Rural ficam documentadas pelo fonte
([LEVANTAMENTO §9](LEVANTAMENTO_FONTE.md#9-bifurcações-por-base)), não medidas.

| | |
|---|---|
| Filiais na janela | 01-G1-GRANDE BH: 2, 8, 10, 13, 14, 18, 21, 23, 29, 30, 36 · 02-G2-NOROESTE: 33 · 03-G3-SUL: 38, 41 · 04-G4-LESTE: 37 · 06-LOJA FECHADA: 11 (`**FECHOU**`) |
| Totais (print) | RB 720.791,90 · Desc. 8.841,44 · Dev. 5.953,68 · **ST líq. 0,00** · RL 705.996,77 · CMV 507.090,90 · CMV Dev. 3.924,55 · CMV líq. 503.166,35 · **LB 202.830,42** · %LB 28,730 · Pz. Médio 29 |
| Grade | as **mesmas 27 colunas** da Época, na mesma ordem; **19 RCAs** |
| Fórmulas | RL = RB − Desc. − Dev. − ST e LB = RL − CMV líq. em **19 de 19** linhas |
| ST | **zero nas 19 linhas**: no Minas Rural a filial 10 não tem ST na venda |
| %LB−%DE | %LB − 70,904 nas 19 linhas (todas com RL > 0, todas negativas) |
| %Despesas | **70,904**, contra 33,516 na filial 7 da Época. Lê o `EPCPARDRE` e o `PCLANC` do Minas Rural; não medido o porquê de ser tão alto |
| Rodapé | %MKP **5.168,245** (ΣLB ÷ ΣCMV Dev., §10.7: 202.830,42 ÷ 3.924,55) · Pz. Médio 28,9474, média simples das 19 linhas (§10.14) |

**Web contra esta exportação, em 23/12/2026: BATE**, 19 de 19 linhas, todas as colunas e o rodapé, em 13,8 s
(`KPI_BASE=MinasRural`, `rt14 --so R59`). Prova o faturamento, a devolução, o CMV e o %Desp de lá. **Não prova** as regras do estoque
(por RCA a grade não o mostra) nem a da seção 1401 (não se sabe se a filial 10 a vendeu no mês): isso ficou provado no
[R60, no R61 e no R62](#r60-r61-e-r62--estoque-e-seção-1401-no-minas-rural-sem-monitor), por filial, departamento e seção.

**Para a web:** as quatro regras da tabela do §9 viram campos de `Bases` (seção sem custo,
departamento e fornecedor fora do estoque). Pela regra do projeto, **uma regra do Minas Rural só se
liga depois de medida contra a 9815 de lá**; sem monitor, a medição é a grade da web contra esta
exportação (`referencia-oficial/R59/export.xlsx`), não o SQL. E o executável de lá é **outra versão**
(dezembro/2024): o fonte que temos pode não ser o que roda no Minas Rural.

## R63 — as colunas calculadas criadas na web, lidas pela 9815

**28/12/2026, das 12:33:22 às 12:34:47 (1 min 24 s; 69,8 s na consulta).** Época (v.25.06.18.01), usuário 4893. O cenário é o do
R01: filial 7, novembro/2026, faturamento, linear, cli. esp. NÃO, deduzir SIM, tipo cliente `< TODOS >`, Tempo Real ligado, por RCA.
Antes, na janela da web, foram criadas quatro colunas: Clientes, Mix, Receita Líq. ÷ Peso Br. e Receita Líq. ÷ Clientes. A exportação
da web é das 12:32. Arquivos em `referencia-oficial/R63/` (`export.xlsx` da 9815, `web.xlsx`, `monitor.txt` e quatro prints).

| | |
|---|---|
| O que a 9815 leu | as três primeiras: 2464 (`COUNT(DISTINCT CODCLI)`), 2465 (`COUNT(DISTINCT CODPROD)`) e 2466 (`RECEITA_LIQUIDA / NULLIF(PESOBRUTO, 0)`), com os nomes dados na web |
| A "só na web" | **não entra** na apuração (as leituras filtram `codrotina = 9815`) **nem aparece na janela** Col Calculada (`print_03_col_calculada.png`) |
| Apuração | sem erro. As três colunas saem no fim da grade, com o rodapé em branco |
| Web contra a 9815 | **BATE**: os mesmos 275 RCAs, na mesma ordem, e as 29 colunas iguais (7.975 células, diferença máxima de 4e-11) |
| Mix | primeira referência da 9815: soma 134.696 nos 275 RCAs. A de Clientes é 14.000, a mesma do R56 |
| Receita Líq. ÷ Clientes | só na web: igual à divisão das duas colunas nas 275 linhas |

O R63 não exercita a divisão por zero: nenhum RCA tem o Peso Br. zerado.

## R60, R61 e R62 — estoque e seção 1401 no Minas Rural (sem monitor)

**23/12/2026, na 9815 de lá (v.24.12.30.01), usuário 1752.** Novembro/2026, linear, cli. esp. NÃO, deduzir SIM, `CPF,CNPJ`,
Tempo Real ligado, por **1-Filial, 19-Departamento e 20-Seção**. Quinze filiais: 2, 8, 10, 13, 14, 18, 21, 23, 29, 30, 33, 36, 37,
38 e 41 (a 11, fechada, fora). Exportações e prints em `referencia-oficial/R60/`, `R61/` e `R62/`.

| | R60 — faturamento | R61 — faturamento com FCont | R62 — venda |
|---|---|---|---|
| Hora e tempo | 11:51:31, 42 s | 11:54:20, 28 s | 11:59:18, 28 s |
| 35 - CFOP (caixa desmarcada) | vazio | `5102,5502...`, preenchido pelo FCont | `5102,5502...`, **sobra do R61** |
| Linhas | 1.458 | 1.320 | 1.279 |
| Vl. Estoque | 9.463.048,26 | 6.276.174,33 | 6.274.872,43 |
| Receita bruta | 3.040.228,29 | 3.282.470,33 | 1.164.713,36 |
| Devolução | 17.475,90 | 0,00 | 0,00 |
| Receita líquida | 2.987.061,05 | 3.244.049,96 | 1.136.022,32 |
| CMV | 2.129.530,58 | 2.232.298,09 | 837.210,30 |
| %Despesas | 62,684 | 62,684 | 62,684 |
| **Departamento 14: estoque** | **0,00** (4 linhas, com venda de 305,10) | **1.301,90** (10 linhas) | **0,00** |
| **Seção 1401** | **ausente** | receita 7,97 · **CMV 4,37** | receita 7,97 · **CMV 0,00** |
| Departamento 16: estoque | 283.298,06 | 278.537,65 | 278.537,65 |

**O que as exportações provam na 9815 do Minas Rural:**
- o **departamento 14** fica fora do estoque sem FCont e volta com ele: 6.276.174,33 − 6.274.872,43 = **1.301,90**, o estoque dele;
- o **departamento 16**, que a Época tira, **fica** no estoque de lá;
- a **seção 1401** sai do faturamento; na venda ela entra com **CMV zero**; com FCont entra com o **custo contábil**.

**O R62 tem o CFOP preenchido.** Desmarcar o FCont não limpa o campo do 35, e a lista de saída ficou valendo. A venda não filtra CFOP,
mas a devolução e o estoque filtram: por isso a devolução é zero e o estoque é o do R61 sem o departamento 14. O cenário vale como
saiu: na web ele é pedido com a mesma lista no filtro de CFOP (`cenarios_minas_rural.json`). A lista inteira não aparece no print; a usada é a
do fonte (`UBase.pas:22687`).

**Web contra estas exportações, em 23/12/2026: os três BATEM**, todas as linhas, todas as colunas e o rodapé (`KPI_BASE=MinasRural`,
`rt14 --rotulo final`, tempos em `validacao/tempos/final_minas_rural.tsv`). O R59 foi repetido na mesma rodada e continua batendo.

| Cenário | Linhas | 9815 | Web |
|---|---|---|---|
| R59 | 19 | 11 s | 10,4 s |
| R60 | 1.458 | 42 s | 25,7 s |
| R61 | 1.320 | 28 s | 9,1 s |
| R62 | 1.279 | 28 s | 8,4 s |

A lista de CFOP do fonte dá os mesmos números que a de lá, embora o executável seja outro. Com isso as regras por base da
Rentabilidade (seção 1401, departamento 14 e nenhum fornecedor fora do estoque) estão medidas contra a 9815 do Minas Rural.

## A conferência da API com as exportações (rt14)

**Em 29/12/2026, depois das linhas em blocos: 38 cenários batem, R11 e R18 saem como esperado e 12 divergem.** O R11 é a
[divergência aprovada nº 4](DIVERGENCIAS.md#4-mostra-cli-esp-apenas-filtra-também-a-devolução), e o R18 é dezembro, ainda aberto. As 12
são de dados que mudaram depois das exportações, de 17 e 18/12:

| Cenário | Em 23/12 | O que mudou |
|---|---|---|
| R03 | divergia | o pedido 4028027307, do RCA 4028, foi faturado em 21/12 (+155,64). Depois de 23/12 saíram 404,42 do RCA 3475 |
| R04 | divergia | o mesmo pedido deixou de ser não faturado. Depois de 23/12 saíram os 1.914,70 do RCA 5055, a linha inteira dele |
| R02 | batia | as duas saídas depois de 23/12: juntas, dão exatamente os −2.319,12 do rodapé |
| R19 | divergia, igual | a devolução e a bonificação da filial 12 mudaram entre 17 e 18/12: o R06, exportado no dia 18, bate |
| R21 | divergia | a categoria de quatro clientes; em 23/12 eram dois |
| R26, R27 e R28 | divergiam, iguais | tudo o que era do fornecedor 66 passou para o 629: receita de 3.768,87, estoque de 46.586,32 e 34 unidades |
| R29 | divergia, igual | o comprador 183 ganhou 170,29 de receita; o total é o mesmo |
| R32 e R33 | batiam | a praça e a rota de clientes da região de Governador Valadares; o total é o mesmo |
| R40c | divergia | a tributação dos produtos, que continua mudando; o total é o mesmo |

Fornecedor, comprador, tributação, categoria, praça e rota saem do **cadastro de hoje**, na web e na 9815. Quando ele muda, novembro
muda junto, e a exportação fica para trás.

**Não é a consulta.** O SQL que a API monta para os 53 cenários que ela aceita é idêntico, byte a byte, ao de 23/12; e o `rt05` ao
`rt08`, que o comparam com o do monitor da 9815, passaram inteiros no mesmo dia (117 conferências). Por isso a reexportação do R28, do
R29 e do R40c, que estava pendente, deixou de ser necessária.
