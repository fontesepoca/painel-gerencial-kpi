# Lista de pré-pedidos e exportar para o WinThor (etapa 3 da pré-compra) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a página `/simulador-preco/pre-pedidos` lista os pré-pedidos das filiais do usuário (a
consulta da 9815), mostra os itens do selecionado com as colunas da grade que valem para o pedido e
exporta o Liberado para a `PCSUGESTAOCOMPRAC/I`, numa transação, marcando o pré-pedido `'E'`.

**Architecture:** três endpoints novos no `SimuladorPrecoController` (lista, itens, exportar),
servidos pelo `PrePedidoService` e pelo `PrePedidoRepository` da etapa 2, com o SQL em
`PrePedidoQueries.cs`. A exportação trava o cabeçalho (`FOR UPDATE`), confere `'L'` e "sem
sugestão", roda os dois `INSERT … SELECT` do tracer da 9815 e o `UPDATE` da posição, com um `COMMIT`
e até 3 tentativas no `ORA-00001`. Uma chave por base (`ExportaPrePedido`) desliga a exportação fora
da homologação. O front é uma página nova com filtros na URL.

**Tech Stack:** .NET 10 + Dapper + ODP.NET 23.26; Next.js 16 + React 19 + React Query v5;
testes em node (`docs/rotinas/simulador-preco/validacao/sp*.mjs`) e em SQL rodado pelo Gabriel.

**Spec:** `docs/superpowers/specs/2026-12-11-simulador-exportar-pre-pedido-design.md` (D1–D19; o
SQL dos tracers está no apêndice).

## Global Constraints

- **Nunca** commitar, fazer merge ou rodar git que mude estado: o Gabriel commita. Os passos
  "parada" são onde o executor avisa o que mudou.
- Nunca executar SQL no Oracle: a query vai ao Gabriel, que cola o resultado. Nunca abrir
  `api-new-kpi/appsettings.Development.json`.
- **Antes do primeiro código da exportação (Task 5):** avisar o Gabriel, em destaque, para confirmar
  que a API local aponta para a **homologação**.
- Escrita no banco **só**: `INSERT` em `PCSUGESTAOCOMPRAC` e `PCSUGESTAOCOMPRAI`; `UPDATE` de
  `POSICAO`, `CODFUNCEXP`, `DTEXP` no `TAB_PRE_PEDIDO_CAB`. Nenhum `DELETE`, nenhuma outra `PC*`,
  nada de DDL. `ExportaPrePedido` é `false` no `appsettings.json` versionado.
- A lista e os `INSERT` são os do tracer (apêndice da spec), com binds no lugar dos literais.
  As filiais vêm do JWT (`GeradorDeToken.ClaimFilial`), nunca da requisição.
- Binds posicionais do ODP.NET: a lista de filiais vira `:filial0, :filial1…` por `string.Format`,
  e os `Add` na ordem do SQL (molde: `DreGerencialRepository.cs:111-125`). Paginação com `ROWNUM`
  em duas camadas (`docs/plataforma/CONVENCOES_ORACLE.md`, seção 3).
- Arquivos CRLF: editar com script node que preserve o CRLF.
- Tela: os dois temas, `<ControlesDeExibicao />`, nenhum dado novo no navegador (filtros na URL).
- Teste: `node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/<arquivo>`.
  A suíte (`bash .superpowers/sdd/2026-12-11-simulador-gravar-pre-pedido/suite.sh`) passa ao fim
  de cada tarefa; `tsc --noEmit`, `eslint` nos arquivos mudados e `dotnet build` (erros MSB3021/3027
  de arquivo travado não contam).
- Mudança registrada no `docs/rotinas/simulador-preco/CALCULADORA_RTC.md`.

## Review Focus

1. Duas exportações do mesmo pré-pedido ao mesmo tempo (dois cliques, dois compradores, web e 9815):
   uma só sugestão por filial. Esperado: o `FOR UPDATE` faz a segunda ler `'E'`; a sugestão já
   existente (9815) dá `jaTemSugestao` sem gravar (Task 5, sp58).
2. Pré-pedido com itens em filiais que o usuário não tem: aparece, o total e os itens incluem todas
   as filiais, e a exportação cria a sugestão de todas (D15) — e um pré-pedido **sem** item nas
   filiais do usuário dá 404 nos itens e no exportar (Task 4 e 5, sp58).
3. Item cujo produto não está na `PCPRODUT`: a junção do tracer o tiraria em silêncio. Esperado:
   desfaz e 400 com os produtos (Task 5, sp58 confere a contagem de linhas inseridas).
4. A 3ª colisão de `NUMSUGESTAO` com o WinThor, ou o tempo limite: 409 "nada foi exportado, tente de
   novo", sem sugestão pela metade (Task 5, sp58).
5. Filtro com número de um pré-pedido fora do período: não aparece (D18), e o link "Ver na lista"
   do carrinho leva o período do dia da gravação (Task 6, sp57).

---

### Task 1: pré-requisitos — sp56 e a exceção no AGENTS

**Files:**
- Create: `docs/rotinas/simulador-preco/validacao/sp56_sugestao_antes_de_exportar.sql`
- Modify: `AGENTS.md` (a linha "Exportação da pré-compra … Ainda não implementada")

- [ ] **Step 1:** sp56, só `SELECT`, resultados em JSON de uma célula (`JSON_ARRAYAGG … RETURNING
  VARCHAR2(4000)`), blocos:
  1. chaves e índices da `PCSUGESTAOCOMPRAC` e da `PCSUGESTAOCOMPRAI` (`ALL_IND_COLUMNS`), para
     confirmar a sp45 e ver se há índice em `CODEDITAL`;
  2. quantos `CODEDITAL` têm mais de uma `PCSUGESTAOCOMPRAC` na mesma filial (o caso D17);
  3. pré-pedidos `'L'` com sugestão (o caso D17, hoje).
- [ ] **Step 2:** a exceção do AGENTS passa a dizer o que a web faz (Global Constraints, linha da
  escrita), "só nas bases com `ExportaPrePedido` ligado", tudo em `PrePedidoQueries.cs`, guarda
  `sp58_guarda_da_exportacao.mjs`.
- [ ] **Step 3 (parada):** entregar a sp56 ao Gabriel; anotar os resultados no próprio arquivo.
  Se o bloco 1 mostrar a chave da `PCSUGESTAOCOMPRAI` diferente de `(NUMSUGESTAO, CODPROD,
  PCOMPRALIQSUGERIDO)`, parar e levar ao Gabriel.

### Task 2: `lib/prePedido.ts` — posições, filtros na URL e os itens

**Files:**
- Modify: `client-new-kpi/lib/prePedido.ts`, `client-new-kpi/types/pre-pedido.ts`
- Create: `docs/rotinas/simulador-preco/validacao/sp57_lista_de_pre_pedidos.mjs`

**Interfaces:**
- Produces, em `types/pre-pedido.ts`: `LinhaDaLista` (as colunas da spec 6, posição crua),
  `ItemDaLista` (`codFilial, codProd, descricao, prCompra, prNet, vlSt, percIva, percAliqInt,
  percAliqExt, qtPedida, vlIpi, prFinal`), `RespostaDaExportacao` =
  `{ tipo: "exportado"; sugestoes: Sugestao[] } | { tipo: "naoLiberado"; posicao: string } |
  { tipo: "jaTemSugestao"; sugestoes: Sugestao[] }`, `Sugestao = { codFilial: string; numSugestao: number }`,
  `FiltrosDaLista = { de: string; ate: string; numero: number | null; pagina: number }` (datas `AAAA-MM-DD`).
- Produces, em `lib/prePedido.ts`:
  - `nomeDaPosicao(posicao: string): string` — L Liberado, E Exportado, C Cancelado, D Em digitação,
    A Em análise; outra letra volta ela mesma;
  - `motivoSemExportar(linha: { posicao: string }, chaveLigada: boolean): string | null` — `null`
    quando pode;
  - `filtrosDaUrl(params: URLSearchParams, hoje: Date): FiltrosDaLista` e
    `urlDosFiltros(f: FiltrosDaLista): string` (query string);
  - `percentualDoSt(iva: number, int: number, ext: number): number` — `(1 + iva/100) × int − ext`,
    em %, 6 casas;
  - `totaisPorFilial(itens: ItemDaLista[]): { codFilial: string; total: number }[]`
    (`Σ qtPedida × prFinal`, 2 casas, ordem `Number(codFilial)`);
  - `linkDaLista(numero: number, hoje: Date): string` — `/simulador-preco/pre-pedidos?` com o número
    e o período do dia.

- [ ] **Step 1 (RED):** sp57:
  - `nomeDaPosicao` das cinco letras e de `"X"` → `"X"`;
  - `motivoSemExportar({ posicao: "L" }, true)` → `null`; `("E", true)` cita "liberado";
    `("L", false)` cita "desligada";
  - `filtrosDaUrl(new URLSearchParams(""), new Date(2026, 11, 11))` →
    `{ de: "2026-12-01", ate: "2026-12-11", numero: null, pagina: 1 }`; número e página lidos;
    número inválido → `null`; página < 1 → 1; ida e volta com `urlDosFiltros`;
  - `percentualDoSt(58.72, 25, 12)` → `27.68`; `(0, 0, 0)` → `0`;
  - `totaisPorFilial` com itens na 27 e na 7 → 7 antes da 27, totais certos;
  - `linkDaLista(44266, new Date(2026, 11, 11))` contém `numero=44266`, `de=2026-12-11`, `ate=2026-12-11` (Review Focus 5).
- [ ] **Step 2:** implemente. **Step 3:** sp57 GREEN, suíte, `tsc`, `eslint`. **Step 4 (parada).**

### Task 3: a chave `ExportaPrePedido` por base

Molde: a Task 4 da etapa 2 (`GravaPrePedido`), o mesmo caminho e os mesmos arquivos:
`OpcaoDeBase`, `BaseConfigurada`, `RegistroDeBases` (log "Exportação do pré-pedido ligada em:"),
`UsuarioDto` (`bool ExportaPrePedido = false`), `AutenticacaoService`, `AutenticacaoController`,
`appsettings.json` (`"ExportaPrePedido": false` nas duas bases, ao lado da `GravaPrePedido`, fora de
`Regras`), `app/api/sessao/route.ts`, `lib/servidor/sessoes.ts`, `hooks/useSessao.ts`.

- [ ] **Step 1 (RED):** `sp58_guarda_da_exportacao.mjs` nasce com o bloco "chave": `false` em cada
  base do `appsettings.json` versionado, `OpcaoDeBase.ExportaPrePedido`, `UsuarioDto` leva a chave.
- [ ] **Step 2:** implemente. **Step 3:** sp58 GREEN, suíte, `tsc`, `dotnet build`.
- [ ] **Step 4 (parada):** avisar que é preciso pôr `"ExportaPrePedido": true` no arquivo local da
  homologação, **no nível da base** (o erro de 11/12 foi pôr dentro de `Regras`), e entrar de novo.

### Task 4: lista e itens — `GET pre-pedidos` e `GET pre-pedidos/{numero}/itens`

**Files:**
- Modify: `PrePedidoQueries.cs`, `IPrePedidoRepository.cs`, `PrePedidoRepository.cs`,
  `PrePedidoService.cs`, `Dtos/PrePedidoDtos.cs`, `SimuladorPrecoController.cs`
- Create: `Domain/Entities/LinhaDaListaPrePedido.cs`, `Domain/Entities/ItemDaListaPrePedido.cs`
- Test: `sp58` (bloco "lista")

**Interfaces:**
- Produces: `PrePedidoQueries.Lista` (o SQL do tracer, com `{0}` para os placeholders das filiais,
  `:pDe`, `:pAte`, `:pNumero` opcional por `(:pNumero IS NULL OR cab.codprepedido = :pNumero)` — com
  bind posicional, use dois binds `pNumero1`/`pNumero2`), `ContarLista`, `Itens`, `VisivelNasFiliais`.
- Produces: `IPrePedidoRepository.ListaAsync(DateOnly de, DateOnly ate, long? numero,
  IReadOnlyList<string> filiais, int pagina, int tamanho, CancellationToken ct):
  Task<(IReadOnlyList<LinhaDaListaPrePedido> Linhas, int Total)>`,
  `ItensAsync(long numero, CancellationToken ct): Task<IReadOnlyList<ItemDaListaPrePedido>>`,
  `VisivelAsync(long numero, IReadOnlyList<string> filiais, CancellationToken ct): Task<bool>`.
- Produces: `PrePedidoService.ListaAsync(...)`: `Result<PagedResult<LinhaDaListaDto>>` (400 se
  `de > ate` ou página < 1; tamanho fixo 50); `ItensAsync(numero, filiais)`:
  `Result<IReadOnlyList<ItemDaListaDto>>` (404 se não visível).
- Controller: `GET pre-pedidos?de=&ate=&numero=&pagina=` e `GET pre-pedidos/{numero:long}/itens`,
  com `PodeAbrir()`, filiais do JWT.

- [ ] **Step 1 (RED):** sp58, bloco "lista":
  - o trecho `FROM … ORDER BY` da `Lista`, normalizado (espaços, caixa, binds no lugar dos
    literais), é igual ao do tracer guardado no próprio sp58 (copiado do apêndice da spec);
  - as junções do comprador e do plano **sem** `(+)` (D10); `SUM(QTPEDIDA*PRFINAL)` sem filtro de
    filial (D15);
  - o controller tira as filiais de `ClaimFilial`, e nenhum endpoint novo aceita filial na requisição;
  - nenhuma das queries da lista tem `INSERT`, `UPDATE`, `DELETE`.
- [ ] **Step 2:** implemente (paginação `ROWNUM` em duas camadas por cima da consulta do tracer).
  **Step 3:** sp58 GREEN, suíte, `dotnet build`.
- [ ] **Step 4 (parada):** entregar ao Gabriel a `sp59` bloco 1 (Task 7) para comparar a lista da
  API com a consulta do tracer no mesmo período, depois de ele subir a API.

### Task 5: exportar — `POST pre-pedidos/{numero}/exportar`

**Antes de começar:** o aviso das bases (Global Constraints).

**Files:**
- Modify: `PrePedidoQueries.cs`, `IPrePedidoRepository.cs`, `PrePedidoRepository.cs`,
  `PrePedidoService.cs`, `Dtos/PrePedidoDtos.cs`, `SimuladorPrecoController.cs`
- Test: `sp58` (bloco "exportar")

**Interfaces:**
- Produces: `PrePedidoQueries.TravarCabecalho` (`SELECT POSICAO … FOR UPDATE`),
  `SugestoesDoPrePedido` (`NUMSUGESTAO, CODFILIAL … WHERE CODEDITAL = :pNum`), `FiliaisDoPrePedido`
  (`COUNT(DISTINCT CODFILIAL)`), `ItensDoPrePedido` (`COUNT(*)`), `InserirSugestoes` e
  `InserirItensDasSugestoes` (os do tracer, `in (44263)` → `= :pNum`), `MarcarExportado`
  (`SET CODFUNCEXP = :pFunc, DTEXP = SYSDATE, POSICAO = 'E' WHERE CODPREPEDIDO = :pNum`).
- Produces: `IPrePedidoRepository.ExportarAsync(long numero, int matricula, CancellationToken ct):
  Task<ResultadoDaExportacao?>` — `null` = ocupado (3ª `ORA-00001` ou tempo limite); senão
  `ResultadoDaExportacao(string Tipo, string? Posicao, IReadOnlyList<(string CodFilial, long NumSugestao)> Sugestoes, IReadOnlyList<int> ProdutosSemCadastro)`
  com `Tipo` em `exportado | naoLiberado | jaTemSugestao | semCadastro`.
- Produces: `PrePedidoService.ExportarAsync(long numero, int matricula, IReadOnlySet<string> filiais,
  bool baseExporta, CancellationToken ct): Task<Result<RespostaDaExportacaoDto>>`. Ordem: chave (403)
  → visível (404) → `ExportarAsync`; `null` → `Conflito` "O banco estava ocupado com outra
  exportação. Nada foi exportado; tente de novo."; `semCadastro` → `Invalido` com os produtos;
  os outros três → 200 com `tipo`.
- Controller: 403 / 404 (`NaoEncontrado`) / 409 / 400 como a etapa 2.

**A transação**, nesta ordem (spec 7.3): travar → `'L'`? (senão `naoLiberado`) → sugestões com
`CODEDITAL`? (se há, `jaTemSugestao` com elas) → `InserirSugestoes` (linhas == `FiliaisDoPrePedido`,
senão erro) → `InserirItensDasSugestoes` (linhas == `ItensDoPrePedido`; menos = produto sem cadastro:
lista os que faltam e desfaz) → `MarcarExportado` (== 1) → relê as sugestões → `Commit`. Todo
retorno que não é `exportado` desfaz com o `Desfazer` da etapa 2. `ORA-00001` recomeça do travar,
até 3; `OperationCanceledException` sem cancelamento do cliente → `null`. Log: número, matrícula e
sugestões.

- [ ] **Step 1 (RED):** sp58, bloco "exportar", lendo `PrePedidoQueries.cs`, o repositório e o serviço:
  - escreve só em `PCSUGESTAOCOMPRAC`, `PCSUGESTAOCOMPRAI` e `TAB_PRE_PEDIDO_CAB`; nenhum `DELETE`
    em nenhuma query do arquivo; nenhum DDL; o `UPDATE` só mexe em `CODFUNCEXP`, `DTEXP`, `POSICAO`;
  - os dois `INSERT … SELECT`, normalizados, são os do tracer guardado no sp58, com `= :pNum`;
  - `ExportarAsync`: `BeginTransaction`, `TravarCabecalho` antes de qualquer `Inserir`, a conferência
    de `SugestoesDoPrePedido` antes de `InserirSugestoes`, um só `Commit`, nenhum `.Rollback(` direto
    (passa por `Desfazer`), `MaxTentativas = 3`, `IsCancellationRequested`, `return null`;
  - as contagens: `FiliaisDoPrePedido` e `ItensDoPrePedido` comparadas às linhas inseridas;
  - o serviço: chave antes de visível antes de `_repositorio.ExportarAsync(`, e `Conflito` com
    "Nada foi exportado; tente de novo";
  - o controller: `ExportaPrePedido` lido de `_baseAtual.Base`, nunca do JWT ou do corpo.
- [ ] **Step 2:** implemente. **Step 3:** sp58 GREEN, suíte, `dotnet build`. **Step 4 (parada).**

### Task 6: a página e os links

**Files:**
- Create: `client-new-kpi/app/simulador-preco/pre-pedidos/page.tsx`;
  `components/simulador-preco/ListaDePrePedidos.tsx`, `ItensDoPrePedido.tsx`, `ConfirmarExportacao.tsx`;
  `hooks/usePrePedidos.ts`, `useItensDoPrePedido.ts`, `useExportarPrePedido.ts`
- Modify: `app/simulador-preco/page.tsx` (link "Pré-pedidos" no topo), `components/simulador-preco/Carrinho.tsx`
  (na faixa de gravado, "Ver na lista de pré-pedidos" com `linkDaLista`)

**Interfaces:**
- Consumes: Task 2 (`nomeDaPosicao`, `motivoSemExportar`, `filtrosDaUrl`, `urlDosFiltros`,
  `percentualDoSt`, `totaisPorFilial`, `linkDaLista`, `mensagemDeFalha` da etapa 2), Task 3
  (`sessao.exportaPrePedido`), Tasks 4 e 5 (os endpoints).
- `useExportarPrePedido`: `useMutation`, sem retry; a trava síncrona (`useRef`) da etapa 2 no
  componente que chama; `onSuccess` invalida a lista e os itens.

- [ ] **Step 1 (RED):** sp57 ganha `mensagemDaExportacao(r: RespostaDaExportacao, numero: number): string`
  (em `lib/prePedido.ts`): `exportado` com duas sugestões → "Pré-pedido 44266 exportado: sugestões
  42650 (filial 7), 42651 (filial 27)."; `jaTemSugestao` → começa por "Já existe sugestão no WinThor
  para o pré-pedido 44266" e termina com "Confira na 220 antes de exportar de novo."; `naoLiberado`
  com `"E"` cita "Exportado".
- [ ] **Step 2:** implemente a página como a spec 6 (desenho incluso): filtros que escrevem na URL
  (`router.replace`), lista com seleção de uma linha, itens embaixo com os grupos e rótulos da
  grade (`colunasDaGrade.ts`: Identificação, Compra, Entrada) e o total por filial, o botão
  "Exportar para o WinThor · {base}" com o `title` do `motivoSemExportar`, a confirmação, a faixa de
  resultado e as falhas (`mensagemDeFalha`, com "exportou" no lugar de "gravou" — parametrize a
  palavra, sem duplicar a função). `ControlesDeExibicao`, dois temas.
- [ ] **Step 3:** sp57 GREEN, suíte, `tsc`, `eslint`.
- [ ] **Step 4:** no painel do navegador, com o Gabriel logado na homologação: filtros, paginação,
  itens, os dois temas, o botão desligado num Exportado. **A exportação de teste é do Gabriel**
  (o 44266).
- [ ] **Step 5 (parada).**

### Task 7: conferir o exportado e documentar

**Files:**
- Create: `docs/rotinas/simulador-preco/validacao/sp59_conferir_exportado.sql`
- Modify: `DIVERGENCIAS.md` (8 a 11 da spec, seção 9), `SCHEMA_BANCO.md` (os três endpoints, a
  escrita da exportação, resultados da sp56), `CALCULADORA_RTC.md`, `AGENTS.md` (tira "Ainda não
  implementada"), a spec (situação)

- [ ] **Step 1:** sp59, JSON de uma célula:
  1. a consulta do tracer da lista, com as filiais e o período do Gabriel, para comparar com o que
     a página mostra (mesmas linhas, mesmos totais);
  2. as sugestões e os itens do pré-pedido exportado pela web (número como bind), lado a lado com
     a 42643 da 9815 (o 44263), coluna por coluna;
  3. o cabeçalho exportado (`POSICAO 'E'`, `CODFUNCEXP`, `DTEXP`).
- [ ] **Step 2:** conferir com o Gabriel; escrever as divergências e os documentos.
- [ ] **Step 3:** revisão final do ramo (executing-plans) e a parada final.
