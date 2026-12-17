# Giro e cobertura pelo data mart: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A venda dos meses da grade e do papel passa a vir do data mart da 9815 (líquida, pela data
da nota), e a cobertura ganha duas contas (A: 3 meses fechados; B: ritmo do mês por dias úteis), com
hover explicando a conta da linha.

**Architecture:** A `ConsultaPaginada` deixa de ler `PCEST.QTVENDMESn` e soma a
`TAB_GER_DM_FAT_PROD` por `OUTER APPLY`, só para as linhas da página. Ela também conta os dias úteis
da `PCDIASUTEIS`. Os aliases `QTVENDMES..3` continuam os mesmos, então DTO, grade e papel não mudam de
nome, e entram dois campos novos de dias úteis. As contas ficam em uma lib pura do front
(`lib/coberturaDoEstoque.ts`), usada pela grade e pelo papel.

**Tech Stack:** .NET 10 + Dapper (Oracle 19c), Next.js 16 / React 19 / TypeScript strict, testes
`.mjs` com `node --experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-12-17-simulador-giro-e-cobertura-design.md` (aprovada em
17/12/2026, com D4, D5 e D6).

## Global Constraints

- Só leitura. Nada de INSERT, UPDATE, DELETE, DDL ou índice. Índice faltando: parar e falar com o DBA
  pelo Gabriel.
- Nunca executar query no banco. As consultas vão para o Gabriel, e o trabalho segue com o JSON que ele
  colar. Cada bloco devolve UMA célula JSON (`JSON_OBJECT … FROM dual`, `NULL ON NULL`).
- Nunca subir nem reiniciar a API (processo do Gabriel). O build vai para `-p:OutDir=<scratchpad>/build/`.
- Nenhum commit: o Gabriel commita. Nenhuma biblioteca nova.
- A grade do dia a dia não pode ficar mais lenta: o tempo é medido antes e depois (Task 1 e Task 6).
- Venda do mês = `SUM(qde) - SUM(qde_dev)` da `TAB_GER_DM_FAT_PROD` com `CONDVENDA IN (1,3,5,6,8)`,
  pela filial + produto da linha, **sem filtro de comprador** (D6). O mês atual vai até ONTEM
  (`data < TRUNC(SYSDATE)`).
- Dias úteis = `COUNT(*) FROM PCDIASUTEIS WHERE NVL(DIAVENDAS, DIAFINANCEIRO) = 'S' AND CODFILIAL = filial`.
- Disp = `NVL(QTESTGER,0) - NVL(QTRESERV,0) - NVL(QTBLOQUEADA,0)` (D4, não muda). Disp negativo conta 0.
- GMês = `ROUND((m1 + m2 + m3) / 3, 2)`. Cob = Disp ÷ GMês. Ritmo = venda até ontem ÷ dias passados ×
  dias do mês. CobRitmo = Disp ÷ Ritmo.
- TOTAL do produto: Σ Disp ÷ Σ GMês. No ritmo, Σ Disp ÷ Σ Ritmo das filiais que têm ritmo. Nunca a
  média das coberturas.
- Cores de hoje: `COBERTURA_MINIMA = 1`, `COBERTURA_MAXIMA = 3`. Cada conta tem a sua cor.
- Hover por `title` (padrão da casa), nos dois temas, `<ControlesDeExibicao />` intocado.
- Arquivos em CRLF: editar normalizando para LF e restaurando CRLF.

## Decisões tomadas neste plano (a conferir pelo Gabriel na leitura)

- **R1, o 5º dia útil (D5):** o ritmo aparece quando `diasPassados >= 4`, ou seja, com 4 dias úteis
  fechados até ontem: hoje é o 5º dia útil. Antes disso, "—".
- **R2, o quadro do produto:** a spec pede as duas coberturas no "quadro do produto", mas o
  `QuadroSimulacao` não mostra estoque nem vendas hoje. Fica de fora. A explicação vai no hover da grade
  e no `RELATORIO_PRE_COMPRA.md`.
- **R3, os aliases:** a soma do data mart devolve os mesmos nomes `QTVENDMES`, `QTVENDMES1..3`. O
  significado muda (líquido, por calendário) e os comentários dizem isso. O nome igual evita mexer em
  DTO, entidade e tipos sem ganho.

## Review Focus

- **Filial sem linha na `PCDIASUTEIS` no mês:** CobRitmo "—" com o hover "Filial sem calendário de
  dias úteis neste mês". Nunca divisão por zero nem `Infinity`. (Task 3, teste `semCalendario`.)
- **Produto sem nenhuma linha no data mart:** os 4 meses vêm 0, não nulo. Com estoque, "s/giro".
  Hoje o `PCEST` nulo deixa em branco, e isso muda. (Task 2 com `NVL`; Task 3 com o teste `s/giro`.)
- **Linha "#2"** (mesma filial, outra tributação): no TOTAL, as vendas e o ritmo contam uma vez por
  filial, como o estoque já conta. (Task 5, teste do total com a linha #2.)
- **Virada do ano:** em janeiro os meses −1..−3 são Dez, Nov e Out do ano anterior, nos rótulos e no
  SQL. (Task 2 com `ADD_MONTHS`; Task 4, sp31 com 05/01/2027.)
- **Dia 1º do mês:** a venda até ontem é 0 e os dias passados são 0. O ritmo fica "—" pelo R1, nunca
  "s/venda no mês". (Task 3, teste com `diasPassados = 0`.)

---

### Task 1: Consulta de conferência e medição (sp75), entregue ao Gabriel

**Files:**
- Create: `docs/rotinas/simulador-preco/validacao/sp75_giro_pelo_data_mart.sql`

**Interfaces:**
- Produces: os tipos de `TAB_GER_DM_FAT_PROD.CODFILIAL` e `PCDIASUTEIS.CODFILIAL`, que decidem a
  junção da Task 2. Também os índices das duas tabelas, os números do 65118/7 calculados no banco
  (o gabarito das Tasks 3 a 5) e o tempo de referência.

- [ ] **Step 1:** Escrever a sp75 com 4 blocos, cada um uma célula JSON:
  1. `ALL_TAB_COLUMNS` de `CODFILIAL`, `CODPROD`, `DATA`, `QDE`, `QDE_DEV` e `CONDVENDA` da
     `TAB_GER_DM_FAT_PROD`, e de `CODFILIAL`, `DATA`, `DIAVENDAS` e `DIAFINANCEIRO` da `PCDIASUTEIS`
     (tipo e tamanho).
  2. `ALL_IND_COLUMNS` das duas tabelas: nome do índice, colunas e posição.
  3. O 65118 na filial 7: as vendas líquidas de m−3, m−2, m−1 e do mês até ontem, o GMês, os dias
     úteis passados e os do mês, o Ritmo, a Cob e a CobRitmo, todos calculados no banco com as fórmulas
     das Global Constraints.
  4. A medição: o bloco 3 para os produtos × filiais de um fornecedor grande (o Gabriel escolhe, por
     exemplo o 234), com `SYSTIMESTAMP` antes e depois em milissegundos e a contagem de linhas.
- [ ] **Step 2:** Cabeçalho `RESULTADOS: (a preencher)` e a instrução: rodar em PRODUÇÃO, só leitura.
- [ ] **Step 3: PARADA.** Entregar ao Gabriel e esperar o JSON.
  - Com o resultado, registrar no cabeçalho e decidir a junção: se os tipos de `CODFILIAL` forem
    iguais aos da `ConsultaPaginada` (texto), comparação direta; se forem número, `TO_NUMBER(G.CODFILIAL)`
    do lado da página, nunca função na coluna da tabela grande.
  - **Se não houver índice que comece por produto ou filial no data mart: parar e falar com o
    Gabriel.**

### Task 2: A API passa a somar o data mart e os dias úteis

**Files:**
- Modify: `api-new-kpi/Infrastructure/Persistence/Queries/SimuladorPrecoQueries.cs` (`ConsultaPaginada` e o `<summary>` dela)
- Modify: `api-new-kpi/Domain/Entities/ProdutoSimulado.cs` (comentário de `QtVendMes*`; `DiasUteisPassados`, `DiasUteisMes`)
- Modify: o DTO da linha da grade e o mapeamento em `SimuladorPrecoService.cs` (por volta da linha 564)
- Modify: `client-new-kpi/types/simulador-preco.ts`
- Test: `docs/rotinas/simulador-preco/validacao/sp15_consulta_paginada.mjs` (atualizar), `docs/rotinas/simulador-preco/validacao/sp76_giro_data_mart_sql.mjs` (novo)

**Interfaces:**
- Consumes: a decisão de junção da Task 1.
- Produces:
  - linha da grade com `qtVendMes` (mês atual até ontem), `qtVendMes1..3` (m−1..m−3, líquidos,
    nunca nulos: `NVL(...,0)`) e `diasUteisPassados: number` / `diasUteisMes: number` (`0` sem
    calendário);
  - DTO C# `int DiasUteisPassados`, `int DiasUteisMes`, logo depois de `QtVendMes3`.

- [ ] **Step 1: Escrever a sp76 (guarda do SQL), lendo o `.cs` como texto:**
  - a `ConsultaPaginada` NÃO contém `ES.QTVENDMES`;
  - contém `TAB_GER_DM_FAT_PROD`, `CONDVENDA IN (1,3,5,6,8)`, `QDE_DEV`, `TRUNC(SYSDATE)` e
    `ADD_MONTHS(TRUNC(SYSDATE,'MM'), -3)`;
  - contém `PCDIASUTEIS` e `NVL(DIAVENDAS, DIAFINANCEIRO) = 'S'`;
  - NÃO contém `COD_COMPRADOR` (D6);
  - o `OUTER APPLY` vem DEPOIS de `WHERE G.RANKPRODUTO BETWEEN` (a soma é só da página);
  - nenhum bind novo: a lista de `:binds` é a mesma de antes.
- [ ] **Step 2:** Rodar a sp76. Esperado: FALHOU nas conferências do data mart.
- [ ] **Step 3: Alterar a `ConsultaPaginada`.**
  - Tirar `ES.QTVENDMES..3` do SELECT interno.
  - No SELECT de fora, ficam `G.*` e mais dois `OUTER APPLY` sobre `G`, depois do `WHERE` da página.
  - A ordem e os binds não mudam. A forma do SQL é esta, e a junção de filial sai da Task 1:

```sql
SELECT G.*, NVL(V.QTVENDMES,0) AS QTVENDMES, NVL(V.QTVENDMES1,0) AS QTVENDMES1,
       NVL(V.QTVENDMES2,0) AS QTVENDMES2, NVL(V.QTVENDMES3,0) AS QTVENDMES3,
       D.DIASUTEISPASSADOS, D.DIASUTEISMES
  FROM (...) G
  OUTER APPLY (SELECT SUM(CASE WHEN DM.DATA >= TRUNC(SYSDATE,'MM') THEN DM.QDE - NVL(DM.QDE_DEV,0) END) AS QTVENDMES,
                      SUM(CASE WHEN DM.DATA <  TRUNC(SYSDATE,'MM') AND DM.DATA >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-1) THEN ... END) AS QTVENDMES1,
                      ... -2, -3 ...
                 FROM TAB_GER_DM_FAT_PROD DM
                WHERE DM.CODPROD = G.CODPROD AND DM.CODFILIAL = <G.CODFILIAL conforme a Task 1>
                  AND DM.CONDVENDA IN (1,3,5,6,8)
                  AND DM.DATA >= ADD_MONTHS(TRUNC(SYSDATE,'MM'), -3) AND DM.DATA < TRUNC(SYSDATE)) V
  OUTER APPLY (SELECT COUNT(CASE WHEN DU.DATA < TRUNC(SYSDATE) THEN 1 END) AS DIASUTEISPASSADOS,
                      COUNT(*) AS DIASUTEISMES
                 FROM PCDIASUTEIS DU
                WHERE DU.CODFILIAL = <idem> AND NVL(DU.DIAVENDAS, DU.DIAFINANCEIRO) = 'S'
                  AND DU.DATA >= TRUNC(SYSDATE,'MM') AND DU.DATA < ADD_MONTHS(TRUNC(SYSDATE,'MM'),1)) D
 WHERE G.RANKPRODUTO BETWEEN :primeiro AND :ultimo
 ORDER BY ... (o mesmo de hoje)
```

  - Reescrever o parágrafo "Desde 02/12/2026 a mesma junção traz as VENDAS" do `<summary>` com a
    fonte nova e a referência à spec 2026-12-17.
- [ ] **Step 4:** Entidade, DTO, mapeamento do serviço e `types/simulador-preco.ts` ganham os dois
  campos. O comentário de `QtVendMes*` passa a dizer "data mart, líquido, mês atual até ontem".
- [ ] **Step 5:** Atualizar a sp15:
  - os aliases `DIASUTEISPASSADOS` e `DIASUTEISMES` casam com o Dapper;
  - a lista de binds continua a mesma.
- [ ] **Step 6: Rodar a sp76 e a sp15.** Esperado: tudo passa. Rodar também
  `dotnet build api-new-kpi -p:OutDir=<scratchpad>/build/` (0 erros) e `npx tsc --noEmit` em
  `client-new-kpi` (limpo).

### Task 3: As contas, numa lib pura

**Files:**
- Create: `client-new-kpi/lib/coberturaDoEstoque.ts`
- Modify: `client-new-kpi/lib/relatorioPreCompra.ts` (`coberturaEmMeses`, `sinalDaCobertura` e as constantes passam a ser reexportadas da lib nova, sem mudar de assinatura)
- Test: `docs/rotinas/simulador-preco/validacao/sp77_cobertura_do_estoque.mjs`

**Interfaces:**
- Produces (exatamente estes nomes):
  - `DIAS_UTEIS_MINIMOS = 4` (R1)
  - `giroDoMes(m1: number|null|undefined, m2: …, m3: …): number`: `duasCasas(soma / 3)`, nulos contam 0
  - `coberturaEmMeses(disp, giro): number | null`: a de hoje, movida sem mudança
  - `type RitmoDoMes = { tipo: "ritmo"; porMes: number } | { tipo: "cedo"; diasPassados: number } | { tipo: "semCalendario" } | { tipo: "semVenda" }`
  - `ritmoDoMes(vendaAteOntem: number|null|undefined, diasPassados: number, diasDoMes: number): RitmoDoMes`
    - `diasDoMes <= 0` dá `semCalendario`;
    - `diasPassados < DIAS_UTEIS_MINIMOS` dá `cedo`;
    - venda `<= 0` dá `semVenda`;
    - senão, `porMes = venda / diasPassados * diasDoMes`.
  - `coberturaNoRitmo(disp: number|null|undefined, ritmo: RitmoDoMes): number | null`: só para
    `tipo === "ritmo"`, `max(0, disp) / porMes`; os outros dão `null`.
  - `coberturaDoTotal(filiais: Array<{ disp: number; giro: number }>): number | null`: Σ ÷ Σ, com a
    mesma regra de borda da `coberturaEmMeses`.
  - `coberturaNoRitmoDoTotal(filiais: Array<{ disp: number; ritmo: RitmoDoMes }>): number | null`: Σ
    Disp ÷ Σ porMes, só das filiais com `tipo === "ritmo"`; `null` se nenhuma tiver.
  - `textoDaCobertura(meses: number | null): string`: `"6,5 m"`, `"s/giro"` para `Infinity`, `""`
    para `null`. Movida do `BlocoDoProduto`, mesmo formato.
  - `textoDoRitmo(ritmo: RitmoDoMes, meses: number | null): string`: `"4,1 m"`, `"—"` (`cedo` /
    `semCalendario`), `"s/venda no mês"`.
  - `dicaDaCobertura(a: { disp; m1; m2; m3; rotulos: [string,string,string] }): string` e
    `dicaDoRitmo(a: { disp; vendaAteOntem; ritmo: RitmoDoMes }): string`: os textos de hover da spec,
    com números em pt-BR.

- [ ] **Step 1: Escrever a sp77 com os números de produção do 65118/7.** Se a Task 1 trouxer outros
  números do banco, eles substituem estes:
  - `giroDoMes(876, 1392, 2988)` → `1752`;
  - `coberturaEmMeses(11355, 1752)` ≈ `6.481` (3 casas);
  - `ritmoDoMes(1524, 12, 22)` → `{ tipo: "ritmo", porMes: 2794 }` (arredondado a inteiro na conferência);
  - `coberturaNoRitmo(11355, …)` ≈ `4.064`;
  - `ritmoDoMes(1524, 3, 22).tipo === "cedo"`; `ritmoDoMes(0, 0, 22).tipo === "cedo"` (dia 1º,
    Review Focus); `ritmoDoMes(1524, 12, 0).tipo === "semCalendario"`; `ritmoDoMes(0, 12, 22).tipo === "semVenda"`;
  - `coberturaNoRitmo(11355, { tipo: "cedo", diasPassados: 3 }) === null`;
  - `coberturaEmMeses(500, 0) === Infinity`, `coberturaEmMeses(0, 0) === null`, `coberturaEmMeses(-10, 100) === 0`;
  - `coberturaDoTotal([{disp:11355,giro:1752},{disp:30,giro:1}])` ≈ `11385/1753`, e não a média de 6,48 e 30;
  - `coberturaNoRitmoDoTotal` ignora a filial `cedo` no divisor e no dividendo;
  - `textoDaCobertura(6.481) === "6,5 m"`, `textoDaCobertura(Infinity) === "s/giro"`, `textoDoRitmo({tipo:"cedo",diasPassados:3}, null) === "—"`;
  - `dicaDaCobertura({disp:11355,m1:2988,m2:1392,m3:876,rotulos:["Set/26","Out/26","Nov/26"]})` contém
    `"11.355 disponível ÷ 1.752 por mês (Set/26 876 + Out/26 1.392 + Nov/26 2.988, ÷ 3) = 6,5 meses"`;
  - `dicaDoRitmo(...)` contém `"1.524 vendidos em 12 de 22 dias úteis"` e `"4,1 meses"`; para
    `cedo` contém `"a partir do 5º dia útil"`; para `semCalendario` contém
    `"Filial sem calendário de dias úteis neste mês"`.
- [ ] **Step 2:** Rodar a sp77. Esperado: falha de import (a lib não existe).
- [ ] **Step 3:** Escrever a lib e reexportar no `relatorioPreCompra.ts`.
- [ ] **Step 4:** Rodar a sp77 e a sp67. Esperado: ambas passam (a sp67 prova que a reexportação não
  quebrou o papel).

### Task 4: A grade, com três colunas novas no grupo Vendas e os hovers

**Files:**
- Modify: `client-new-kpi/components/simulador-preco/TabelaSimulador.tsx` (títulos, células, totalizador, produtos novos se tiverem a mesma linha)
- Modify: `client-new-kpi/lib/gruposRecolhiveis.ts`, `client-new-kpi/lib/colunasDaGrade.ts`, `client-new-kpi/app/globals.css` (faixas `nth-child`)
- Test: `sp31_grupos_recolhiveis.mjs`, `sp32_escolher_colunas.mjs`, `sp33_total_por_produto.mjs` (atualizar)

**Interfaces:**
- Consumes: Task 2 (`diasUteisPassados`, `diasUteisMes`) e Task 3 (todas as funções).
- Produces: as posições novas, que valem para todo o resto.
  - Vendas 11–17: os 4 meses, depois GMês 15, Cob. 16, Cob. ritmo 17.
  - Compra 18–26, Entrada 27–32, Custo 33–35, Saída 36–41, Preço 42–43, Reforma 44–52 (`fica: 50`).
  - Vendas encolhido continua mostrando só o mês atual, a posição 14: `fica: 14`, e não mais
    `"ultima"`.

- [ ] **Step 1: Atualizar as conferências das sp31, sp32 e sp33** com as posições acima.
  - sp31:
    - `vendas: { primeira: 11, colunas: 7, fica: 14 }`;
    - `rotulosDasVendas(new Date(2027,0,5))` → `["Jan/27","Dez/26","Nov/26","Out/26"]` (virada do ano).
  - sp32:
    - `COLUNAS_DA_GRADE` tem `giroMes` (15), `cobertura` (16) e `coberturaRitmo` (17), com os rótulos
      "GMês", "Cob." e "Cob. ritmo";
    - o total de colunas passa de 48 para 51.
  - sp33:
    - o totalizador soma GMês e usa `coberturaDoTotal` / `coberturaNoRitmoDoTotal`, com a linha "#2"
      contando uma vez.
  - Uma guarda de texto na `TabelaSimulador.tsx`: o título do mês atual diz `"até ontem"` e não
    contém `"PCEST.QTVENDMES"`.
- [ ] **Step 2:** Rodar as três. Esperado: FALHOU nas posições.
- [ ] **Step 3:** Mudar as posições em `gruposRecolhiveis.ts`, `colunasDaGrade.ts` e nas faixas do
  `globals.css`, nos dois temas: todo `nth-child` a partir do 15 anda +3.
- [ ] **Step 4:** Fazer a `TabelaSimulador`.
  - Títulos com `title` (o texto da regra, da spec, seção "Na grade"):
    - mês: "Venda líquida da filial no mês (venda − devolução), pela data da nota. Mesma fonte da 9815
      (data mart). O mês atual vai até ontem.";
    - GMês, Cob. e Cob. ritmo com os textos da spec.
  - Células: GMês com `quantidade`; Cob. e Cob. ritmo com `textoDaCobertura` / `textoDoRitmo`.
  - O `title` de cada célula é a `dicaDaCobertura` / `dicaDoRitmo` da linha. A cor sai de
    `sinalDaCobertura`, com as mesmas classes do papel adaptadas às variáveis de tema da grade.
  - O totalizador ganha as três células.
- [ ] **Step 5:** Rodar sp31, sp32, sp33 e a suíte inteira
  (`bash "C:/Users/gabriel.hilarion/AppData/Local/Temp/claude/89678f11ce4e80c3/7e88639d-b2e0-42bf-a58d-9814f8225a0b/scratchpad/suite.sh"`).
  Rodar também `npx tsc --noEmit` e `npx eslint` nos arquivos tocados. Esperado: tudo verde.

### Task 5: O papel (Relatório Pré-Compra)

**Files:**
- Modify: `client-new-kpi/lib/relatorioPreCompra.ts` (`giroMes` via `giroDoMes`; a linha e o TOTAL levam `ritmo` e `coberturaRitmo`)
- Modify: `client-new-kpi/components/simulador-preco/relatorio/BlocoDoProduto.tsx` (`CelulaDaCobertura`)
- Test: `docs/rotinas/simulador-preco/validacao/sp67_relatorio_folhas.mjs` (atualizar)

**Interfaces:**
- Consumes: Task 3.
- Produces: na linha do papel, `ritmo: RitmoDoMes`; no TOTAL, `qtDisp`, `giroMes` e `ritmoPorMes`
  somados uma vez por filial.

- [ ] **Step 1: Atualizar a sp67:**
  - a linha do 65118/7 tem `giroMes === 1752`;
  - a célula "Cob." renderiza `"6,5 m · 4,1 m"`, com uma `<span>` por conta e a cor de cada uma;
  - com `cedo` renderiza `"6,5 m · —"`;
  - no TOTAL de duas filiais, uma delas "#2", o ritmo conta uma vez;
  - o Venc continua na linha de baixo.
- [ ] **Step 2:** Rodar a sp67. Esperado: FALHOU nas conferências novas.
- [ ] **Step 3:** Implementar no `relatorioPreCompra.ts` e no `BlocoDoProduto.tsx`.
- [ ] **Step 4:** Rodar a sp67 e a suíte. Rodar também `tsc` e `eslint`. Esperado: tudo verde.

### Task 6: Documentação, conferência na tela e medição

**Files:**
- Modify: `docs/rotinas/simulador-preco/DIVERGENCIAS.md` (nº 16 reescrita), `RELATORIO_PRE_COMPRA.md`, `SCHEMA_BANCO.md`
- Modify: `sp75` (cabeçalho com o "depois")

- [ ] **Step 1: Reescrever a nº 16 do `DIVERGENCIAS.md`.**
  - A venda agora é igual à da 9815, com duas diferenças medidas:
    - sem o filtro de comprador (D6);
    - Disp desconta o bloqueado em vez do indenizado (D4).
  - A medição da sp74 e a causa (a virada do mês do `PCEST`) ficam no texto. O mês atual vai até ontem.
- [ ] **Step 2:** No `RELATORIO_PRE_COMPRA.md`, as colunas de venda, GMês e Cob., com a conta B e a
  tabela de casos de borda da spec. No `SCHEMA_BANCO.md`, a `TAB_GER_DM_FAT_PROD` e a `PCDIASUTEIS`
  como leitura da consulta da grade (que o relatório também usa).
  Bifurcação: registrar como pendência que a base Minas Rural precisa da sp75 (blocos 1 e 2) antes de
  usar esta consulta lá. Se as tabelas faltarem, a diferença vira configuração em `Bases`, nunca `if`.
- [ ] **Step 3: PARADA, com o Gabriel.**
  - Pedir que reinicie a API, porque o processo é dele.
  - Na tela, pelo navegador interno, conferir o 65118/7 contra o bloco 3 da sp75: os 4 meses, GMês
    1.752, 6,5 m e a cobertura no ritmo, com o hover. Conferir os dois temas.
  - Pedir que rode de novo o bloco 4 da sp75, o "depois", e comparar com o tempo da Task 1. **Se
    piorar mais de 20%, parar e conversar antes de dar como pronto.**
  - Registrar os dois tempos no cabeçalho da sp75.
- [ ] **Step 4:** Rodar a suíte inteira uma última vez. Esperado: verde.
