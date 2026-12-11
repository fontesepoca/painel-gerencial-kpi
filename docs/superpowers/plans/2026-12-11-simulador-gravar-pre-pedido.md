# Gravar o pré-pedido (etapa 2 da pré-compra) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o botão "Gravar pré-pedido" no carrinho grava, por fornecedor, o cabeçalho e os itens em
`TAB_PRE_PEDIDO_CAB/ITEM`, depois de a API refazer e conferir a conta. O pré-pedido fica em `'L'`.

**Architecture:** o front monta o pedido a partir do carrinho (`lib/prePedido.ts`). A API
(`PrePedidoService`) valida, refaz a conta em SQL com o `PCEST` de hoje, compara e grava numa
transação só (`PrePedidoRepository`), com o número por `max+1` e nova tentativa no `ORA-00001`.
Uma chave por base (`GravaPrePedido`) desliga tudo fora da homologação.

**Tech Stack:** .NET 10 + Dapper + ODP.NET 23.26; Next.js 16 + React 19 + React Query v5;
testes em node (`docs/rotinas/simulador-preco/validacao/sp*.mjs`) e em SQL rodado pelo Gabriel.

**Spec:** `docs/superpowers/specs/2026-12-11-simulador-gravar-pre-pedido-design.md` (decisões D1–D19).

## Global Constraints

- **Nunca** commitar, nunca fazer merge, nunca rodar git: o Gabriel commita. Os passos "Commit"
  deste plano são **pontos de parada** em que o executor avisa o Gabriel do que mudou.
- Nunca executar SQL no Oracle: a query vai ao Gabriel, que cola o resultado. Nunca abrir
  `api-new-kpi/appsettings.Development.json`.
- Escrita no banco **só** em `TAB_PRE_PEDIDO_CAB`, `TAB_PRE_PEDIDO_ITEM` e a chamada da
  `STP_VALIDA_CAB_PEDIDO_COMPRA`. Nenhuma escrita em `PC*` nesta etapa (a `PCSUGESTAOCOMPRAC/I` é da
  etapa 3). Nada de DDL.
- A gravação roda só na homologação. `GravaPrePedido` é `false` no `appsettings.json` versionado.
- Arquivos CRLF: editar com script node que preserve o CRLF (o `sed -i` do Git Bash tira o CR).
- Tela: os dois temas, quadro sem rolagem, nenhum dado novo guardado no navegador.
- Conta com 6 casas, decimal exato (`lib/decimalExato` no front; `NUMBER` do Oracle na API).
- Teste: `node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/<arquivo>`.
  A suíte inteira passa ao fim de cada tarefa, com o `sp5` e o `sp15` (estes levam os dois
  caminhos de SQL como argumentos).
- Mudança registrada no `docs/rotinas/simulador-preco/CALCULADORA_RTC.md`.

## Review Focus

1. Duplo clique, ou a rede caindo depois do `COMMIT` e o comprador tentando de novo: dois
   pré-pedidos iguais. Esperado: o botão desliga ao enviar (Task 7). O reenvio depois de um erro de
   rede fica como risco anotado, sem chave de idempotência, porque a tabela não tem coluna para ela.
2. Filial fora do JWT, ou fornecedor do produto diferente do fornecedor do pré-pedido: recusado
   antes de abrir a transação (Task 6, testes no `sp54`).
3. NET digitado igual ao do SQL: o item tem de ir como **não digitado** (`netDigitado` vem de
   `compraDaLinha`), senão a API acusa diferença (Task 2, `sp51`).
4. Um `ORA-00001` atrás do outro (três pessoas gravando ao mesmo tempo): no máximo 3 tentativas,
   depois a mensagem "tente de novo" sem nada gravado (Task 6, `sp54` confere o laço e o `ROLLBACK`).
5. Carrinho com termos de prazos diferentes no mesmo fornecedor: o quadro mostra todos os prazos e
   avisa, sem bloquear (Task 7, `sp51`).

---

### Task 1: D19 — o IPI do NET digitado é sobre o NET

**Files:**
- Modify: `client-new-kpi/lib/simuladorPreco.ts` (`calcular`, linha ~114)
- Modify: `client-new-kpi/lib/carrinhoDaTela.ts:61`, `client-new-kpi/components/simulador-preco/TabelaSimulador.tsx:745`, `client-new-kpi/components/simulador-preco/QuadroSimulacao.tsx:241`
- Test: `docs/rotinas/simulador-preco/validacao/sp49_st_de_entrada.mjs`

**Interfaces:**
- Produces: `calcular(preco: number, pc: PercentuaisDaLinha, st: number, baseIpi?: number): LinhaCalculada`.
  Sem `baseIpi`, a base é o `preco`, como hoje.

- [ ] **Step 1: Teste (RED) no sp49**

```js
// 64951 F7, pré-pedido 44608 (sp50 bloco 6): NET 18 digitado, IPI 5% → VLIPI 0,9 (sobre o NET)
const c = calcular(18 + 2.9835, { ...PC_SEM_NADA, percIpi: 5 }, 0, 18);
eq(c.vlIpi, 0.9, "D19: IPI do NET digitado = NET × 5%");
eq(calcular(10, { ...PC_SEM_NADA, percIpi: 5 }, 0).vlIpi, 0.5, "sem baseIpi: sobre o preço, como antes");
// a linha do carrinho: NET digitado com IPI usa o NET como base (pedidoDaLinha exige qtd. negociada)
const p = { ...p65120, percIpi: 5 };
eq(pedidoDaLinha(p, { preco: "3", precoNet: true, qtdComprada: "10" })?.linha.vlIpi, 0.15, "carrinhoDaTela: base do IPI = NET 3");
```

(`PC_SEM_NADA` = percentuais zerados; `p65120` já existe no sp49; importe `calcular` e `pedidoDaLinha`. Confira no `AjusteDaLinha` o nome e o tipo do campo da qtd. negociada antes de escrever o teste.)

- [ ] **Step 2:** rode o sp49. Esperado: FAIL nas três conferências novas.
- [ ] **Step 3:** implemente `baseIpi` no `calcular` (`ipiCru = P_base × percIpi`; só o IPI muda de
  base: ICMS, PIS, COFINS e frete continuam sobre `preco`). Nos três pontos de chamada, passe
  `compra.netDigitado ? compra.net : undefined`, com `compra = compraDaLinha(p, ajuste)` (no quadro,
  o `compra` que já existe).
- [ ] **Step 4:** a suíte inteira passa, mais `npx tsc --noEmit -p .` e `npx eslint` nos arquivos
  tocados (em `client-new-kpi/`).
- [ ] **Step 5 (parada):** a regra no `CALCULADORA_RTC.md` (seção da etapa 1, "Correção D19") e aviso
  ao Gabriel: muda o preço de venda do item com NET digitado **e** IPI. A conta da Reforma
  (`precoReforma.ts`, `precoMedio × (1 + IPI + frete)`) **não** muda nesta tarefa; fica anotada
  como pendência.

### Task 2: o carrinho guarda se o NET foi digitado; `lib/prePedido.ts`

**Files:**
- Modify: `client-new-kpi/lib/carrinho.ts` (`ItemDoCarrinho`, `EntradaDoItem`, `congelarItem`, `CAMPOS_*`)
- Modify: `client-new-kpi/lib/carrinhoDaTela.ts` (passa `compra.netDigitado`)
- Create: `client-new-kpi/lib/prePedido.ts`, `client-new-kpi/types/pre-pedido.ts`
- Create: `docs/rotinas/simulador-preco/validacao/casos_da_conta_pre_pedido.json`
- Test: `docs/rotinas/simulador-preco/validacao/sp51_pre_pedido.mjs`

**Interfaces:**
- Produces: `ItemDoCarrinho.netDigitado?: boolean` (opcional: item antigo lê como falso, D18).
- Produces, em `types/pre-pedido.ts`:
  - `ItemDoPrePedido { codProd: number; codFilial: string; qtd: number; netDigitado: number | null; percIpi: number; esperado: { custo: number; net: number; stEntrada: number; vlIpi: number } }`;
  - `PedidoDeGravacao { codFornec: number; codPlPag: number; obs: string[]; itens: ItemDoPrePedido[] }`;
  - `RespostaDaGravacao` = `{ tipo: "gravado"; codPrePedido: number; posicao: string } | { tipo: "mudou"; diferencas: DiferencaDoItem[] } | { tipo: "repetido"; repetidos: { codProd: number; codFilial: string }[] }`;
  - `DiferencaDoItem { codProd; codFilial; campo: "custo" | "net" | "stEntrada" | "vlIpi"; carrinho: number; hoje: number }`.
- Produces, em `lib/prePedido.ts`:
  - `fornecedoresDoCarrinho(c: Carrinho): { codFornec: number; fornecedor: string; itens: ItemDoCarrinho[]; prazos: string[] }[]`, sem os produtos novos (`codFornec` nulo);
  - `repetidos(itens: ItemDoCarrinho[]): ItemDoCarrinho[][]`, agrupando por `codProd` + `codFilial`;
  - `motivoDeBloqueio(itens: ItemDoCarrinho[]): string | null`, que dá o produto novo e os repetidos;
  - `pedidoDeGravacao(itens: ItemDoCarrinho[], codFornec: number, codPlPag: number, obs: string[]): PedidoDeGravacao`, com `esperado` = `custoCompra`, `custoSemSt`, `vlStEntrada`, `vlIpi` e `netDigitado` = `custoSemSt` quando `netDigitado`, senão `null`;
  - `semOFornecedor(c: Carrinho, codFornec: number): Carrinho`, que tira os itens e as `condicoes` dos termos do fornecedor (como `removerTermo`, para todos os termos dele).

- [ ] **Step 1:** escreva `casos_da_conta_pre_pedido.json` com três casos, cada um com a entrada
  (`vlUltPCompra`, `iva`, `int`, `ext`, `percIpi`, `netDigitado`) e a saída esperada
  (`custo`, `net`, `stEntrada`, `vlIpi`, `vlst4`):
  - 65120 F25 não digitado: 4,420719 · 58,72/25/12 · IPI 0. Dá ST 1,223655 e NET 3,197064.
  - 66632 F7 não digitado: 22,37384 · 0/0/0. Dá ST 0 e NET 22,37384.
  - Um NET digitado com IPI: N 18, IPI 5, 58,72/25/12.
  A saída é calculada pelo `stEntrada.ts`, e o teste a confere.
- [ ] **Step 2 (RED):** sp51 com as conferências:
  - **os casos do JSON:** cada um, pelo `compraDaLinha` mais o `calcular` com `baseIpi`, bate com a saída;
  - **`netDigitado`:** NET digitado igual ao do SQL gera `netDigitado: null` no pedido; NET diferente gera o número;
  - **`repetidos`:** o mesmo produto e filial em regiões diferentes forma 1 grupo de 2;
  - **`motivoDeBloqueio`:** com produto novo, cita "produto novo"; com repetidos, cita "repetido";
  - **`semOFornecedor`:** tira os itens e as condições do fornecedor 234 e mantém as do 902;
  - **`fornecedoresDoCarrinho`:** junta duas filiais do mesmo fornecedor e lista os dois prazos;
  - **`pedidoDeGravacao`:** quantidade = `qtdComprada` (a bonificada não entra, D4) e `obs` vazias saem como `""`.
- [ ] **Step 3:** implemente. Rode o sp51 (GREEN), a suíte, o `tsc` e o `eslint`.
- [ ] **Step 4 (parada):** aviso ao Gabriel.

### Task 3: as queries de conferência para o Gabriel (sp52) e o guarda (sp54)

**Files:**
- Create: `docs/rotinas/simulador-preco/validacao/sp52_conta_e_stp.sql`
- Create: `api-new-kpi/Infrastructure/Persistence/Queries/PrePedidoQueries.cs` (só a `ContaDoItem` nesta tarefa)
- Create: `docs/rotinas/simulador-preco/validacao/sp54_guarda_do_pre_pedido.mjs`

**Interfaces:**
- Produces: `PrePedidoQueries.ContaDoItem`, que recebe os binds posicionais `:pNet, :pIpi, :pProd, :pFilial`
  e devolve `VLULTPCOMPRA, PERCIVA, PERCALIQINT, PERCALIQEXT, CUSTO, NET, STENTRADA, VLST4, VLIPI, CODFORNEC_PRODUTO`.
  A conta é a da spec 7.2, com `ROUND(…, 6)`. O caminho sai de `:pNet IS NULL`. `VLST4 = ROUND(ST, 4)`.

- [ ] **Step 1:** `sp52_conta_e_stp.sql`, com quatro blocos, todos SELECT e em JSON de uma célula
  (como a sp50):
  1. `USER_ARGUMENTS` da `STP_VALIDA_CAB_PEDIDO_COMPRA`.
  2. As linhas do `USER_SOURCE` da STP com `COMMIT`, `ROLLBACK` ou `AUTONOMOUS_TRANSACTION`, com a marca de comentado ou não.
  3. Colunas da `PCPARCELASC`.
  4. A expressão da conta (o mesmo texto da `ContaDoItem`, com os binds trocados por literais) aplicada aos três casos do JSON, via `DUAL`.
- [ ] **Step 2 (RED):** o sp54 confere três coisas:
  - **a mesma conta:** a expressão da conta em `PrePedidoQueries.cs` é a mesma do bloco 4 da sp52, depois de normalizar espaços e binds e literais;
  - **só as tabelas permitidas:** nenhum `INSERT`, `UPDATE`, `DELETE` ou `MERGE` em `PrePedidoQueries.cs` toca tabela fora de `TAB_PRE_PEDIDO_CAB` e `TAB_PRE_PEDIDO_ITEM`;
  - **sem DDL:** nenhum `CREATE`, `ALTER`, `DROP` ou `TRUNCATE`.
  Rode o sp54. Esperado: FAIL (o arquivo de queries não existe).
- [ ] **Step 3:** crie `PrePedidoQueries.cs` com a `ContaDoItem`. Rode o sp54 (GREEN) e o `dotnet build` (só o MSB3021 é aceitável, quando a API está rodando).
- [ ] **Step 4 (parada, BLOQUEANTE):** entregue a sp52 ao Gabriel. **Não comece a Task 6 sem** os
  três itens:
  - o resultado da sp52: se o bloco 2 achar `COMMIT` ativo ou `AUTONOMOUS_TRANSACTION`, pare e devolva a spec ao Gabriel; se o bloco 4 não bater com o JSON, corrija a expressão;
  - a confirmação de que a API aponta para a homologação;
  - a exceção das `TAB_PRE_PEDIDO_*` no AGENTS.md, numa branch da `main` feita por ele.

### Task 4: a chave `GravaPrePedido` por base

**Files:**
- Modify: `api-new-kpi/Application/Common/Bases/OpcaoDeBase.cs`, `api-new-kpi/Domain/Entities/BaseConfigurada.cs`, `api-new-kpi/Application/Common/Bases/RegistroDeBases.cs`, `api-new-kpi/Application/Common/Bases/BaseDto.cs`
- Modify: `api-new-kpi/appsettings.json` (as duas bases: `"GravaPrePedido": false`, e o comentário `//_bases` explica)
- Modify: o tipo da sessão no front (`client-new-kpi/types/`, onde o `BaseDto` é espelhado) e quem o lê (`hooks/useSessao.ts`)
- Test: `sp54` ganha a conferência de que o `appsettings.json` tem `GravaPrePedido: false` nas duas bases

**Interfaces:**
- Produces: `BaseConfigurada.GravaPrePedido: bool`; `BaseDto(string Id, string Rotulo, bool GravaPrePedido)`;
  no front, `sessao.base.gravaPrePedido: boolean`.

- [ ] **Step 1 (RED):** sp54 com a conferência do `appsettings.json`. Rode: FAIL.
- [ ] **Step 2:** implemente, no molde do `PreferenciasNoBanco`. Rode o sp54, o `dotnet build` e o `tsc`.
- [ ] **Step 3 (parada):** avise o Gabriel para pôr `"Bases": { "Epoca": { "GravaPrePedido": true } }`
  no `appsettings.Development.json` dele (só a chave, sem tocar na conexão) e reiniciar a API.

### Task 5: `GET /api/simulador-preco/planos-de-pagamento`

**Files:**
- Modify: `PrePedidoQueries.cs` (`PlanosDePagamento`, `PlanoDoFornecedor`), `Domain/Interfaces/IPrePedidoRepository.cs` (novo), `Infrastructure/Persistence/Repositories/PrePedidoRepository.cs` (novo), `Application/Features/SimuladorPreco/PrePedidoService.cs` (novo), `Application/Features/SimuladorPreco/Dtos/PrePedidoDtos.cs` (novo), `SimuladorPrecoModule.cs` (registro), `Controllers/SimuladorPrecoController.cs`
- Create: `client-new-kpi/hooks/usePlanosDePagamento.ts`

**Interfaces:**
- Produces: `PlanosDePagamentoDto(IReadOnlyList<PlanoDto> Planos, int? CodParcelaDoFornecedor)`;
  `PlanoDto(int Codigo, string Descricao)`; `GET …/planos-de-pagamento?fornecedor=N`, com a mesma
  porta do `Partes` (`PodeAbrir`, matrícula no JWT).
- As colunas e o filtro da lista saem da sp52 bloco 3. Sem filtro conhecido da 9815, vem a lista
  inteira, ordenada por código, e isso fica anotado no `SCHEMA_BANCO.md`.

- [ ] **Step 1:** implemente. O teste é o `dotnet build` e uma chamada pelo Scalar, que o Gabriel faz ou o executor faz no painel do navegador, com o Gabriel logado.
  Esperado: a lista e o `CodParcelaDoFornecedor` 156 para o fornecedor 234 (sp45).
- [ ] **Step 2 (parada).**

### Task 6: `POST /api/simulador-preco/pre-pedidos` — conferir e gravar

> ⚠ **Antes de começar:** avisar o Gabriel, em destaque, que esta é a tarefa que grava. Ela só
> começa com os três itens da parada da Task 3.

**Files:**
- Modify: `PrePedidoQueries.cs`, que ganha:
  - `ProximoNumero`: `SELECT NVL(MAX(CODPREPEDIDO),0)+1 FROM TAB_PRE_PEDIDO_CAB`;
  - `InserirCabecalho` e `InserirItem`, com as colunas da spec 7.3;
  - `ChamarStp`, com a assinatura da sp52;
  - `PosicaoDoCabecalho`.
- Modify: `IPrePedidoRepository`, `PrePedidoRepository`, `PrePedidoService`, `PrePedidoDtos`, o controller.
- Test: o sp54 ganha as conferências da gravação.

**Interfaces:**
- Consumes: `ContaDoItem` (Task 3) e `BaseConfigurada.GravaPrePedido` (Task 4).
- Produces: `GravarPrePedidoRequest` (o corpo da spec 7.2) e `RespostaDaGravacaoDto` (o mesmo
  formato da `RespostaDaGravacao` da Task 2, com `tipo`). As respostas:
  - 200 `gravado`;
  - 409 `mudou` ou `repetido`;
  - 400 para formato inválido;
  - 403 para base desligada ou filial fora do JWT;
  - 500 com mensagem genérica.
- Produces: `IPrePedidoRepository.GravarAsync(CabecalhoNovo cab, IReadOnlyList<ItemNovo> itens, CancellationToken ct): Task<(long CodPrePedido, string Posicao)>`.

- [ ] **Step 1 (RED):** o sp54 confere no código-fonte:
  - **a transação:** `GravarAsync` abre transação (`BeginTransaction`), tem um só `Commit` e faz `Rollback` no `catch`;
  - **as linhas gravadas:** confere `== 1` no retorno de cada `ExecuteAsync` de `INSERT`;
  - **o `ORA-00001`:** trata `OracleException` com `Number == 1`, num laço de no máximo 3;
  - **as validações:** o serviço chama as validações na ordem da spec 7.2 (chave → formato → filial → repetidos → cadastro → conta) antes de `GravarAsync`;
  - **o texto da `OBS4`:** é `Simulador web :: Pré-Pedido Nro. {n}`;
  - **as colunas fixas:** `TIPOCALCST 'N'`, `PRFINAL = PRCOMPRA`, `QT_SUGERIDA` nula.
- [ ] **Step 2:** implemente.
  - **A conta:** a do serviço é a `ContaDoItem`, por item; com muitos itens, um `SELECT` por item serve, que o limite real é de centenas.
  - **A comparação:** compara os quatro campos com 6 casas, sem tolerância.
  - **A gravação:** o `PRCOMPRA` é `CUSTO + VLIPI` e o `VLST` é o `VLST4`.
  - **O log:** número, fornecedor, matrícula e o erro, nunca a string de conexão.
- [ ] **Step 3:** sp54 GREEN, suíte, `dotnet build`.
- [ ] **Step 4 (parada).**

### Task 7: a tela — botão, quadro e respostas

**Files:**
- Create: `client-new-kpi/hooks/useGravarPrePedido.ts` (`useMutation` sobre o `apiClient`), `client-new-kpi/components/simulador-preco/QuadroPrePedido.tsx`
- Modify: `client-new-kpi/components/simulador-preco/Carrinho.tsx` (um botão por fornecedor, com `fornecedoresDoCarrinho`)
- Test: `sp51` ganha a conferência dos textos do quadro que a lógica decide

**Interfaces:**
- Consumes: `fornecedoresDoCarrinho`, `motivoDeBloqueio`, `pedidoDeGravacao`, `semOFornecedor` (Task 2); `usePlanosDePagamento` (Task 5); `sessao.base.gravaPrePedido` (Task 4).
- Produces, em `lib/prePedido.ts`:
  - `avisoDePrazo(prazos: string[], plano: PlanoDto | undefined): string | null` (Review Focus 5);
  - `rotuloDoBotao(base: { rotulo: string }): string`, que dá "Gravar pré-pedido · Época Distribuição".

- [ ] **Step 1 (RED):** sp51:
  - `avisoDePrazo(["28/35/42", "30"], { codigo: 156, descricao: "28/35/42 DIAS" })` cita os dois prazos;
  - com um prazo igual à descrição do plano, devolve `null`;
  - `rotuloDoBotao` dá o rótulo esperado.
- [ ] **Step 2:** implemente a lógica, o quadro (spec seção 6, desenho incluso) e o botão.
  - **Botão:** fica desligado com a dica quando `!gravaPrePedido`, quando há `motivoDeBloqueio` ou durante o envio.
  - **Gravou:** aplica `semOFornecedor` e mostra o número.
  - **`mudou` e `repetido`:** listam no próprio quadro, sem rolagem.
  - **`gravado` com `posicao = 'A'`:** "Pré-pedido N gravado em análise; liberar exige o controle 30" (spec 6).
- [ ] **Step 3:** suíte, `tsc` e `eslint`.
- [ ] **Step 4:** no painel do navegador, com o Gabriel logado na homologação:
  - abrir o quadro do fornecedor 234, nos dois temas;
  - conferir a lista de planos com o 156 marcado.
  **A gravação de teste é do Gabriel:** ele clica em Gravar.
- [ ] **Step 5 (parada).**

### Task 8: conferir o gravado e documentar

**Files:**
- Create: `docs/rotinas/simulador-preco/validacao/sp53_pre_pedido_gravado.sql`
- Modify: `docs/rotinas/simulador-preco/DIVERGENCIAS.md` (2 a 7 da spec, seção 9), `docs/rotinas/simulador-preco/SCHEMA_BANCO.md` (resultados da sp50 e "implementado"), `docs/rotinas/simulador-preco/CALCULADORA_RTC.md`, o spec (situação)

- [ ] **Step 1:** sp53, em JSON de uma célula, coloca lado a lado o cabeçalho e os itens do
  pré-pedido gravado pela web (número como bind) e os do 44263 da 9815, quando o produto for o
  mesmo (66632 F7). Depois de o Gabriel gravar o teste da Task 7, ele roda a sp53 e cola o resultado.
- [ ] **Step 2:** confira com o Gabriel:
  - as colunas da spec 7.3;
  - o `PRNET` (igual à 9815 a menos da divergência 1);
  - `OBS4`, `NROITEM` a partir de 1 e `QT_SUGERIDA` nula.
- [ ] **Step 3:** escreva as divergências 2 a 7 e atualize o `SCHEMA_BANCO` e o `CALCULADORA_RTC`.
- [ ] **Step 4:** revisão final do ramo (executing-plans) e a parada final.
