# Alterar e cancelar o pré-pedido (etapa 4 da pré-compra) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a página de pré-pedidos ganha "Cancelar pré-pedido" (Liberado ou Exportado, com motivo) e
"Alterar" (só Liberado), que abre o simulador em modo alteração e grava o novo pré-pedido trocando o
antigo para `'D'` na mesma transação.

**Architecture:** três mudanças na API do pré-pedido — `GET pre-pedidos/{numero}` (cabeçalho, itens e
impedimentos de alterar), `POST pre-pedidos/{numero}/cancelar` e o `POST pre-pedidos` com `substitui` —
no `PrePedidoService`/`PrePedidoRepository`/`PrePedidoQueries` das etapas 2 e 3. No front, funções
puras em `lib/prePedido.ts` e `lib/alteracaoDoPrePedido.ts`, dois botões e um quadro na página de
pré-pedidos, e um modo alteração no simulador (`?alterar=N`) cujo carrinho, edições da grade e
simulação ficam só em memória.

**Tech Stack:** .NET 10 + Dapper + ODP.NET 23.26; Next.js 16 + React 19 + React Query v5; testes em
node (`docs/rotinas/simulador-preco/validacao/sp*.mjs`) e SQL rodado pelo Gabriel.

**Spec:** `docs/superpowers/specs/2026-12-14-simulador-alterar-cancelar-pre-pedido-design.md` (D1–D18).

## Global Constraints

- **Nunca** commitar, fazer merge ou rodar git que mude estado: o Gabriel commita. Os passos
  "parada" são onde o executor avisa o que mudou.
- Nunca executar SQL no Oracle: a query vai ao Gabriel, que cola o resultado. Nunca abrir
  `api-new-kpi/appsettings.Development.json`. Nunca subir a API (é o processo do Gabriel).
- **Antes do primeiro código que grava (Task 4):** avisar o Gabriel, em destaque, para confirmar que
  a API local aponta para a **homologação**.
- Escritas novas **só** no `TAB_PRE_PEDIDO_CAB`, e só estas duas (spec 7.4):
  `UPDATE … SET CODFUNCCANCELA, DTCANCELA = SYSDATE, POSICAO = 'C', MOTIVOPOS … WHERE CODPREPEDIDO = :pNum AND POSICAO IN ('L','E')`
  e `UPDATE … SET POSICAO = 'D' WHERE CODPREPEDIDO = :pNum AND POSICAO = 'L'`. Nenhum `DELETE`,
  nenhuma `PC*`, nada de DDL. As escritas das etapas 2 e 3 não mudam.
- Chave: `GravaPrePedido` da base (D14) liga cancelar e alterar; `false` no `appsettings.json` versionado.
- Filiais do JWT (`GeradorDeToken.ClaimFilial`), matrícula do JWT; nunca da requisição.
- Binds posicionais do ODP.NET: os `Add` na ordem dos placeholders (`docs/plataforma/CONVENCOES_ORACLE.md`).
- Arquivos CRLF: editar com script node que preserve o CRLF.
- Tela: os dois temas, `<ControlesDeExibicao />` (já no `AppShell`), quadros com `<dialog>` +
  `showModal` sem rolagem, nada novo no navegador (nem `localStorage` na alteração).
- Textos exatos da spec: "Pré pedido N cancelado com sucesso. LEMBRE-SE DE CANCELAR NO WINTHOR";
  "O pedido no WinThor não é cancelado aqui: cancele na 275."; "Exportado: edite na 220";
  "Continuar editando" (azul) e "Sair mesmo assim" (vermelho); "Desistir" (vermelho).
- Motivo: aparado, 1 a 200 caracteres.
- Teste: `node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/<arquivo>`.
  A suíte (`bash .superpowers/sdd/2026-12-14-simulador-alterar-cancelar-pre-pedido/suite.sh`, copiada
  da etapa 2) passa ao fim de cada tarefa; `tsc --noEmit`, `eslint` nos arquivos mudados, `dotnet build`
  (MSB3021/3027 de exe travado não contam). sp54 e sp58 continuam passando.
- Mudança registrada no `docs/rotinas/simulador-preco/CALCULADORA_RTC.md`; divergências 12–15 no
  `DIVERGENCIAS.md`.

## Review Focus

1. Duas pessoas ao mesmo tempo: uma cancela (ou exporta) enquanto a outra grava a alteração do
   mesmo pré-pedido. Esperado: o `FOR UPDATE` serializa; quem chega depois lê a posição nova e recebe
   409, sem nada gravado — nunca o novo gravado com o antigo `'C'`/`'E'` (Task 4 e 5, sp62).
2. A alteração com a STP devolvendo `'A'` (em análise) para o novo: o antigo vira `'D'` do mesmo
   jeito, e a mensagem diz "gravado em análise" (Task 5, sp62 confere a ordem STP → `UPDATE 'D'`).
3. Pré-pedido da 9815 com `TIPOCALCST` nulo ou extras zerados com `NULL`: não pode virar impedimento
   falso — `NVL(…, 0)` e `NVL(TIPOCALCST, 'N')` (Task 3, sp62 + sp60 bloco 3).
4. `?alterar=N` aberto numa aba com o carrinho normal cheio, F5 no meio, e sair: o carrinho normal e a
   simulação salva não mudam (nenhuma escrita em `localStorage` no modo alteração) (Task 7, sp61 e tela).
5. Item do pré-pedido que volta na consulta mas não entra no carrinho (sem preço novo calculado,
   `motivoParaNaoEntrar`): entra no aviso D8 com o motivo, não some (Task 2, sp61).

---

### Task 1: pré-requisitos — AGENTS, sp60 bloco 3 e a suíte

**Files:**
- Modify: `AGENTS.md` (a exceção "Pré-pedido da pré-compra (simulador, etapa 2…)")
- Modify: `docs/rotinas/simulador-preco/validacao/sp60_antes_de_alterar_e_cancelar.sql`
- Create: `.superpowers/sdd/2026-12-14-simulador-alterar-cancelar-pre-pedido/suite.sh` (cópia da etapa 2)

- [ ] **Step 1:** a exceção da etapa 2 no AGENTS passa a listar também os dois `UPDATE` do
  `TAB_PRE_PEDIDO_CAB` das Global Constraints (cancelar e alteração, etapa 4, 14/12/2026), com o guarda
  `sp62_guarda_de_alterar_e_cancelar.mjs`.
- [ ] **Step 2:** sp60 ganha o bloco 3 (só `SELECT`, JSON de uma célula): entre os pré-pedidos `'L'`,
  quantos têm algum item com cada impedimento de D18 — `NVL(BNFDIN,0)`, `BNFMERC`, `VLFRETE`, `VLSEGURO`,
  `VLDESPFIN`, `VLOUTRASDESP`, os `_NF`, `VLST_FORANF`, `VLPAUTA` ≠ 0; `TIPOCALCST` nulo; `TIPOCALCST`
  ≠ `'N'`; produto repetido na filial — e o total de `'L'`.
- [ ] **Step 3 (parada):** entregar o bloco 3 ao Gabriel; anotar no RESULTADOS. Se `TIPOCALCST` nulo for
  comum, vale `NVL(TIPOCALCST,'N')` (Ruling no ledger).

### Task 2: funções puras — `lib/prePedido.ts` e `lib/alteracaoDoPrePedido.ts`

**Files:**
- Modify: `client-new-kpi/lib/prePedido.ts`, `client-new-kpi/types/pre-pedido.ts`
- Create: `client-new-kpi/lib/alteracaoDoPrePedido.ts`
- Test: `docs/rotinas/simulador-preco/validacao/sp61_alterar_e_cancelar.mjs`

**Interfaces:**
- Produces (types): `PrePedidoCompleto { codPrePedido: number; posicao: string; codFornec: number; fornecedor: string; codPlPag: number; obs: string[]; itens: ItemDaLista[]; impedimentosDeAlterar: string[] }`;
  `RespostaDoCancelamento { codPrePedido: number; posicao: "C" }`; `PedidoDeGravacao` ganha `substitui?: number | null`;
  `RespostaDaGravacao` ganha `substituido?: number`.
- Produces (`lib/prePedido.ts`):
  - `motivoSemAlterar(linha: { posicao: string }, chaveLigada: boolean, impedimentos: string[]): string | null`
  - `motivoSemCancelar(linha: { posicao: string }, chaveLigada: boolean): string | null`
  - `motivoDoCancelamento(texto: string): { valor: string; erro: string | null }` (aparado; erro se vazio ou > 200)
  - `avisoDeCancelado(numero: number): string`
  - `mensagemDaAlteracao(r: RespostaDaGravacao, antigo: number): string`
- Produces (`lib/alteracaoDoPrePedido.ts`):
  - `montarAlteracao(itens: ItemDaLista[], entrada: (codProd: number, codFilial: string) => { item: ItemDoCarrinho | null; motivo: string | null } | undefined): { itens: ItemDoCarrinho[]; quantidades: { codProd: number; codFilial: string; qtd: number }[]; naoVoltaram: { codProd: number; codFilial: string; descricao: string | null; qtd: number; motivo: string }[] }`
    (`entrada` devolve `undefined` quando a consulta não trouxe produto + filial; a quantidade gravada
    vai para a linha antes de congelar — o chamador monta `entrada` com `itemParaOCarrinho`)
  - `alteracaoMudou(carregado: ItemDoCarrinho[], atual: ItemDoCarrinho[], quadroMexido: boolean): boolean`

- [ ] **Step 1 (RED):** sp61, com os valores da spec:
  - `motivoSemAlterar({posicao:"L"}, true, [])` → `null`; `"E"` → `"Exportado: edite na 220"`;
    `"C"` → `"Só pré-pedido liberado é alterado; este está Cancelado."`; chave desligada →
    `"A gravação do pré-pedido está desligada nesta base."`; com impedimento `["Tem itens na filial 27, …"]` → esse texto.
  - `motivoSemCancelar`: `"L"` e `"E"` → `null`; `"C"`, `"D"` → texto com o nome da posição; chave desligada → o texto da chave.
  - `motivoDoCancelamento("  ")` → erro; 200 caracteres → ok; 201 → erro; `"  x  "` → `valor "x"`.
  - `avisoDeCancelado(44266)` === `"Pré pedido 44266 cancelado com sucesso. LEMBRE-SE DE CANCELAR NO WINTHOR"`.
  - `mensagemDaAlteracao({tipo:"gravado", codPrePedido:44267, posicao:"L", substituido:44266}, 44266)` ===
    `"Pré-pedido 44267 gravado; o 44266 foi substituído."`; com `posicao:"A"` diz "em análise".
  - `montarAlteracao`: item achado → em `itens` e `quantidades`; `entrada` `undefined` → `naoVoltaram`
    com motivo `"Não voltou na consulta."`; `entrada` com `item:null, motivo:"Sem preço novo…"` → `naoVoltaram`
    com esse motivo; mesmo produto nas filiais 7 e 27 → dois itens.
  - `alteracaoMudou`: iguais e quadro intacto → `false`; qtd diferente, item a mais, item a menos, ou `quadroMexido` → `true`.
- [ ] **Step 2:** implemente. **Step 3:** sp61 GREEN, suíte, `tsc`, `eslint`. **Step 4 (parada).**

### Task 3: `GET pre-pedidos/{numero}` com os impedimentos

**Files:**
- Modify: `PrePedidoQueries.cs` (seção nova "// ── Etapa 4"), `IPrePedidoRepository.cs`, `PrePedidoRepository.cs`,
  `PrePedidoService.cs`, `Dtos/PrePedidoDtos.cs`, `SimuladorPrecoController.cs`
- Create: `api-new-kpi/Domain/Entities/CabecalhoDoPrePedido.cs`, `ImpedimentosDoPrePedido.cs`
- Test: `docs/rotinas/simulador-preco/validacao/sp62_guarda_de_alterar_e_cancelar.mjs`

**Interfaces:**
- Produces: `PrePedidoQueries.Cabecalho` (`:pNum`; `CODFORNEC`, `PCFORNEC.FORNECEDOR`, `POSICAO`, `CODPLPAG`, `OBS1..OBS3`);
  `PrePedidoQueries.ImpedimentosDosItens` (`:pNum`; uma linha: `COMEXTRAS` = itens com algum extra de D18
  com `NVL(…,0) <> 0` ou `NVL(TIPOCALCST,'N') <> 'N'`, e `REPETIDOS` = `LISTAGG` de `codprod/codfilial`
  com `COUNT(*) > 1`); `PrePedidoQueries.FiliaisDosItens` (`:pNum`; `DISTINCT CODFILIAL`).
- Produces: `IPrePedidoRepository.CabecalhoAsync(long numero, CancellationToken) : Task<CabecalhoDoPrePedido?>`,
  `ImpedimentosAsync(long numero, CancellationToken) : Task<ImpedimentosDoPrePedido>`,
  `FiliaisDosItensAsync(long numero, CancellationToken) : Task<IReadOnlyList<string>>`.
- Produces: `PrePedidoService.ObterAsync(long numero, int matricula, IReadOnlyList<string> filiaisDoToken, CancellationToken) : Task<Result<PrePedidoCompletoDto>>`
  e `PrePedidoService.ImpedimentosDeAlterarAsync(long numero, int matricula, IReadOnlyList<string> filiaisDoToken, CancellationToken) : Task<IReadOnlyList<string>>`
  (usada também pela Task 5). O serviço recebe `ISimuladorPrecoRepository` para os vínculos
  (`ObterVinculosDeRegiaoAsync(matricula)`): filial do item fora do JWT **ou** sem vínculo → impedimento D17.
- Produces: `PrePedidoCompletoDto(long CodPrePedido, string Posicao, int CodFornec, string Fornecedor, int CodPlPag, IReadOnlyList<string> Obs, IReadOnlyList<ItemDaListaDto> Itens, IReadOnlyList<string> ImpedimentosDeAlterar)`;
  controller `GET pre-pedidos/{numero:long}` → 200 / 404.

- [ ] **Step 1 (RED):** sp62 nasce com o bloco "leitura": as três consultas existem, só `SELECT`, com
  `NVL(` nos extras e `NVL(TIPOCALCST`; o serviço confere `VisivelAsync` antes (404) e os textos de D17
  ("Tem itens na filial {f}, que você não acessa. Quem acessa todas as filiais pode alterar; ou cancele e grave de novo.")
  e D18 ("Tem bonificação, frete ou despesas gravados pela 9815", "Tem o produto {p} repetido na filial {f}");
  a rota no controller, com as filiais do JWT.
- [ ] **Step 2:** implemente (o `Itens` da etapa 3 serve para os itens). **Step 3:** sp62 GREEN, suíte,
  `dotnet build`. **Step 4 (parada):** entregar ao Gabriel o `SELECT` do `ImpedimentosDosItens` com o
  44266 para conferir (esperado: sem impedimento).

### Task 4: cancelar — `POST pre-pedidos/{numero}/cancelar`

**Files:** os mesmos da Task 3; Create: `api-new-kpi/Domain/Entities/ResultadoDoCancelamento.cs`.

**Interfaces:**
- Produces: `PrePedidoQueries.CancelarPrePedido` — o `UPDATE` das Global Constraints, binds
  `:pFunc`, `:pMotivo`, `:pNum`, nessa ordem; reusa `TravarCabecalho` da etapa 3.
- Produces: `IPrePedidoRepository.CancelarAsync(long numero, int matricula, string motivo, CancellationToken) : Task<ResultadoDoCancelamento?>`
  (`Tipo` `cancelado` | `mudouDePosicao` com `Posicao`; `null` = ocupado: tempo limite, ORA-01013, ORA-00060).
- Produces: `PrePedidoService.CancelarAsync(long numero, string? motivo, int matricula, IReadOnlyList<string> filiaisDoToken, bool baseGrava, CancellationToken) : Task<Result<RespostaDoCancelamentoDto>>`
  — ordem: chave (403) → motivo (400) → visível (404) → repositório (409 com a posição, ou 409 "banco ocupado").
- Produces: `CancelarPrePedidoRequest(string? Motivo)`, `RespostaDoCancelamentoDto(long CodPrePedido, string Posicao)`;
  controller `POST pre-pedidos/{numero:long}/cancelar`, chave `_baseAtual.Base.GravaPrePedido`.

- [ ] **Step 0 (parada):** avisar o Gabriel para confirmar que a API local aponta para a homologação.
- [ ] **Step 1 (RED):** sp62 bloco "cancelar": o `UPDATE` tem exatamente as 4 colunas e
  `POSICAO IN ('L', 'E')` no `WHERE`; `TravarCabecalho` antes dele; um `Commit`; contagem de linhas = 1;
  `Desfazer` em todo caminho de falha; os `catch` de 1013 e 60; o motivo vai aparado e com
  `DbType.String`; a ordem do serviço chave → motivo → visível; a lista fechada de escritas do arquivo
  inteiro = as das etapas 2, 3 e 4 (o bloco da sp58 que lista as escritas aceita os dois `UPDATE`
  novos — ajuste a sp58 com Ruling, sem afrouxar o resto).
- [ ] **Step 2:** implemente. **Step 3:** sp62, sp58, sp54 GREEN, suíte, `dotnet build`. **Step 4 (parada).**

### Task 5: gravar com `substitui`

**Files:** os mesmos da Task 3; Modify: `Domain/Entities` da gravação (`CabecalhoPrePedidoNovo`).

**Interfaces:**
- Produces: `PrePedidoQueries.SubstituirPrePedido` = `UPDATE TAB_PRE_PEDIDO_CAB SET POSICAO = 'D' WHERE CODPREPEDIDO = :pNum AND POSICAO = 'L'`.
- Produces: `GravarPrePedidoRequest` ganha `long? Substitui = null` (último parâmetro); `CabecalhoPrePedidoNovo`
  ganha `long? Substitui`; `RespostaDaGravacaoDto` ganha `long? Substituido` (omitido quando nulo).
- Produces: `IPrePedidoRepository.GravarAsync` devolve `ResultadoDaGravacao?` —
  `record ResultadoDaGravacao(string Tipo, long CodPrePedido, string Posicao, string? PosicaoDoSubstituido)`,
  `Tipo` `gravado` | `substituidoMudou`; `null` = ocupado (como hoje).
- Fluxo no repositório, com `Substitui`: dentro da transação e **antes** do `ProximoNumero`,
  `TravarCabecalho` do antigo; posição ≠ `'L'` → `Desfazer` e `substituidoMudou`. Depois da STP e da
  releitura da posição, `SubstituirPrePedido` → 1 linha, senão `Desfazer` e `InvalidOperationException`;
  então o único `Commit`.
- No serviço, antes do repositório e só com `Substitui`: visível (404); `CabecalhoAsync` com
  `CodFornec` = o do corpo (senão 400 "A alteração só grava o fornecedor do pré-pedido N.");
  `ImpedimentosDeAlterarAsync` vazio (senão 400 com o primeiro). `substituidoMudou` → 409
  "O pré-pedido N não está mais liberado ({nome da posição}); nada foi gravado."

- [ ] **Step 1 (RED):** sp62 bloco "alteração": `SubstituirPrePedido` só mexe em `POSICAO` com
  `POSICAO = 'L'`; no `GravarAsync`, `TravarCabecalho` antes de `ProximoNumero`, `SubstituirPrePedido`
  depois de `ChamarStp` e antes do `Commit`, contagem = 1; a gravação sem `Substitui` não chama nenhum
  dos dois; o serviço confere visível → fornecedor → impedimentos nessa ordem; a sp54 continua passando.
- [ ] **Step 2:** implemente; o controller e o `useGravarPrePedido` não mudam além do tipo.
  **Step 3:** sp62, sp58, sp54 GREEN, suíte, `dotnet build`. **Step 4 (parada).**

### Task 6: a página de pré-pedidos — Alterar e Cancelar

**Files:**
- Create: `client-new-kpi/hooks/usePrePedido.ts` (`GET pre-pedidos/{n}`, `enabled` com número),
  `client-new-kpi/hooks/useCancelarPrePedido.ts` (sem retry; `onSettled` invalida `["simulador-preco","pre-pedidos"]`),
  `client-new-kpi/components/simulador-preco/CancelarPrePedido.tsx`
- Modify: `client-new-kpi/app/simulador-preco/pre-pedidos/page.tsx`

**Interfaces:**
- Consumes: Task 2 (`motivoSemAlterar`, `motivoSemCancelar`, `motivoDoCancelamento`, `avisoDeCancelado`,
  `mensagemDeFalha(status, mensagem, "cancelamento")` — acrescente o modo `"cancelamento"`), Task 3 e 4.
- Produces: `CancelarPrePedido({ linha: LinhaDaLista; filiais: number; onFechar(): void; onCancelado(numero: number): void })`.

- [ ] **Step 1 (RED):** sp61 ganha `mensagemDeFalha(409, "…", "cancelamento")` e o status 0 ("não dá para
  saber se cancelou; consulte a lista de novo") .
- [ ] **Step 2:** os botões como a spec 6.1, à esquerda do Exportar: "Alterar" (link para
  `/simulador-preco?alterar=N`, desligado com `motivoSemAlterar` no `title` — os impedimentos vêm do
  `usePrePedido` do selecionado, e enquanto carregam o botão fica desligado com "Conferindo o pré-pedido…")
  e "Cancelar pré-pedido" (vermelho, `motivoSemCancelar`). O quadro: título, motivo com contador `n/200`,
  a linha da 275 só para Exportado, [Voltar] e [Cancelar pré-pedido] vermelho que só liga com motivo
  válido; trava de duplo clique com `useRef` como a exportação. Depois: o aviso de D4 num `<dialog>` com [OK].
- [ ] **Step 3:** sp61 GREEN, suíte, `tsc`, `eslint`.
- [ ] **Step 4:** no painel do navegador (Gabriel logado na homologação, chave ligada): os botões e os
  `title` nas posições L/E/C; o quadro nos dois temas; **cancelar só com o Gabriel autorizando qual
  pré-pedido** (ele escolhe). **Step 5 (parada).**

### Task 7: o simulador em modo alteração

**Files:**
- Create: `client-new-kpi/hooks/useAlteracaoDoPrePedido.ts`,
  `client-new-kpi/components/simulador-preco/FaixaDaAlteracao.tsx`,
  `client-new-kpi/components/simulador-preco/QuadroSairDaAlteracao.tsx`
- Modify: `client-new-kpi/app/simulador-preco/page.tsx`, `components/simulador-preco/Carrinho.tsx`,
  `components/simulador-preco/QuadroPrePedido.tsx`

**Interfaces:**
- Consumes: Task 2 (`montarAlteracao`, `alteracaoMudou`, `mensagemDaAlteracao`), Task 3 (`usePrePedido`), Task 5 (`substitui`).
- Produces: `useAlteracaoDoPrePedido(numero: number | null)` →
  `{ estado: "carregando" | "pronto" | "impedido"; prePedido: PrePedidoCompleto | null; motivo: string | null; carrinho: Carrinho; mudarCarrinho(f): void; naoVoltaram; mudou: boolean; marcarQuadroMexido(): void; sair(): void }`
  — o carrinho é `useState` (nunca `localStorage`).
- Produces: `Carrinho` ganha `alteracao?: { numero: number; codPlPag: number; obs: string[]; onGravada(r: RespostaDaGravacao): void; onQuadroMexido(): void }`;
  com ela, um só fornecedor, o botão diz "Gravar alteração do N" e o `QuadroPrePedido` recebe
  `inicial={{ codPlPag, obs }}` e manda `substitui: numero`.
- Produces: `QuadroSairDaAlteracao({ numero: number; tipo: "sair" | "desistir"; onContinuar(): void; onSair(): void })`.

- [ ] **Step 1 (RED):** sp61: `alteracaoMudou` depois de "Gravar" (vazio) não segura a saída; e a
  regra "na alteração, nada vai ao navegador" — um teste que lê `useAlteracaoDoPrePedido.ts` e falha se
  tiver `localStorage` ou `sessionStorage`.
- [ ] **Step 2:** a página lê `alterar` da URL (`useSearchParams`, com `Suspense`). Com número:
  - `usePrePedido`; posição ≠ `'L'`, 404 ou `impedimentosDeAlterar` → faixa "não pode ser alterado" com o
    motivo e o link para a lista; sem modo alteração.
  - pronto: aplica os filtros (`filiais` dos itens, `fornecedores: [codFornec]`, `numRegiao: null`), modo
    **Compra**, `classes: null`, `incluirForaDeLinha: true`, `codigos` = os produtos do pré-pedido, e
    percorre **todas** as páginas da consulta (`/api/simulador-preco/consulta`) até `totalPaginas`;
    monta `entrada` com `itemParaOCarrinho` e a qtd gravada; `montarAlteracao` preenche o carrinho da
    alteração e os rascunhos da grade (`qtdComprada`); `naoVoltaram` vira a faixa de aviso.
  - a simulação guardada é trocada por uma vazia (D15) e "Salvar simulação" fica desligado com
    "Na alteração, nada é salvo no navegador: grave a alteração ou desista"; o filtro de fornecedor fica travado.
  - `FaixaDaAlteracao` no topo: "Alterando o pré-pedido N · {codFornec} {fornecedor} · filial(is) …" e
    [Desistir] vermelho → `QuadroSairDaAlteracao tipo="desistir"`.
  - saída: `beforeunload` quando `mudou`; clique em link interno com `mudou` → interceptado (listener de
    `click` em captura sobre `a[href]` do mesmo site) → `QuadroSairDaAlteracao tipo="sair"`.
  - gravada: `mensagemDaAlteracao` com link `linkDaLista(novo, new Date())`, `router.replace("/simulador-preco")`,
    carrinho da alteração descartado; o carrinho normal intacto.
- [ ] **Step 3:** sp61 GREEN, suíte, `tsc`, `eslint`.
- [ ] **Step 4:** no painel do navegador: abrir `?alterar=44266` (só olhar; **gravar a alteração só com o
  Gabriel autorizando**), conferir carrinho, faixa, quadro de sair por link, Desistir, F5, carrinho normal
  intacto, dois temas. **Step 5 (parada).**

### Task 8: conferência, documentos e revisão final

**Files:**
- Create: `docs/rotinas/simulador-preco/validacao/sp63_conferir_alterado_e_cancelado.sql`
- Modify: `DIVERGENCIAS.md` (12–15), `SCHEMA_BANCO.md` (seções dos três endpoints), `CALCULADORA_RTC.md`,
  a spec (situação)

- [ ] **Step 1:** sp63 (JSON de uma célula): bloco 1, o cabeçalho de um cancelado pela web ao lado de um
  cancelado pela 9815 (colunas de cancelamento); bloco 2, o alterado (antigo `D`) e o novo (itens e `OBS4`).
- [ ] **Step 2 (parada):** o Gabriel cancela e altera na homologação, roda a sp63 e cola; anotar.
- [ ] **Step 3:** documentos; revisão final do ramo (executing-plans) e a parada final.
