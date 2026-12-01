# Simulador de preço: várias filiais — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** consultar várias filiais de uma vez no simulador, com uma linha por produto × filial, em linhas seguidas, e a coluna Filial fixa ao lado do produto.

**Architecture:** a API resolve a região do vínculo de cada filial e manda ao Oracle um bind de pares `,filial:região,`. O SQL testa o par no lugar da região única, numera as ocorrências por filial e pagina por produto (`DENSE_RANK`). No front, cada linha lê e grava as edições na chave `filial|região` dela, que é a chave de hoje.

**Tech Stack:** .NET 10, Dapper, ODP.NET (binds posicionais), Oracle 19c; Next.js 16, React 19, React Query v5, Tailwind 4.

**Spec:** `docs/superpowers/specs/2026-12-01-simulador-varias-filiais-design.md` (aprovada 01/12/2026).

## Global Constraints

- Trabalho na própria `feat/calculadora-preco-rtc`, **sem branch nova** (Gabriel, 01/12/2026). Não mexer na `main`.
- **Ninguém commita além do Gabriel.** Os passos de "commit" deste plano são "avisar o Gabriel do ponto de commit".
- Banco: só o Gabriel roda SQL no Oracle. O executor entrega o script e espera o número.
- Biblioteca nova só com aprovação do Gabriel (nenhuma prevista).
- ODP.NET liga por **posição**: a ordem dos `Add` no repositório é a ordem dos `:placeholders` no texto.
- Com **uma filial só**, as linhas, a `OCORRENCIA`, os preços e as simulações salvas são os de hoje.
- Critério de tempo: página com **3 filiais ≤ 2× o tempo de hoje com 1 filial** (mesmo fornecedor, mesma página).
- Teto: **10 filiais** por consulta; acima: "Mais de 10 filiais: divida a consulta."
- Quadros sem rolagem; todo efeito visual nos dois temas; `<ControlesDeExibicao />` continua na tela.
- Mensagens exatas: "Escolha ao menos uma filial." · "Com várias filiais, cada uma usa a região do seu vínculo." · as de hoje para sem vínculo e mais de uma região, que já nomeiam a filial.

## Review Focus

1. **Uma filial só igual a hoje.** Linhas, `OCORRENCIA`, total e chaves salvas não mudam. O teste fica na Tarefa 2 (sp5 com a diferença única) e na Tarefa 3 (sp23 A–H continua passando).
2. **Edição da F7 não aparece na F27 do mesmo produto.** As duas linhas têm a mesma `chaveDaLinha`, e só a chave da consulta as separa. Teste na Tarefa 5 (sp28, caso "mesmo produto, filiais diferentes").
3. **Produto cortado entre páginas.** Uma página nunca tem só parte das filiais de um produto. Teste na Tarefa 8 (sp6 com 2 filiais).
4. **Alíquotas da Receita da filial errada.** O IBS municipal de cada linha vem do município da filial dela. Teste na Tarefa 5 (sp28, "alíquota por filial").
5. **Totais da negociação somando filiais.** A mesma família em F7 e F27 é dividida em separado. Teste na Tarefa 5 (sp28 com sp24).

---

### Task 1: Medir o SQL com pares — GATE

**Files:**
- Create: `docs/rotinas/simulador-preco/validacao/sp26_varias_filiais_tempo.sql`

Siga o formato da `sp14_tempo_da_pagina.sql`: cabeçalho com o porquê e o como rodar, só SELECT.

- [ ] **Step 1: escrever o script com três blocos**
  - Bloco 1 (hoje): a `ConsultaPaginada` atual, com 1 filial, a região do vínculo, um fornecedor e a página 1.
  - Bloco 2: a versão com pares, com essa mesma filial sozinha.
  - Bloco 3: a versão com pares, com 3 filiais.
  - A versão com pares troca `E.CODFILIAL IN (:codFilial)` por `INSTR(:filiais, ',' || TO_CHAR(E.CODFILIAL) || ',') > 0` e `TP.NUMREGIAO = :numRegiao` por `INSTR(:pares, ',' || TO_CHAR(E.CODFILIAL) || ':' || TO_CHAR(TP.NUMREGIAO) || ',') > 0`.
  - A partição do `ROW_NUMBER` ganha `C.CODFILIAL`. A paginação passa a ser por `DENSE_RANK() OVER (ORDER BY CLASSEVENDA NULLS LAST, DESCRICAO, CODPROD)` entre 1 e 100.
  - Os valores ficam como `DEFINE` no topo, para o Gabriel preencher.
  - Um bloco 4 confere que o bloco 2 devolve as mesmas linhas do bloco 1: `MINUS` nos dois sentidos, contagem 0.
- [ ] **Step 2: entregar ao Gabriel e PARAR.** Ele roda e informa os tempos e o resultado do bloco 4.
  - Se o bloco 3 levar ≤ 2× o bloco 1 e o bloco 4 der 0, segue para a Tarefa 2 com essa forma do SQL.
  - Se não, pare: tente `E.CODFILIAL IN` com os binds de cada filial, que mantém o índice. Se mesmo assim não cumprir, volte à spec (abordagem B).

### Task 2: SQL e repositório com pares e paginação por produto

**Files:**
- Modify: `api-new-kpi/Infrastructure/Persistence/Queries/SimuladorPrecoQueries.cs` (`Consulta`, `ConsultaPaginada`)
- Modify: `api-new-kpi/Infrastructure/Persistence/Repositories/SimuladorPrecoRepository.cs`, `api-new-kpi/Domain/Interfaces/ISimuladorPrecoRepository.cs`
- Create: `api-new-kpi/Application/Features/SimuladorPreco/ParesFilialRegiao.cs`
- Modify: `docs/rotinas/simulador-preco/validacao/sp5_sql_da_api_igual_a_referencia.mjs`
- Create: `docs/rotinas/simulador-preco/validacao/sp27_varias_filiais_na_api.cs` (no estilo da sp23)

**Interfaces:**
- Produces: `public readonly record struct FilialRegiao(string CodFilial, int NumRegiao);`
- Produces: `static class ParesFilialRegiao { string Pares(IReadOnlyList<FilialRegiao>); string Filiais(IReadOnlyList<FilialRegiao>); }` → `",7:90,27:12,"` e `",7,27,"`.
- Produces: `Task<(IReadOnlyList<ProdutoSimulado> Itens, int TotalProdutos, int TotalLinhas)> ConsultarPaginaAsync(IReadOnlyList<FilialRegiao> pares, IReadOnlyList<int>? fornecedores, int matricula, int pagina, int produtosPorPagina, string? busca, IReadOnlyList<string>? classes, IReadOnlyList<string>? codigos, CancellationToken ct)`. Substitui `codFilial` + `numRegiao`.

- [ ] **Step 1: testes da sp27, seção A (pares), que devem falhar**
  - `Pares([("7",90),("27",12)]) == ",7:90,27:12,"`
  - `Filiais(...) == ",7,27,"`
  - Filial com espaços (" 7 ") sai "7".
  - A lista sai na ordem da filial como número: ("27",12),("7",90) dá ",7:90,27:12,".
- [ ] **Step 2: rodar** `dotnet run docs/rotinas/simulador-preco/validacao/sp27_varias_filiais_na_api.cs -p:BaseOutputPath="$TEMP/sp27/"`. Esperado: erro de compilação, porque o tipo não existe.
- [ ] **Step 3: implementar `ParesFilialRegiao`. Trocar o SQL pela forma aprovada na Tarefa 1.**
  - `TOTALITENS` vira `TOTALPRODUTOS` (`MAX(RANKPRODUTO) OVER ()`) e `TOTALLINHAS` (`COUNT(*) OVER ()`).
  - Filtro por `RANKPRODUTO BETWEEN :primeiro AND :ultimo`.
  - `ORDER BY CLASSEVENDA NULLS LAST, DESCRICAO, CODPROD, TO_NUMBER(CODFILIAL), CODIGOTRIBUTACAO NULLS LAST, OCORRENCIA`.
  - A busca, as classes e os códigos ficam ANTES do `DENSE_RANK`.
  - Refazer os `Add` do repositório na ordem nova dos placeholders.
  - `ProdutoSimulado` ganha `TotalProdutos`/`TotalLinhas` no lugar de `TotalItens`.
- [ ] **Step 4: rodar a sp27 (A) e a sp5.**
  - Esperado na sp27: passa.
  - Na sp5, atualizar a conferência para "a única diferença para a referência é o trecho dos pares, da ocorrência e da paginação", com a lista dos trechos esperados. Esperado: passa.
- [ ] **Step 5: avisar o Gabriel do ponto de commit.**

### Task 3: Serviço e contrato da API

**Files:**
- Modify: `api-new-kpi/Application/Features/SimuladorPreco/SimuladorPrecoService.cs`, `.../Dtos/SimuladorPrecoDtos.cs`
- Modify: `docs/rotinas/simulador-preco/validacao/sp23_regiao_escolhida_na_api.cs` (o `F()` passa a mandar `Filiais: [filial]`), sp27 seção B

**Interfaces:**
- Consumes: `FilialRegiao` e `ConsultarPaginaAsync`, da Tarefa 2.
- Produces:
  - `SimuladorPrecoFiltroDto(IReadOnlyList<string> Filiais, IReadOnlyList<int>? Fornecedores, …, int? NumRegiao = null)`. `CodFilial` sai.
  - `ConsultaSimuladorDto(PagedResult<ProdutoSimuladoDto> Pagina, IReadOnlyList<RegiaoDaFilialDto> Regioes, int TotalLinhas, BaseDto? Base = null)`.
  - `record RegiaoDaFilialDto(string CodFilial, int NumRegiao)`.
  - `PagedResult.TotalItens` passa a ser o número de produtos.

- [ ] **Step 1: testes da sp27, seção B (repositório falso, como na sp23)**
  - F7 → 90 e F27 → 12 chegam ao repositório como esses pares.
  - Filiais repetidas ("7","07") viram uma.
  - Lista vazia: "Escolha ao menos uma filial."
  - Filial não numérica: "Escolha uma filial." (a de hoje).
  - 11 filiais: "Mais de 10 filiais: divida a consulta."
  - Uma filial sem vínculo recusa tudo, com a mensagem de hoje para aquela filial, e o repositório pesado não é chamado.
  - `NumRegiao` com 2 filiais: "Com várias filiais, cada uma usa a região do seu vínculo."
  - Com 1 filial e `NumRegiao` escolhida: o par usa a escolhida, como na sp23 B.
  - A resposta traz `Regioes` na ordem das filiais, `TotalItens` = produtos e `TotalLinhas`.
- [ ] **Step 2: rodar a sp27 e a sp23.** Esperado: a sp27 B falha.
- [ ] **Step 3: implementar no serviço.**
  - Validar as filiais antes do fornecedor, que já é obrigatório.
  - Resolver a região filial a filial com o código de hoje (vínculos, recusas, escolhida só com 1 filial).
  - Montar os pares e chamar o repositório.
- [ ] **Step 4: rodar a sp27 (A+B) e a sp23 (A–H, F2).** Esperado: todas passam.
- [ ] **Step 5: avisar o Gabriel do ponto de commit.** Ele precisa reiniciar a API para ver a mudança.

### Task 4: Seletor de filiais compartilhado

**Files:**
- Create: `client-new-kpi/components/ui/SeletorFiliais.tsx` (movido de `components/dre-gerencial/FiltrosDre.tsx`, função `SeletorFiliais` e o que só ela usa, como o teto de números no resumo)
- Modify: `client-new-kpi/components/dre-gerencial/FiltrosDre.tsx` (importa o componente)

**Interfaces:**
- Produces: `export function SeletorFiliais(props: { filiais: Filial[]; carregando: boolean; selecionadas: string[]; onMudar: (f: string[]) => void })`. Confira a forma exata das props na função atual e mantenha-a.

- [ ] **Step 1:** mover sem mudar nenhuma linha do comportamento. O DRE continua igual.
- [ ] **Step 2:** `npx tsc --noEmit` e `npx eslint components app` em `client-new-kpi`. Esperado: limpos. Também `git diff --stat`: o FiltrosDre só perde o bloco e ganha o import.
- [ ] **Step 3: avisar o Gabriel do ponto de commit.** Peça a ele um print do filtro de filiais do DRE para conferir que não mudou.

### Task 5: Dados do front — filiais, regiões, edições por linha e alíquotas por filial

**Files:**
- Modify: `client-new-kpi/types/simulador-preco.ts`
  - `FiltroSimulador.filiais: string[]` no lugar de `codFilial`.
  - `ConsultaSimulador.regioes: { codFilial: string; numRegiao: number }[]` e `totalLinhas: number` no lugar de `numRegiao`.
- Modify: `client-new-kpi/lib/filtroSimulador.ts` (`mesmaConsulta`), `client-new-kpi/lib/rascunhoSimulacao.ts`
- Modify: `client-new-kpi/hooks/useSimuladorPreco.ts` (`useAliquotasRtc`), `client-new-kpi/app/simulador-preco/page.tsx`, `client-new-kpi/components/simulador-preco/FiltrosSimulador.tsx`
- Create: `docs/rotinas/simulador-preco/validacao/sp28_varias_filiais_no_front.mjs`

**Interfaces:**
- Consumes: o contrato da Tarefa 3 e o `SeletorFiliais` da Tarefa 4.
- Produces, em `lib/rascunhoSimulacao.ts`:
  - `consultaDaLinha(codFilial: string | null, regioes: {codFilial:string;numRegiao:number}[]): string | null`. Devolve `chaveDaConsulta(f, r)` da filial da linha, ou `null`.
  - `ajustesDasConsultas<T>(salvos, rascunhos, consultas: string[]): Record<string, Record<string, T>>`, por chave de consulta.
- Produces: `useAliquotasRtc(filiais: string[], linhas: ProdutoSimulado[])`.
  - Usa `useQueries`, uma consulta por filial, cada uma com as combinações das linhas DELA.
  - Devolve `(codFilial: string) => RespostaAliquotasRtc | undefined`.
- Produces: `EstadoDosFiltros.filiais: string[]`. O `motivoParaNaoConsultar` dá "Escolha ao menos uma filial." antes do fornecedor.

- [ ] **Step 1: testes da sp28, que devem falhar**
  - `consultaDaLinha("27", [{7,90},{27,12}]) === "27|12"`; a filial que não está na lista dá `null`.
  - **Mesmo produto, filiais diferentes:** os ajustes de "7|90" com chave "49555|10" não aparecem na leitura de "27|12".
  - `codigosSimulados` da união das consultas de F7 e F27 sem repetição.
  - **Totais por filial:** a mesma família 815, com 100 negociadas na F7 e 50 na F27, e 30 un de bonificação total só na F7, reparte 30 só entre os produtos da F7 (usa `camposEfetivosDaConsulta` por consulta).
  - **Alíquota por filial:** a função que agrupa as linhas por filial para o `useAliquotasRtc` (por exemplo `linhasPorFilial`) põe cada linha só na filial dela.
- [ ] **Step 2: rodar a sp28.** `node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp28_varias_filiais_no_front.mjs`. Esperado: FALHA na importação.
- [ ] **Step 3: implementar as funções puras e ligar na página.**
  - **Filtros:** o `FiltrosSimulador` troca o select de filial pelo `SeletorFiliais`.
  - **Região:**
    - Com mais de uma filial, o seletor de região fica desligado, com o `title` "Com várias filiais, cada uma usa a região do seu vínculo.", e manda `numRegiao` nulo.
    - A linha da região mostra "F7 · região 90 (NOME), F27 · região 12 (NOME)".
  - **Edições:**
    - O `ajustar` recebe a chave da consulta da linha.
    - Os totais da negociação são lidos e gravados por consulta.
  - **Salvar, Limpar e "ver só os simulados":** atuam em `regioes.map(chaveDaConsulta)`.
  - **Rodapé da paginação:** mostra "N produtos · M linhas".
- [ ] **Step 4: rodar a sp28, a sp13, a sp15, a sp17, a sp18, a sp23 (mjs) e a sp24, mais `npx tsc --noEmit` e o eslint.** Esperado: tudo passa. Ajuste os testes antigos que montavam `codFilial` único para `filiais: [..]`, sem mudar o que conferem.
- [ ] **Step 5: avisar o Gabriel do ponto de commit.**

### Task 6: Grade — coluna Filial fixa e agrupamento por produto

**Files:**
- Modify: `client-new-kpi/components/simulador-preco/TabelaSimulador.tsx` (cabeçalho, linha, `TOTAL_DE_COLUNAS`, a tabela dos produtos novos)
- Modify: `client-new-kpi/app/globals.css`
  - As faixas `nth-child`: Entrada 12–17 vira **13–18**, Custo 18–20 vira **19–21**, Saída 21–26 vira **22–27**, nos dois temas, `thead` e `tbody`.
  - Uma classe para a coluna Filial fixa, no padrão da `.celula-descricao`/`.largura-codigo-e-produto`.

- [ ] **Step 1: incluir a coluna.**
  - Vai logo depois da célula do produto, com cabeçalho "Filial" e célula "F7", centralizada e estreita.
  - É `sticky` com `left` igual à largura da coluna do produto, com fundo e borda como as fixas de hoje, para não ficar transparente ao rolar.
  - A primeira linha de grupo (`colSpan`) ganha +1.
- [ ] **Step 2: agrupar.**
  - Uma linha cujo `codProd` difere da anterior recebe a classe `inicio-de-produto`, com a borda superior mais marcada, nos dois temas.
  - As demais filiais do mesmo produto ficam com a borda fina de hoje.
- [ ] **Step 3: produtos novos.** A mesma coluna, com a filial escolhida no quadro (Tarefa 7).
- [ ] **Step 4:** rodar `npx tsc --noEmit` e o eslint. Depois, pedir ao Gabriel **um print com 2 filiais e a Leitura ampliada**, rolado para o lado. Conferir que a Filial fica fixa e que as faixas de cor começam no IPI e terminam no CMV. Não dar por pronto sem o print.
- [ ] **Step 5: avisar o Gabriel do ponto de commit.**

### Task 7: Quadro do produto e produto novo

**Files:**
- Modify: `client-new-kpi/components/simulador-preco/QuadroSimulacao.tsx`, `client-new-kpi/types/simulador-preco.ts` (`ProdutoNovo.codFilial`, se ainda não existir), `client-new-kpi/app/simulador-preco/page.tsx`

- [ ] **Step 1: quadro de um produto da consulta.**
  - O título diz a filial: "49555 · VANISH 1L — F7".
  - A faixa dos totais diz "família do fornecedor 815 na F7".
  - Edita só a chave da consulta da linha.
- [ ] **Step 2: produto novo.**
  - Um campo "Filial", select entre as filiais da consulta, obrigatório quando há mais de uma. Com uma filial, vem preenchido.
  - O produto novo é guardado na chave da consulta dessa filial.
- [ ] **Step 3:** rodar o tsc, o eslint, a sp13 e a sp28. Pedir ao Gabriel um print do quadro aberto, sem rolagem, com a Leitura ampliada.
- [ ] **Step 4: avisar o Gabriel do ponto de commit.**

### Task 8: Testes com banco e registro

**Files:**
- Modify: `docs/rotinas/simulador-preco/validacao/sp6_consulta_pela_api.mjs`
  - O argumento 1 aceita "7,27".
  - Confere que linhas de um produto vêm seguidas e na ordem das filiais.
  - Confere que nenhum `codProd` da última linha da página 1 aparece na página 2.
  - Confere que cada linha da F27 é igual à da consulta só da F27.
- Modify: `docs/rotinas/simulador-preco/CALCULADORA_RTC.md` (seção curta "Várias filiais (01/12/2026)"), `docs/superpowers/specs/2026-12-01-simulador-varias-filiais-design.md` (Situação: implementada; medição da Tarefa 1)

- [ ] **Step 1:** atualizar a sp6. Rodar `node --check`. Esperado: sintaxe ok.
- [ ] **Step 2:** registrar a medição da Tarefa 1 e as diferenças da sp5 nos documentos.
- [ ] **Step 3:** entregar ao Gabriel o comando da sp6 com 2 filiais e um fornecedor. Esperado: todas as conferências ok.
- [ ] **Step 4: avisar o Gabriel do ponto de commit final.**
