# Prazo de pagamento por filial no pré-pedido — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ao gravar um pré-pedido com mais de uma filial, o comprador escolhe um plano de pagamento
por filial. Cada um vai para a `TAB_PRE_PEDIDO_PRAZO`, o cabeçalho guarda o plano da menor filial, e a
lista e a alteração leem os planos por filial.

**Architecture:** o `POST pre-pedidos` troca `codPlPag` por `prazos: [{codFilial, codPlPag}]`. O
`PrePedidoService` valida a lista, calcula o plano do cabeçalho e o `PrePedidoRepository.GravarAsync`
grava as linhas de prazo depois dos itens e antes da STP, na mesma transação. Uma consulta nova
(`PrazosDosPrePedidos`) lê os prazos dos números de uma página da lista e do pré-pedido aberto na
alteração. O SQL da lista não muda. No front, funções puras em `lib/prePedido.ts`, um seletor por
filial no `QuadroPrePedido` e a coluna de prazo da lista.

**Tech Stack:** .NET 10 + Dapper + ODP.NET 23.26; Next.js 16 + React 19 + React Query v5; testes em
node (`docs/rotinas/simulador-preco/validacao/sp*.mjs`) e SQL rodado pelo Gabriel (sp69).

**Spec:** `docs/superpowers/specs/2026-12-16-simulador-prazo-por-filial-design.md` (P1–P9).

## Global Constraints

- **Nunca** commitar, fazer merge ou rodar git que mude estado: o Gabriel commita. Os passos
  "parada" são onde o executor avisa o que mudou.
- Nunca executar SQL no Oracle: a query vai ao Gabriel, que cola o resultado. Nunca abrir
  `api-new-kpi/appsettings.Development.json`. Nunca subir a API: é o processo do Gabriel.
  `dotnet build` com `-p:OutDir=<scratchpad>/build/`.
- **Antes do primeiro código que grava (Task 2):** avisar o Gabriel, em destaque, para confirmar que
  a API local aponta para a **homologação**.
- Escrita nova **só** esta: `INSERT INTO TAB_PRE_PEDIDO_PRAZO (CODPREPEDIDO, CODFILIAL, CODPLPAG)`,
  uma vez por filial, na transação da gravação. Nenhum `UPDATE` ou `DELETE` nessa tabela (P9),
  nenhuma `PC*`, nada de DDL. As escritas das etapas 2, 3 e 4 não mudam.
- A tabela já existe na homologação (sp69, blocos 1 e 4): `CODPREPEDIDO NUMBER(12)`,
  `CODFILIAL VARCHAR2(3)`, `CODPLPAG NUMBER(4)`, todas `NOT NULL`, PK `(CODPREPEDIDO, CODFILIAL)`. A
  API conecta como EPCTI, o dono.
- Os guardas leem o `PrePedidoQueries.cs` por seções. `InserirPrazo` vai na **seção da etapa 2**
  (antes de `// ── Etapa 3`), logo depois de `InserirItem`. `PrazosDosPrePedidos`, que só lê, vai na
  **seção da etapa 4**. A constante `Lista` não muda: a sp58 a compara com o tracer.
- "Menor filial" = ordem numérica (`int.TryParse`; não numérica vai por último, em ordem de texto),
  como a ordem dos itens em `GravarAsync`. `"7"` vem antes de `"27"`.
- Filial sempre aparada (`Trim`) antes de comparar e gravar, como os itens.
- Binds posicionais do ODP.NET: os `Add` na ordem dos placeholders.
- Arquivos CRLF: editar com script node que preserve o CRLF.
- Tela: os dois temas, quadros com `<dialog>` + `showModal` **sem rolagem** (se não couber, alarga e
  põe as filiais em colunas), nada novo no navegador.
- Textos exatos (spec 6 e 7):
  - "Escolha o plano de pagamento." (lista vazia)
  - "Escolha o plano de pagamento da filial {f}."
  - "A filial {f} tem mais de um plano de pagamento."
  - "A filial {f} tem plano de pagamento mas não tem itens."
  - "Plano de pagamento com filial inválida."
  - "Plano de pagamento {p} não encontrado." (o de hoje)
  - aviso por filial: "Filial {f}: o prazo do termo ({prazos}) é diferente do plano escolhido ({codigo} - {descricao})."
- Teste: `node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/<arquivo>`.
  A suíte (`bash .superpowers/sdd/2026-12-16-simulador-prazo-por-filial/suite.sh`, copiada da etapa
  4) passa ao fim de cada tarefa, com `tsc --noEmit`, `eslint` nos arquivos mudados e `dotnet build`
  (MSB3021/3027 de exe travado não contam).

## Review Focus

1. **Pré-pedido da 9815, ou da web anterior a esta etapa, sem linhas na tabela nova:** a lista mostra
   o plano do cabeçalho como hoje, e a alteração começa todas as filiais nesse plano (P5). Testes:
   `prazosDaLinha` e `planoInicialDaFilial` com `prazos: []` (Task 4).
2. **Alteração que acrescenta uma filial que o pré-pedido antigo não tinha:** a filial nova começa no
   plano do cadastro do fornecedor, e não no do cabeçalho antigo. Teste em `planoInicialDaFilial`
   (Task 4).
3. **Plano gravado que saiu da `PCPARCELASC`:** o seletor não pode começar num plano que não está na
   lista. Cai no do fornecedor ou fica vazio, e o botão desliga. Teste em `planoInicialDaFilial`
   (Task 4).
4. **Filial repetida na lista de prazos:** a validação recusa antes de gravar. Se passasse, o
   `ORA-00001` da PK de prazo cairia no laço de nova tentativa da numeração e tentaria de novo à toa.
   O guarda confere que a validação vem antes do `_repositorio.GravarAsync` (Task 2).
5. **Filial com espaço (`"7 "`) num lado e sem espaço no outro:** a conferência itens × prazos compara
   depois do `Trim` dos dois lados. O guarda confere o `Trim` nos prazos (Task 2), e a lib apara na
   montagem (Task 4).

---

### Task 1: pré-requisitos — AGENTS e a suíte

**Files:**
- Modify: `AGENTS.md` (a exceção "Pré-pedido da pré-compra")
- Create: `.superpowers/sdd/2026-12-16-simulador-prazo-por-filial/suite.sh` (cópia da etapa 4)

- [ ] **Step 1:** na exceção da etapa 2 do AGENTS, acrescentar: **Prazo por filial (16/12/2026):**
  `INSERT` na `TAB_PRE_PEDIDO_PRAZO` (do EPCTI, criada pelo DBA), uma linha por filial, na transação
  da gravação; sem `UPDATE` nem `DELETE`. Guardas: `sp54_guarda_do_pre_pedido.mjs` e
  `sp70_prazo_por_filial.mjs`.
- [ ] **Step 2:** copiar a suíte e rodar. Esperado: `suíte: N/N arquivos OK`, o mesmo N de hoje.
- [ ] **Step 3 (parada):** avisar o Gabriel do AGENTS e pedir a confirmação da homologação antes da
  Task 2.

### Task 2: API — gravar os prazos

**Files:**
- Modify: `api-new-kpi/Application/Features/SimuladorPreco/Dtos/PrePedidoDtos.cs`
- Modify: `api-new-kpi/Domain/Entities/PrePedidoNovo.cs`, `api-new-kpi/Domain/Interfaces/IPrePedidoRepository.cs`
- Modify: `api-new-kpi/Infrastructure/Persistence/Queries/PrePedidoQueries.cs` (seção da etapa 2)
- Modify: `api-new-kpi/Infrastructure/Persistence/Repositories/PrePedidoRepository.cs`
- Modify: `api-new-kpi/Application/Features/SimuladorPreco/PrePedidoService.cs`
- Modify: `docs/rotinas/simulador-preco/validacao/sp54_guarda_do_pre_pedido.mjs`
- Create: `docs/rotinas/simulador-preco/validacao/sp70_prazo_por_filial.mjs` (seção 1, guarda da gravação)

**Interfaces:**
- Produces: `public sealed record PrazoDaFilialDto(string? CodFilial, int CodPlPag);`
  `GravarPrePedidoRequest` troca `int CodPlPag` por `IReadOnlyList<PrazoDaFilialDto>? Prazos`, na
  mesma posição (2º parâmetro). `Obs`, `Itens`, `Base` e `Substitui` não mudam.
- Produces: `public sealed record PrazoPrePedidoNovo(string CodFilial, int CodPlPag);` em `PrePedidoNovo.cs`.
- Produces: `IPrePedidoRepository.GravarAsync(CabecalhoPrePedidoNovo cabecalho, IReadOnlyList<ItemPrePedidoNovo> itens, IReadOnlyList<PrazoPrePedidoNovo> prazos, CancellationToken)`.
- Produces: `PrePedidoQueries.InserirPrazo`, com binds nesta ordem: `:pNum, :pFilial, :pPlPag`.
- Produces: `private static int PlanoDoCabecalho(IReadOnlyList<PrazoDaFilialDto> prazos)` no serviço (P3).

- [ ] **Step 1 (RED):** a sp70, seção 1, lê o código sem banco, no estilo da sp62:
  - `InserirPrazo` existe, **antes** de `// ── Etapa 3`, e é exatamente um
    `INSERT INTO TAB_PRE_PEDIDO_PRAZO (CODPREPEDIDO, CODFILIAL, CODPLPAG) VALUES (:pNum, :pFilial, :pPlPag)`;
  - nenhuma constante do arquivo tem `UPDATE`, `DELETE` ou `MERGE` em `TAB_PRE_PEDIDO_PRAZO`;
  - em `GravarAsync`, `InserirPrazo` vem depois de `InserirItem` e antes de `ChamarStp`, e confere
    `!= 1`;
  - o serviço tem o comentário `// 3b. prazos` entre `// 3. filial` e `// 4. repetidos`;
  - os prazos são aparados (`CodFilial!.Trim()` ou equivalente) antes da conferência;
  - aparecem as quatro mensagens de validação das Global Constraints;
  - `PlanoDoCabecalho` usa `int.TryParse` para ordenar;
  - o `CodPlPag` do `CabecalhoPrePedidoNovo` vem de `PlanoDoCabecalho(`;
  - `ErroDeFormato` não tem mais `pedido.CodPlPag`;
  - `PlanoExisteAsync` é chamado para cada plano distinto da lista.

  Na sp54: `PERMITIDAS` ganha `TAB_PRE_PEDIDO_PRAZO`; a contagem passa a
  `PrePedidoQueries\.Inserir(Cabecalho|Item|Prazo)` com `inserts === 3 && conferidos >= 3`.
- [ ] **Step 2:** rodar sp70 e sp54. Esperado: FALHA na sp70 (as constantes não existem) e na sp54
  (`3 inserts` esperado).
- [ ] **Step 3:** implementar.
  - `ErroDeFormato`: troca `if (pedido.CodPlPag <= 0)` pelas regras da lista: nula ou vazia; filial
    vazia ou com mais de 3 caracteres; `CodPlPag <= 0`; filial repetida.
  - `// 3b. prazos`, depois do passo 3: o conjunto de filiais dos itens (aparadas) e o dos prazos
    (aparados) têm de ser iguais. A primeira filial que falta, na ordem numérica, dá a mensagem
    "Escolha…", e a primeira que sobra dá "…não tem itens".
  - Passo 5: `PlanoExisteAsync` para cada `CodPlPag` distinto.
  - `CabecalhoPrePedidoNovo.CodPlPag = PlanoDoCabecalho(prazos)`. Os `PrazoPrePedidoNovo` seguem a
    ordem numérica das filiais.
  - No repositório: um `InserirPrazo` por prazo, depois do laço dos itens e antes da STP, com `!= 1`
    → `InvalidOperationException`, como os itens.
- [ ] **Step 4:** sp70 (seção 1) e sp54 GREEN; sp62 e sp58 continuam GREEN; `dotnet build` sem erro.
- [ ] **Step 5 (parada):** avisar o que mudou. O front ainda manda `codPlPag`, e a gravação pela tela
  fica quebrada até a Task 5. Avisar o Gabriel de que não deve testar a gravação entre a Task 2 e a 5.

### Task 3: API — ler os prazos (lista e alteração)

**Files:**
- Modify: `PrePedidoQueries.cs` (seção da etapa 4), `IPrePedidoRepository.cs`, `PrePedidoRepository.cs`,
  `PrePedidoService.cs`, `Dtos/PrePedidoDtos.cs`
- Create: `api-new-kpi/Domain/Entities/PrazoDoPrePedido.cs`
- Modify: `docs/rotinas/simulador-preco/validacao/sp70_prazo_por_filial.mjs` (seção 2)

**Interfaces:**
- Produces: `PrePedidoQueries.PrazosDosPrePedidos`. O `{0}` recebe `:num0, :num1…` por
  `string.Format`. Devolve `CODPREPEDIDO AS CodPrePedido`, `TRIM(P.CODFILIAL) AS CodFilial`,
  `P.CODPLPAG AS CodPlPag` e `PL.DESCRICAO AS Descricao` (junção externa com `PCPARCELASC`), em
  `ORDER BY P.CODPREPEDIDO, TO_NUMBER(P.CODFILIAL)`.
- Produces: `public class PrazoDoPrePedido { long CodPrePedido; string CodFilial; int CodPlPag; string? Descricao }`
  (com `init`).
- Produces: `IPrePedidoRepository.PrazosAsync(IReadOnlyList<long> numeros, CancellationToken) : Task<IReadOnlyList<PrazoDoPrePedido>>`.
  Lista vazia → `[]`, sem ir ao banco.
- Produces: `public sealed record PrazoDaFilialLidoDto(string CodFilial, int CodPlPag, string Descricao);`.
  `Descricao` = a do plano aparada + `" dias"` (como a `descPrazo` da lista); sem plano na
  `PCPARCELASC` → `""`.
- Produces: `LinhaDaListaDto` e `PrePedidoCompletoDto` ganham, **no fim**,
  `IReadOnlyList<PrazoDaFilialLidoDto> Prazos`. Pré-pedido sem linhas → `[]`: quem lê usa o
  `CodPlPag` do cabeçalho (P5).

- [ ] **Step 1 (RED):** a sp70, seção 2:
  - `PrazosDosPrePedidos` existe depois de `// ── Etapa 4`, só lê, tem `{0}` e
    `TAB_PRE_PEDIDO_PRAZO`;
  - `ListaAsync` do serviço chama `PrazosAsync` uma vez por página (fora de laço);
  - `ObterAsync` chama `PrazosAsync`;
  - `PrazosAsync` devolve `[]` sem abrir conexão quando a lista está vazia;
  - a constante `Lista` continua igual. A sp58 já confere isso e tem de continuar GREEN.
- [ ] **Step 2:** sp70 FALHA na seção 2.
- [ ] **Step 3:** implementar. Na lista, os prazos de cada linha são as linhas dela no resultado,
  na ordem da consulta.
- [ ] **Step 4:** sp70, sp58 e sp62 GREEN; `dotnet build`.
- [ ] **Step 5 (parada).**

### Task 4: front — tipos e funções puras

**Files:**
- Modify: `client-new-kpi/types/pre-pedido.ts`, `client-new-kpi/lib/prePedido.ts`
- Modify: `docs/rotinas/simulador-preco/validacao/sp51_pre_pedido.mjs` (a nova assinatura de `pedidoDeGravacao`)
- Modify: `docs/rotinas/simulador-preco/validacao/sp70_prazo_por_filial.mjs` (seção 3)

**Interfaces:**
- Produces (types):
  - `PrazoDaFilial { codFilial: string; codPlPag: number }` e
    `PrazoDaFilialLido extends PrazoDaFilial { descricao: string }`;
  - `PedidoDeGravacao` troca `codPlPag` por `prazos: PrazoDaFilial[]`;
  - `LinhaDaLista` e `PrePedidoCompleto` ganham `prazos: PrazoDaFilialLido[]`.
- Produces (`lib/prePedido.ts`):
  - `FornecedorDoCarrinho` ganha `filiais: { codFilial: string; prazos: string[] }[]` (ordem
    numérica; os prazos escritos nos termos daquela filial, sem repetir e sem vazios). `prazos`
    continua.
  - `filiaisEmOrdem(codigos: Iterable<string>): string[]`: aparadas, sem repetir, numéricas
    crescentes, as não numéricas no fim em ordem de texto.
  - `pedidoDeGravacao(base: string, itens: ItemDoCarrinho[], codFornec: number, prazos: PrazoDaFilial[], obs: string[]): PedidoDeGravacao`.
  - `avisosDePrazo(filiais: { codFilial: string; prazos: string[] }[], planoDaFilial: (codFilial: string) => PlanoDePagamento | undefined): string[]`.
    Com uma filial, devolve o `avisoDePrazo` de hoje, com o mesmo texto (P6). Com duas ou mais,
    devolve um aviso por filial que não bate, no texto das Global Constraints.
  - `planoInicialDaFilial(codFilial: string, alteracao: { codPlPag: number; prazos: PrazoDaFilial[] } | undefined, codParcelaDoFornecedor: number | null, planos: PlanoDePagamento[]): number | null`.
    Ordem:
    1. o prazo gravado daquela filial;
    2. se a alteração não tem nenhuma linha de prazo (P5), o `codPlPag` do cabeçalho;
    3. o do fornecedor;
    4. `null`.

    Cada candidato só vale se estiver em `planos`.
  - `prazosDaLinha(l: LinhaDaLista): { plano: string; prazo: string; titulo: string | null }`.
    - Até 1 prazo: `{ plano: String(l.codPlPag), prazo: l.prazo, titulo: null }`, como hoje.
    - 2 ou mais: `plano` = `"7: 156 · 27: 91"`, `prazo` = `"por filial"`, `titulo` = uma linha por
      filial, `"Filial 7: 156 - 28/35/42 dias"`, unidas por `"\n"`.

- [ ] **Step 1 (RED):** a sp70, seção 3, com estes valores:
  - `filiaisEmOrdem(["27", "7 ", "7", "A"])` → `["7", "27", "A"]`.
  - `pedidoDeGravacao(..., [{codFilial:"7",codPlPag:156},{codFilial:"27",codPlPag:91}], ...)`: o
    corpo tem `prazos` igual a essa lista e **não** tem `codPlPag`.
  - `avisosDePrazo([{codFilial:"7",prazos:["28/35/42"]}], () => ({codigo:156,descricao:"28/35/42 DIAS"}))` → `[]`.
  - Uma filial que não bate → `[` o texto de hoje do `avisoDePrazo` `]`.
  - Filiais 7 (bate) e 27 (`["45 dias"]` contra `{codigo:91, descricao:"30"}`) →
    `["Filial 27: o prazo do termo (45 dias) é diferente do plano escolhido (91 - 30)."]`.
  - `planoInicialDaFilial`, com `planos` = 156, 91, 5:
    - `("27", {codPlPag:156, prazos:[{codFilial:"7",codPlPag:156},{codFilial:"27",codPlPag:91}]}, 5, planos)` → `91`;
    - `("27", {codPlPag:156, prazos:[]}, 5, planos)` → `156` (P5, Review Focus 1);
    - `("12", {codPlPag:156, prazos:[{codFilial:"7",codPlPag:156}]}, 5, planos)` → `5` (filial nova
      na alteração, Review Focus 2);
    - `("7", {codPlPag:999, prazos:[{codFilial:"7",codPlPag:999}]}, 5, planos)` → `5` (plano fora da
      lista, Review Focus 3);
    - `("7", undefined, null, planos)` → `null`.
  - `prazosDaLinha` com `prazos: []` → `{ plano:"156", prazo:"28/35/42 dias", titulo:null }`.
  - `prazosDaLinha` com duas filiais → `plano` `"7: 156 · 27: 91"`, `prazo` `"por filial"` e o
    `titulo` de duas linhas.
  - `fornecedoresDoCarrinho`: os itens nas filiais 27 e 7, com prazos diferentes nos termos →
    `filiais` = `[{codFilial:"7",...},{codFilial:"27",...}]`, cada uma com o prazo do seu termo.

  Na sp51 (linha 70): o cabeçalho do pedido confere `prazos` em vez de `codPlPag`.
- [ ] **Step 2:** sp70 e sp51 FALHAM.
- [ ] **Step 3:** implementar. `avisoDePrazo` e `diasDoPrazo` continuam e são reaproveitados.
- [ ] **Step 4:** sp70, sp51 e a suíte GREEN; `tsc --noEmit`. O `tsc` aponta os usos antigos de
  `codPlPag` no `QuadroPrePedido`: eles são da Task 5 e podem ficar quebrados até lá, mas só esses.
- [ ] **Step 5 (parada).**

### Task 5: front — o quadro, a alteração e a lista

**Files:**
- Modify: `client-new-kpi/components/simulador-preco/QuadroPrePedido.tsx`
- Modify: `client-new-kpi/components/simulador-preco/Carrinho.tsx` (o tipo da prop `alteracao` ganha `prazos`)
- Modify: `client-new-kpi/app/simulador-preco/page.tsx` (passa `alteracao.prePedido.prazos`)
- Modify: `client-new-kpi/components/simulador-preco/ListaDePrePedidos.tsx`

**Interfaces:**
- Consumes: as funções da Task 4. `alteracao` passa a ser
  `{ numero; codFornec; codPlPag; prazos: PrazoDaFilial[]; obs; onQuadroMexido; onGravada }`.

- [ ] **Step 1:** no `QuadroPrePedido`:
  - a escolha passa a ser por filial (`Record<string, number | null>`), e o valor inicial de cada
    filial vem de `planoInicialDaFilial`;
  - com uma filial, o mesmo `<select>` e os mesmos textos de hoje;
  - com duas ou mais, uma linha por filial (spec 7.1): `Filial 7  [select]  Prazo no termo: …`;
  - avisos de `avisosDePrazo`;
  - o botão de gravar só liga com todas as filiais escolhidas;
  - mudar qualquer seletor chama `onMexido`, como hoje;
  - quadro sem rolagem: com mais de 4 filiais, as linhas vão para 2 colunas.
- [ ] **Step 2:** na `ListaDePrePedidos`, as células de plano e prazo usam `prazosDaLinha`, e o
  `titulo` vai no `title` da célula de prazo.
- [ ] **Step 3:** `tsc --noEmit` sem erro; `eslint` nos quatro arquivos; a suíte GREEN.
- [ ] **Step 4 (parada, tela e homologação — o Gabriel conduz, com a API dele na homologação):**
  1. Gravar um pré-pedido de uma filial: a tela é igual à de hoje, e a sp69 bloco 3 mostra 1 linha,
     igual ao cabeçalho.
  2. Gravar um de duas filiais (7 e 27) com planos diferentes: a sp69 bloco 3 mostra 2 linhas,
     `plano_cabecalho` = o da 7 e `filiais_sem_prazo` = 0.
  3. Ver os dois na lista: 1 filial como hoje; 2 filiais com `"7: … · 27: …"` e o `title`.
  4. Alterar o de duas filiais: cada seletor começa no plano gravado. Gravar a alteração e ver as
     linhas do novo na sp69.
  5. Abrir na lista um pré-pedido antigo, da 9815: o prazo aparece como hoje.
  6. Conferir os dois temas.

  Anotar o resultado no RESULTADOS da sp69.

### Task 6: documentação

**Files:**
- Modify: `docs/rotinas/simulador-preco/SCHEMA_BANCO.md` (a tabela nova no quadro de escrita da
  pré-compra e na estrutura medida, com a sp69)
- Modify: `docs/rotinas/simulador-preco/DIVERGENCIAS.md` (entrada nova: plano por filial; a 9815 lê
  só o do cabeçalho, que é o da menor filial)
- Modify: `docs/superpowers/specs/2026-12-16-simulador-prazo-por-filial-design.md` (situação:
  implementada, com a data e o que foi conferido)

- [ ] **Step 1:** escrever as três mudanças.
- [ ] **Step 2:** a suíte GREEN uma última vez.
- [ ] **Step 3 (parada final):** listar os arquivos mudados para o Gabriel commitar.
