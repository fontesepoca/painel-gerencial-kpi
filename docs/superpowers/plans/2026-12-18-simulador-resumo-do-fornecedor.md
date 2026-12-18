# Resumo do fornecedor no Relatório Pré-Compra — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No fim dos produtos de cada fornecedor, o papel passa a ter os cinco blocos de resumo da 9815: TOTAL FORNECEDOR, Resumo Faturamento, Verbas / Estoque (com Meses R$ e Meses Qtd), Resumo Estoque e Resumo Impostos.

**Architecture:**
- **API:** o `POST /api/simulador-preco/relatorio` passa a devolver `resumos[]`, um por fornecedor impresso.
  - Para cada fornecedor, o repositório roda quatro SQL só de leitura: os três da 9815 e um de giro para Meses Qtd.
  - O Oracle faz as contas da 9815, e a API e o front só levam e formatam os números.
  - A única conta nova do front é Meses Qtd (disponível ÷ G. Mês).
- **Papel:** `montarFolhas` encaixa os blocos depois do último produto. Um bloco que não cabe vai para a folha seguinte. Os dois blocos longos podem continuar na folha seguinte, mas só entre filiais, com o cabeçalho repetido.

**Tech Stack:** .NET 10 + Dapper (ODP.NET, bind posicional); Next.js 16 + React 19; testes `.mjs` sem banco em `docs/rotinas/simulador-preco/validacao/`.

**Spec:** [docs/superpowers/specs/2026-12-18-simulador-resumo-do-fornecedor-design.md](../specs/2026-12-18-simulador-resumo-do-fornecedor-design.md)

## Global Constraints

**Banco**
- Só leitura. Nada de INSERT, UPDATE, DELETE, DDL ou MERGE em lugar nenhum. Não rodar query no Oracle: escrever a query e entregar ao Gabriel.
- ODP.NET liga por posição: a ordem dos `parametros.Add` é a ordem dos `:binds` no texto, e nenhum nome de bind se repete.
- `CODFILIAL` é `VARCHAR2(2)` e `CODFORNEC` é `NUMBER` nas três tabelas do resumo (sp87). As filiais vão como texto em `INSTR(:filiais, ',' || CODFILIAL || ',')`, sem `TO_NUMBER` na junção. `TO_NUMBER` só no `ORDER BY`.
- Toda divisão no Oracle sai em `ROUND(..., 4)`, porque um NUMBER sem limite estoura o `decimal` do .NET.

**Contas da 9815, copiadas como estão (spec, "Pontos da 9815 que copiamos")**
- %CKT do mês atual usa `DPK_ANT1`.
- Meses R$, Fat. médio, Est. máximo, RL/Kg geral e %CKT usam o faturamento COM CKT (as colunas `VLVENDMES*` da tabela). As colunas RL(Fat) e %LB usam o SEM CKT.
- %LB Min usa `NVL(margem, 12)`.
- O Resumo Impostos faz a junção com `PCUSUARI`.
- DPK nulo sai 0,0000.

**Escopo e papel**
- O resumo cobre o fornecedor inteiro nas filiais da consulta (R1). A linha TOTAL FORNECEDOR soma só os produtos impressos.
- Ordem dos blocos: TOTAL FORNECEDOR, Resumo Faturamento, Resumo de Verbas / Estoque, Resumo Estoque, Resumo Impostos.
- Meses, da esquerda para a direita: o atual, depois os anteriores (dezembro, novembro, outubro, setembro).
- Pé do bloco de verbas, exato: `(*) São consideradas as verbas do grupo, conforme fornecedor principal`.
- Sem venda nos 3 meses, Meses Qtd e Meses R$ mostram `s/venda`.
- Letra 7 pt; o papel é sempre claro; nada guardado no navegador.

**Projeto**
- Nada de commit: o Gabriel commita. Cada "Commit" abaixo é "avisar o Gabriel que a tarefa está pronta para commit".
- Não abrir `appsettings.Development.json`. Não reiniciar a API, que é o `dotnet watch` do Gabriel: o build é numa cópia (`$SP/apicopia`).
- Nenhuma biblioteca nova.

## Review Focus

1. **Fornecedor sem linha no data mart** (cadastrado e sem histórico): Faturamento e Verbas vêm vazios. Esperado: os blocos saem com "Sem movimento no período", sem erro, e o Resumo Estoque sai normal.
2. **Vários fornecedores na consulta:** cada um termina no seu resumo, nunca misturado, e o próximo começa numa folha nova. Os números de um não podem aparecer no outro.
3. **Muitas filiais (8 ou mais):** o Resumo Estoque e o Resumo Impostos passam de uma folha. Esperado: a quebra cai entre filiais, com o cabeçalho repetido, e "Página X de Y" conta as folhas do resumo.
4. **Valores negativos e zero:** verba vencida −0,01 em produção, devolução maior que a venda num mês. Esperado: sai o número com sinal e nenhuma divisão por zero (%LB, %ST e %P/C com faturamento 0 saem vazios, como o `nullif` da 9815).
5. **Virada de ano** (rodar em janeiro): no Resumo Impostos, janeiro, dezembro e novembro devem cair nas colunas certas. Esperado: o mês sai de `ADD_MONTHS(SYSDATE, -n)`, nunca de um número fixo.

---

### Task 1: SQL do resumo

**Files:**
- Create: `api-new-kpi/Infrastructure/Persistence/Queries/ResumoDoFornecedorQueries.cs`
- Test: `docs/rotinas/simulador-preco/validacao/sp88_resumo_api.mjs`

**Interfaces:**
- Produces: `public static class ResumoDoFornecedorQueries` com quatro `const string`, cada uma com os binds na ordem indicada.

| Consulta | Binds, nesta ordem | O que é | Linhas | Diferença do tracer |
|---|---|---|---|---|
| `Faturamento` | `:fornecedorPrazo`, `:filiais`, `:fornecedor` | o SELECT da 9815 na `TAB_GER_DM_PRECOMPRA_FORNEC` (tracer de 17/12, linhas 1101–1159), copiado com as funções de janela | uma por filial | `FNC_PRAZO_PG_FORNEC(:fornecedorPrazo)`; filiais por `INSTR` |
| `Estoque` | `:pares`, `:filiais`, `:fornecedor` | o Resumo Estoque (tracer, linhas 1183–1204) | filial × ICMS × PIS/COFINS | a junção com `TAB_REG_PR_FILIAL ... rpf.matricula = 1` vira `INSTR(:pares, ',' || EST.CODFILIAL || ':' || TAB.NUMREGIAO || ',') > 0`; os pares já vêm da matrícula da sessão |
| `Impostos` | `:filiaisFat`, `:fornecedorFat`, `:filiaisDev`, `:fornecedorDev` | o Resumo Impostos (tracer, linhas 1228–1315) | filial × tipo de operação × PIS/COFINS | o mês sai de `ADD_MONTHS(SYSDATE, -n)` (ver abaixo) |
| `Giro` | `:filiaisEst`, `:fornecedorEst`, `:filiaisVenda`, `:fornecedorVenda` | por filial, `DISP` (o disponível da grade) e `VENDA3M` (venda líquida dos 3 meses fechados) | uma por filial | é a consulta nova, para Meses Qtd |

- **O mês do Resumo Impostos:** o tracer compara `EXTRACT(MONTH ...)` com 12, 11 e 10, números fixos do dia em que rodou. Aqui a comparação é com `TO_CHAR(ADD_MONTHS(SYSDATE, -n), 'MM')`, com n = 0, 1 e 2.
- **Giro, as duas regras da grade:**
  - `DISP = SUM(NVL(QTESTGER,0) - NVL(QTRESERV,0) - NVL(QTBLOQUEADA,0))`, na `PCEST` com `PCPRODUT.CODFORNEC = :fornecedorEst`;
  - `VENDA3M = SUM(QDE - NVL(QDE_DEV,0))`, na `TAB_GER_DM_FAT_PROD` com `CODFORNEC = :fornecedorVenda`, `CONDVENDA IN (1,3,5,6,8)` e `DATA` de `ADD_MONTHS(TRUNC(SYSDATE,'MM'), -3)` até antes de `TRUNC(SYSDATE,'MM')`.

- [ ] **Step 1: Escrever o teste `sp88_resumo_api.mjs`, seção A (SQL)**, no estilo do sp66 (lê o `.cs`, sem banco). Confere:
  - as quatro constantes existem;
  - nenhuma palavra de escrita (`INSERT|UPDATE|DELETE|MERGE|ALTER|CREATE|DROP|TRUNCATE|GRANT`), fora dos comentários;
  - nenhum `TO_NUMBER(` sobre `CODFILIAL` fora do `ORDER BY`;
  - em cada constante, a lista dos `:binds` na ordem do texto é exatamente a da tabela acima, sem nome repetido;
  - `Faturamento` contém `peso_atual*DPK_ANT1` (sem espaço, depois de normalizar os espaços) e `vl_Pr_Venda / ((vlvendmes1+vlvendmes2+vlvendmes3)/3)`;
  - `Impostos` não contém `),12,` nem `),11,` nem `),10,`, e contém `ADD_MONTHS(SYSDATE`;
  - `Estoque` não contém `matricula`;
  - `Giro` não divide: não tem `/` fora dos comentários.
- [ ] **Step 2: Rodar o teste e ver falhar.**
  Run: `node docs/rotinas/simulador-preco/validacao/sp88_resumo_api.mjs`
  Expected: `FALHOU: ResumoDoFornecedorQueries.cs existe` e o resumo com falhas.
- [ ] **Step 3: Escrever `ResumoDoFornecedorQueries.cs`.**
  - Doc-comment por constante, com a ordem dos binds.
  - Aliases UPPERCASE, sem aspas, um por coluna que o C# lê. Os nomes estão na Task 2.
  - Arredondar no SQL as divisões que a 9815 não arredonda: `PercLB_Ger_*`, `AGREGADO_*`, `PerCKT*`, `Fat_Med`, `Est_Max`, `Meses_Est*` e os % do Impostos ficam em `ROUND(x, 4)`. Isso só muda casas além da 4ª. Ruling se divergir no papel.
- [ ] **Step 4: Rodar o teste até passar.** Expected: `sp88: N conferências, 0 falhas`.
- [ ] **Step 5: Entregar ao Gabriel a `sp87` bloco 4**, as quatro consultas com o 234 e as filiais 1, 7, 12, 24, 25, 27, 28, 34 e 35 como literais, uma célula JSON cada. Anotar no arquivo o que o PDF mostra para conferir, e trabalhar com o resultado que ele colar.

### Task 2: API — entidades, repositório, DTO e serviço

**Files:**
- Create: `api-new-kpi/Domain/Entities/ResumoDoFornecedor.cs`, com as classes `FaturamentoDoResumo`, `EstoqueDoResumo`, `ImpostoDoResumo` e `GiroDoResumo` (class com `init`, dinheiro em `decimal`, anuláveis onde o SQL pode trazer nulo).
- Modify: `api-new-kpi/Domain/Interfaces/ISimuladorPrecoRepository.cs`, `Infrastructure/Persistence/Repositories/SimuladorPrecoRepository.cs`, `Application/Features/SimuladorPreco/Dtos/SimuladorPrecoDtos.cs` e `Application/Features/SimuladorPreco/SimuladorPrecoService.cs`.
- Test: `sp88_resumo_api.mjs`, seção B.

**Interfaces:**
- Produces, no repositório:
  `Task<ResumoLido> ObterResumoDoFornecedorAsync(int codFornec, IReadOnlyList<FilialRegiao> pares, CancellationToken ct)`, com
  `ResumoLido(IReadOnlyList<FaturamentoDoResumo> Faturamento, IReadOnlyList<EstoqueDoResumo> Estoque, IReadOnlyList<ImpostoDoResumo> Impostos, IReadOnlyList<GiroDoResumo> Giro)`.
  As quatro consultas rodam na mesma conexão, em sequência, com `commandTimeout: TempoLimiteDoRelatorio`.
- Produces, no DTO (o JSON em camelCase):
  - `ResumoDoFornecedorDto(int CodFornec, decimal PrazoEstoqueMaximo, IReadOnlyList<FaturamentoDoResumoDto> Faturamento, IReadOnlyList<EstoqueDoResumoDto> Estoque, IReadOnlyList<ImpostoDoResumoDto> Impostos, IReadOnlyList<GiroDoResumoDto> Giro)`.
  - `FaturamentoDoResumoDto`: `CodFilial`, `VlRecebVenc`, `VlRecebAberto`, `VlCustoRep`, `VlPrVenda`, `MesesEst`, `MesesEstGer`, e por mês m ∈ {Atual, Ant1, Ant2, Ant3}: `VlVend{m}` (sem CKT), `Cmv{m}`, `PercLb{m}`, `PercLbGer{m}`, `Peso{m}`, `Agregado{m}`, `AgregadoGer{m}`, `PercCkt{m}`.
  - `EstoqueDoResumoDto(string CodFilial, string Icms, string PisCofins, decimal VlCustoRep, decimal VlPrVenda)`.
  - `ImpostoDoResumoDto`: `CodFilial`, `TipoOp`, `CstPisCof`, `LbIdeal`, e por mês m ∈ {Atual, Ant1, Ant2}: `VlFat{m}`, `VlCustoFin{m}`, `PLb{m}`, `St{m}`, `PSt{m}`, `VlPisCof{m}`, `PPisCof{m}`.
  - `GiroDoResumoDto(string CodFilial, decimal Disp, decimal Venda3m)`.
  - `RelatorioPreCompraDto` ganha `IReadOnlyList<ResumoDoFornecedorDto> Resumos`, logo antes de `BaseDto? Base`.

- [ ] **Step 1: Escrever a seção B do sp88.** Confere:
  - a ordem dos `parametros.Add` em `ObterResumoDoFornecedorAsync` é igual à ordem dos binds de cada constante (mesmo recurso do sp66);
  - no `GerarRelatorioAsync`, a chamada de `ObterResumoDoFornecedorAsync` está dentro do `if (linhas.Count > 0)`, depois de `ObterFornecedoresDoRelatorioAsync`, com um `foreach` sobre os fornecedores das linhas (`dasLinhas`);
  - o `RelatorioPreCompraDto` tem `Resumos`;
  - nenhum `TO_NUMBER` ou `int.Parse` da filial no serviço.
- [ ] **Step 2: Rodar e ver falhar.** Expected: as falhas da seção B.
- [ ] **Step 3: Implementar o resto.**
  - Filiais como texto, com `ParesFilialRegiao.Filiais(pares)` e `ParesFilialRegiao.Pares(pares)`.
  - `PrazoEstoqueMaximo` = o `PRAZO` da primeira linha do Faturamento, ou 0 sem linhas.
  - Sem linhas, ou sem fornecedor, `Resumos` vai vazio.
- [ ] **Step 4: Rodar o teste e o build numa cópia.**
  - Run: `node docs/rotinas/simulador-preco/validacao/sp88_resumo_api.mjs`, depois `bash "$SP/suite.sh"`.
  - Run: copiar com tar para `$SP/apicopia`, sem `bin`, `obj` e `appsettings.Development.json`, e rodar `dotnet build -nologo -v q`.
  - Expected: sp88 com 0 falhas, a suíte toda verde e o build com 0 erros.

### Task 3: Front — tipos e contas do resumo

**Files:**
- Modify: `client-new-kpi/types/simulador-preco.ts` (os tipos que espelham os DTOs da Task 2; `RelatorioPreCompra.resumos: ResumoDoFornecedor[]`).
- Create: `client-new-kpi/lib/resumoDoFornecedor.ts`
- Test: `docs/rotinas/simulador-preco/validacao/sp89_resumo_papel.mjs` (com o `_alias.mjs`, como o sp67)

**Interfaces:**
- Produces:
  - `mesesEmQuantidade(disp: number, venda3m: number): number | "s/venda"`: com `venda3m <= 0`, `"s/venda"`; senão, `disp ÷ (venda3m ÷ 3)`, com 1 casa.
  - `mesesQtdDoTotal(giro: GiroDoResumo[]): number | "s/venda"`: Σ disp ÷ (Σ venda3m ÷ 3).
  - `totalDoFornecedor(produtos: ProdutoDoRelatorio[]): TotalDoProduto`: soma campo a campo dos `total` dos produtos. Cobertura e coberturaRitmo vão `null`, porque o bloco não as mostra.
  - `linhasDoResumoEstoque(estoque)` e `linhasDoResumoImpostos(impostos)`: as linhas na ordem filial → ICMS → PIS/COFINS, com um subtotal (`tipo: "subtotal"`) depois de cada filial e o total no fim (`tipo: "total"`). Tipo `LinhaDoBloco<T> = { tipo: "linha"; dado: T } | { tipo: "subtotal" | "total"; codFilial?: string; somas: ... }`.
  - `filiaisDoResumo(resumo): string[]`: filiais em ordem numérica.

- [ ] **Step 1: Escrever o sp89, seção A.**
  - `mesesEmQuantidade(11355, 5256)` dá `6.5`.
  - `mesesEmQuantidade(10, 0)` e `mesesEmQuantidade(10, -3)` dão `"s/venda"`.
  - `mesesQtdDoTotal` com `[{disp:100,venda3m:30},{disp:50,venda3m:0}]` dá `15`.
  - `totalDoFornecedor` de dois produtos soma `qtDisp`, `qtVendMes1` e `qtReserv`.
  - `linhasDoResumoEstoque` com a filial 7 do PDF (D/C D/C 92 e 63; D/C RETIDO 171 e 263; ST D/C 619.472 e 1.026.852) dá três linhas e um subtotal igual à soma exata delas. O subtotal é a única conta do front; as linhas vêm do Oracle.
  - O total do fornecedor é a soma de todas as filiais.
- [ ] **Step 2: Rodar e ver falhar** (o import falha).
- [ ] **Step 3: Implementar `lib/resumoDoFornecedor.ts`** e os tipos.
- [ ] **Step 4: Rodar o sp89 e a suíte.** Expected: 0 falhas.

### Task 4: As folhas do resumo

**Files:**
- Modify: `client-new-kpi/lib/relatorioPreCompra.ts`
- Test: o sp89, seção B, e o sp67 (que continua verde)

**Interfaces:**
- Consumes: `ResumoDoFornecedor` e as funções da Task 3.
- Produces:
  - `Folha` ganha `pedacosDoResumo: PedacoDoResumo[]` (vazio nas folhas só de produtos), com
    `PedacoDoResumo = { bloco: "total" | "faturamento" | "verbas" | "estoque" | "impostos"; codFornec: number; inicio: number; fim: number; continuacao: boolean }`.
    `inicio` e `fim` são índices nas linhas do bloco; `continuacao: true` repete o cabeçalho com "(continuação)".
  - `montarFolhas(produtos, fornecedores, resumos: ResumoDoFornecedor[] = [])` encaixa os blocos depois do último produto de cada fornecedor:
    - o bloco cabe na sobra da folha → vai nela;
    - não cabe, e é `faturamento`, `verbas` ou `total` → folha nova;
    - não cabe, e é `estoque` ou `impostos` → enche a sobra até o fim da última filial inteira que cabe, e o resto vai para a folha seguinte;
    - o fornecedor seguinte começa numa folha nova (regra que já existe);
    - `total` (a linha TOTAL FORNECEDOR) fica junto do último produto sempre que couber.
  - Constantes medidas na Task 6, com valor inicial:
    - `ALTURA_DO_TITULO_DO_BLOCO_MM = 7`;
    - `ALTURA_DO_CABECALHO_DO_BLOCO_MM = 6`;
    - `ALTURA_DA_LINHA_DO_RESUMO_MM = 3.4`;
    - `ESPACO_ENTRE_BLOCOS_MM = 5`.
  - `estimarFolhas(totalProdutos, filiais, fornecedores = 1)` soma, por fornecedor, `Math.ceil(alturaEstimadaDoResumo(filiais) / ALTURA_UTIL_DA_FOLHA_MM)`. A estimativa conta 3 combinações por filial no Estoque e no Impostos.
- Respiro e vão continuam só para as folhas de produtos. A folha com pedaços de resumo usa `respiro: 0` e `vao: 0` na parte do resumo.

- [ ] **Step 1: Escrever o sp89, seção B.**
  - Fornecedor com 2 produtos e 4 filiais: o resumo começa na mesma folha dos produtos, se couber pelas constantes, e a ordem dos `bloco` é `total, faturamento, verbas, estoque, impostos`.
  - Estoque com 12 filiais × 3 linhas: parte em duas folhas, num `fim` que é o fim de uma filial (a linha depois do subtotal), e a segunda parte tem `continuacao: true`.
  - Dois fornecedores: os pedaços do primeiro nunca ficam na folha do segundo, e o segundo começa numa folha nova.
  - `total` de todas as folhas é o número de folhas, contando as do resumo.
  - `montarFolhas(produtos, fornecedores)` sem resumos dá as mesmas folhas de antes (o sp67 confere).
  - `estimarFolhas(132, 4, 2) > estimarFolhas(132, 4, 1)`: cada fornecedor soma as folhas do seu resumo.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.** Ajustar a chamada em `app/simulador-preco/page.tsx`:
  - linha ~895: `montarFolhas(agruparProdutos(linhasDoPapel), r.fornecedores, r.resumos)`;
  - linha ~1264: `estimarFolhas(...)` com o número de fornecedores da consulta (o tamanho do filtro de fornecedores, ou 1).
- [ ] **Step 4: Rodar o sp89, o sp67 e a suíte.** Expected: 0 falhas; o sp67 só muda se a estimativa mudar, e aí o teste é atualizado com Ruling.

### Task 5: Os blocos no papel, o gabarito e a documentação

**Files:**
- Create: `client-new-kpi/components/simulador-preco/relatorio/ResumoDoFornecedor.tsx`, que desenha um `PedacoDoResumo`.
- Modify:
  - `components/simulador-preco/relatorio/RelatorioPreCompra.tsx`: depois dos produtos da folha, `folha.pedacosDoResumo.map(...)`;
  - `app/globals.css`: classes `rpc-resumo-*` dentro de `.relatorio-pre-compra`, só preto e branco, 7 pt, fios como os do PDF;
  - `lib/gabaritoDoRelatorio.ts`: uma aba `resumo` ("Resumo do fornecedor") em `ABAS_DO_GABARITO`, e campos com `aba: "resumo"` para cada coluna dos cinco blocos, com as contas em português;
  - `docs/rotinas/simulador-preco/RELATORIO_PRE_COMPRA.md`: seção "7. O resumo do fornecedor";
  - `docs/rotinas/simulador-preco/DIVERGENCIAS.md`:
    - nº 21 "Meses de estoque em R$ e em quantidade no papel — 18/12/2026": novidade aprovada em R2;
    - nº 22 "O resumo copia as contas da 9815 como estão": o DPK do mês anterior, o faturamento com CKT nas contas, o %LB Min 12, a junção com o RCA e o mês relativo no lugar do fixo;
    - acrescentar no índice o nº 18, que faltava.
- Test: o sp89, seção C, e o sp78 (que continua verde).

**Interfaces:**
- Consumes: `PedacoDoResumo`, `ResumoDoFornecedor`, `totalDoFornecedor`, `mesesEmQuantidade`, `mesesQtdDoTotal`, `linhasDoResumoEstoque`, `linhasDoResumoImpostos` e `rotulosDosMeses(emissao)`, de `formatoDoPapel.ts`.
- **Títulos, exatos como no PDF:**
  - `TOTAL FORNECEDOR:` na linha dos produtos;
  - `RESUMO FATURAMENTO`;
  - `RESUMO DE VERBAS / ESTOQUE`;
  - `RESUMO ESTOQUE`;
  - `RESUMO IMPOSTOS`;
  - `TOTAL FORNECEDOR =>` no fim do Estoque e do Impostos.
- **Colunas do Verbas / Estoque:** FIL | VERBAS (\*): VENCIDO, A Vencer | ESTOQUE: Custo Rep, Pr.Venda | MESES: R$, Qtd.
- **Formatos:**
  - R$ inteiro com ponto de milhar no Faturamento, no Estoque e no Impostos; verbas com 2 casas;
  - % com 2 casas; %LB do Faturamento com 3 casas e %CKT com 4, como no PDF;
  - Meses com 1 casa, ou `s/venda`.
- **Sem linha no data mart:** o bloco sai com uma linha "Sem movimento no período".

- [ ] **Step 1: Escrever o sp89, seção C** (lê os `.tsx` e o gabarito). Confere:
  - os cinco títulos e o pé exato;
  - "Sem movimento no período";
  - `continuacao` mostra "(continuação)";
  - a aba `resumo` existe e tem pelo menos um campo para cada coluna dos blocos: Vencido, A Vencer, Custo Rep, Pr.Venda, Meses R$, Meses Qtd, RL(Fat), CMV, %LB, Peso, RL/Kg, %CKT, ICMS, PIS/COFINS, %LB Min, ST, %ST, PIS/COF e %P/C;
  - `DIVERGENCIAS.md` tem os nº 21 e 22, e o índice tem o 18.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.** Os textos do gabarito passam pela regra do sp78: nada de nome de tabela (`PC…`, `TAB_`) nem "Da 9815". O faturamento é "a venda do fornecedor registrada pela 9815" e o estoque é "o estoque do Winthor".
- [ ] **Step 4: Rodar a suíte, `npx tsc --noEmit` e `npx eslint`** nos arquivos mexidos. Expected: tudo verde.

### Task 6: Conferir na tela e medir

**Files:**
- Modify: as constantes da Task 4, se a medição pedir, e os resultados no topo do sp87.

- [ ] **Step 1: Imprimir o 234 na homologação**, com as filiais do PDF, pelo `window.print` substituído na aba (como em 18/12), e capturar as folhas do resumo.
- [ ] **Step 2: Conferir contra o PDF da homologação:**
  - Faturamento de outubro: 7 = 367.020 / CMV 238.790 / %LB 34,938 / RL/Kg 11,98; total 1.494.306;
  - Verbas: 7 = 19.999,99, 24 = 9.445,08 e 1.000,00; total 44.445,07 e 1.000,00;
  - Estoque: TOTAL FORNECEDOR => 2.124.294 / 3.101.020;
  - Impostos de outubro: total 1.439.130 / 1.049.265 / PIS-COF 6.838.

  Diferença → Ruling e conferência com o Gabriel antes de mexer.
- [ ] **Step 3: Medir as alturas reais** (título, cabeçalho e linha de um bloco) e acertar as constantes da Task 4. Conferir que nenhuma folha transborda. Rodar o sp89 de novo.
- [ ] **Step 4: Medir o tempo** do `POST /relatorio` do 234, antes e depois, na aba de rede. Anotar na spec.
- [ ] **Step 5: Revisão final do branch inteiro** (um revisor novo), e depois entregar ao Gabriel com a sugestão de mensagem de commit, se ele pedir.
