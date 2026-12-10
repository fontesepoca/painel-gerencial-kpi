# Custo NET sem ST e ST de entrada (etapa 1 da pré-compra) — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o custo digitado no simulador passa a valer como NET sem ST, e grade, quadro, carrinho e termo mostram o ST de entrada calculado como a 9815.

**Architecture:** a consulta da API traz do `PCEST E` que ela já lê o IVA e as duas alíquotas da última entrada (gestor, 10/12/2026). No front, uma função pura (`lib/stEntrada.ts`) decide o custo da conta, o NET e o ST de entrada de cada linha; o `precoEfetivo` passa a usá-la, e com isso todas as telas que já chamam `calcular(precoEfetivo(...))` herdam a regra sem mudar. Produto não editado continua com o mesmo custo de hoje (opção A).

**Tech Stack:** .NET 10 + Dapper (API), Next.js 16 + TypeScript strict (front), testes em `.mjs` com `node --experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-12-10-simulador-custo-net-e-st-entrada-design.md`

## Global Constraints

- Nunca commitar (regra do Gabriel). Os passos de "commit" viram: **rodar a suíte e registrar no `docs/rotinas/simulador-preco/CALCULADORA_RTC.md`** (seção nova "Custo NET sem ST e ST de entrada (10/12/2026)").
- Não rodar build, testes, dotnet, git ou npx sem permissão do Gabriel: cada passo "Run" é **pedido ao Gabriel**, e o executor trabalha com a saída que ele colar.
- Nada no navegador além do que já existe (carrinho e simulações seguem onde estão). Nenhuma biblioteca nova.
- Todo efeito visual nos dois temas. Arquivos CRLF: editar com Edit/Write, sem Prettier.
- Contas em decimal exato (`lib/decimal` já usado por `simuladorPreco.ts`: `de`, `somar`, `subtrair`, `multiplicar`, `porCento`, `arredondar`) e `CASAS_DO_CALCULO = 6`.
- Nulo vale zero (`NVL`), como no resto da consulta.
- **Textos fixados pela spec:** colunas "NET (sem ST)" e "ST entrada"; campo digitável "Custo NET (sem ST)"; no carrinho e no termo, "ST entrada" e "ST saída".
- Testes: na raiz, `node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/spNN_*.mjs`. Front: em `client-new-kpi`, `npx tsc --noEmit -p .` e `npx eslint <arquivos>`. API: `dotnet build` em `api-new-kpi`.

## Review Focus

1. **Simulação salva antes da mudança** (ajuste com `preco` e sem `precoNet`): o digitado vale como custo com ST — mesmos números de antes (teste no sp49, Tarefa 2).
2. **Produto novo** (`linhaDeProdutoNovo`, sem figura do banco) e produto sem ST na figura: ST entrada 0, NET = custo, sem `NaN` (teste no sp49).
3. **Percentual de IPI trocado no quadro**: o ST de entrada do caminho digitado usa o IPI **efetivo** da linha, não o do SQL (teste no sp49).
4. **Item do carrinho de antes desta etapa** (sem os campos novos): o carrinho abre, o item soma 0 de ST entrada, nada some (teste no sp49, Tarefa 4).
5. **Apagar o digitado** (campo vazio): a linha volta ao custo do SQL e deixa de ser simulada (teste no sp49).

---

### Tarefa 1: a consulta traz IVA e alíquotas da última entrada (PCEST)

**Files:**
- Modify: `api-new-kpi/Infrastructure/Persistence/Queries/SimuladorPrecoQueries.cs` (as três camadas do `Consulta`: SELECT de fora ~linha 172, o do meio ~210, o de dentro ~225)
- Modify: `api-new-kpi/Domain/Entities/ProdutoSimulado.cs`, `api-new-kpi/Application/Features/SimuladorPreco/Dtos/SimuladorPrecoDtos.cs` (`ProdutoSimuladoDto`, grupo "Entrada"), `api-new-kpi/Application/Features/SimuladorPreco/SimuladorPrecoService.cs:437` (o mapa)
- Modify: `client-new-kpi/types/simulador-preco.ts` (`ProdutoSimulado`)
- Modify: `docs/rotinas/simulador-preco/validacao/sp5_sql_da_api_igual_a_referencia.mjs` (adaptação **A13**)

**Interfaces:**
- Produces: no JSON e em `ProdutoSimulado` (front): `percIva: number | null`, `percAliqInt: number | null`, `percAliqExt: number | null`.

- [ ] **Step 1: A13 no sp5.** Acrescentar à lista de adaptações: "A13 — ST de entrada (10/12/2026, spec 2026-12-10-simulador-custo-net-e-st-entrada): o SELECT de dentro ganha `NVL(E.IVAULTENT,0) AS PERCIVA, NVL(E.ALIQICMS1ULTENT,0) AS PERCALIQINT, NVL(E.ALIQICMS2ULTENT,0) AS PERCALIQEXT` logo depois de `NVL(TP.VLST,0) AS VLST`, e o do meio repassa `B.PERCIVA, B.PERCALIQINT, B.PERCALIQEXT` logo depois de `B.VLST`". Aplicá-la à referência como as outras.
- [ ] **Step 2: Run** `node docs/rotinas/simulador-preco/validacao/sp5_sql_da_api_igual_a_referencia.mjs`. Expected: FALHA (a constante ainda não tem as colunas).
- [ ] **Step 3: SQL.** Exatamente o texto da A13 nas camadas de dentro e do meio; no SELECT de fora, `PERCIVA AS PERCIVA, PERCALIQINT AS PERCALIQINT, PERCALIQEXT AS PERCALIQEXT` (nomes sem sublinhado: o Dapper casa direto, A7). Nenhum join novo: `PCEST E` já está no FROM.
- [ ] **Step 4:** `decimal? PercIva`, `PercAliqInt`, `PercAliqExt` na entidade e no DTO (depois de `VlSt`), e no mapa do serviço. No front, os três campos em `ProdutoSimulado`; `linhaDeProdutoNovo` (`lib/simuladorPreco.ts:407`) os preenche com `null`.
- [ ] **Step 5: Run** o sp5 (Expected: OK), `dotnet build` (Expected: 0 erros) e `npx tsc --noEmit -p .` (Expected: sem erros).
- [ ] **Step 6: Conferência no banco (Gabriel).** Com a API na homologação, consultar o 65120 na filial 25: a resposta traz `percIva 58.72`, `percAliqInt 25`, `percAliqExt 12`.
- [ ] **Step 7:** registrar no `CALCULADORA_RTC.md`.

### Tarefa 2: a conta do ST de entrada e o custo da linha (lógica pura)

**Files:**
- Create: `client-new-kpi/lib/stEntrada.ts`
- Modify: `client-new-kpi/types/simulador-preco.ts` (`AjusteDaLinha` ganha `precoNet?: boolean`)
- Modify: `client-new-kpi/lib/simuladorPreco.ts` (`precoEfetivo` ~245, `linhaSimulada` ~394)
- Create: `docs/rotinas/simulador-preco/validacao/sp49_st_de_entrada.mjs`

**Interfaces:**
- Consumes: `percIva`, `percAliqInt`, `percAliqExt` (Tarefa 1); `percentuaisEfetivos(p, ajuste).percIpi`.
- Produces:
  - `interface FiguraSt { percIva: number | null; percAliqInt: number | null; percAliqExt: number | null }`
  - `stEntradaDoCusto(custo: number, f: FiguraSt): number` — `C × (1 + iva/100) × int/100 − C × ext/100`, 6 casas.
  - `stEntradaDoNet(net: number, percIpi: number | null, f: FiguraSt): number` — `(N + N × ipi/100) × (1 + iva/100) × int/100 − N × ext/100`, 6 casas.
  - `interface CompraDaLinha { custo: number; net: number; stEntrada: number; netDigitado: boolean }`
  - `compraDaLinha(p: ProdutoSimulado, ajuste: AjusteDaLinha | undefined): CompraDaLinha` — **o único lugar** que decide: digitado válido **com** `precoNet` → `net = N`, `stEntrada = stEntradaDoNet(N, ipi efetivo, p)`, `custo = N + stEntrada`; senão (`C` = digitado válido **sem** `precoNet`, ou `vlUltPCompra`) → `custo = C`, `stEntrada = stEntradaDoCusto(C, p)`, `net = C − stEntrada`.
  - `precoEfetivo(p, ajuste)` passa a devolver `compraDaLinha(p, ajuste).custo` (assinatura igual).
  - `linhaSimulada`: preço conta como simulado quando `precoNet` e o NET digitado ≠ o NET calculado do SQL; ou, sem `precoNet`, como hoje.

- [ ] **Step 1: Write the failing test** `sp49_st_de_entrada.mjs` (mesmo esqueleto do sp25, `eq`):
```js
const f = { percIva: 58.72, percAliqInt: 25, percAliqExt: 12 }; // 65120 F25, PCEST (sp48 bloco 8)
eq(stEntradaDoCusto(4.420719, f), 1.223655, "65120 F25 não editado: o ST do gestor (4,420719 × 27,68%)");
eq(stEntradaDoNet(10, 10, f), 3.1648, "digitado: (N + IPI) × (1+IVA) × int − N × ext");
eq(stEntradaDoCusto(100, { percIva: null, percAliqInt: null, percAliqExt: null }), 0, "sem ST no PCEST: zero, sem NaN");
const p65120 = { vlUltPCompra: 4.420719, percIpi: 0, ...f /* + o resto de ProdutoSimulado como nos outros sp */ };
eq(compraDaLinha(p65120, undefined), { custo: 4.420719, net: 3.197064, stEntrada: 1.223655, netDigitado: false }, "não editado: custo de hoje (com ST); NET = custo − ST");
eq(compraDaLinha({ ...p65120, percIpi: 10 }, { preco: "10", precoNet: true }), { custo: 13.1648, net: 10, stEntrada: 3.1648, netDigitado: true }, "digitado NET");
eq(compraDaLinha(p65120, { preco: "25" }).custo, 25, "simulação salva antes (sem precoNet): o digitado é custo com ST");
eq(compraDaLinha(p65120, { preco: "10", precoNet: true, percentuais: { percIpi: 10 } }).stEntrada, 3.1648, "IPI trocado no quadro entra na conta");
eq(compraDaLinha(p65120, { preco: "", precoNet: true }).netDigitado, false, "campo vazio volta ao SQL");
eq(linhaSimulada(p65120, { preco: "3,197064", precoNet: true }), false, "digitar o mesmo NET não simula");
eq(linhaSimulada(p65120, { preco: "2", precoNet: true }), true, "NET diferente simula");
```
- [ ] **Step 2: Run** o sp49. Expected: FALHA ("stEntrada.ts" não existe).
- [ ] **Step 3: Implement** `lib/stEntrada.ts` com as assinaturas acima (decimal exato; ler o digitado com `lerPreco`), `precoNet` no `AjusteDaLinha` (com JSDoc: "true = o `preco` é NET sem ST; ausente = custo com ST, como nas simulações salvas antes de 10/12/2026"), e as mudanças em `precoEfetivo` e `linhaSimulada`.
- [ ] **Step 4: Run** o sp49 (Expected: OK) e **toda a suíte `sp*.mjs`** (Expected: todos OK — em especial sp8, sp21, sp24, sp25, sp28: produto não editado não muda).
- [ ] **Step 5:** registrar no `CALCULADORA_RTC.md`.

### Tarefa 3: grade e quadro

**Files:**
- Modify: `client-new-kpi/lib/colunasDaGrade.ts:58` (duas entradas depois de `custoCompra`)
- Modify: `client-new-kpi/components/simulador-preco/TabelaSimulador.tsx` (cabeçalho ~480, célula e campo ~712 e ~922)
- Modify: `client-new-kpi/components/simulador-preco/QuadroSimulacao.tsx` (campo ~382, resultados ~887)

**Interfaces:**
- Consumes: `compraDaLinha` (Tarefa 2).
- Produces: colunas `["compra", "custoNet", "NET (sem ST)"]` e `["compra", "stEntrada", "ST entrada"]`.

- [ ] **Step 1:** as duas colunas em `colunasDaGrade.ts`, só leitura, 4 casas na tela; entram na escolha de colunas e na impressão pelo mesmo caminho das outras. Grupo Compra encolhido continua só com o custo.
- [ ] **Step 2:** o campo digitável da grade e do quadro passa a se chamar "Custo NET (sem ST)" (rótulo, `aria-label` "Custo NET (sem ST) do produto {codProd}"); mostra `ajuste.preco` quando houver, senão o `net` de `compraDaLinha` em 4 casas; ao digitar, grava `preco` **e** `precoNet: true`. A coluna "Custo de compra" passa a mostrar `compraDaLinha(...).custo`. No quadro, "ST entrada" aparece só leitura ao lado do ST de saída, que continua editável.
- [ ] **Step 3: Run** `npx tsc --noEmit -p .` e `npx eslint` nos três arquivos. Expected: sem erros.
- [ ] **Step 4: Conferir no navegador** (homologação, logado, os dois temas): 65120 F25 mostra Custo 4,4207 · NET 3,1971 · ST entrada 1,2237; 66632 F7 (PCEST zerado) mostra ST entrada 0; digitar NET 15 → custo 15 + ST e linha marcada como simulada; apagar → volta ao SQL; uma simulação salva antes da mudança abre com os mesmos preços.
- [ ] **Step 5:** registrar no `CALCULADORA_RTC.md`.

### Tarefa 4: carrinho e termo com os dois STs

**Files:**
- Modify: `client-new-kpi/lib/carrinho.ts` (`ItemDoCarrinho` ~41, `EntradaDoItem` ~120, `congelarItem` ~150, `totaisDoTermo` ~375, lista de campos ~518 e `lerCarrinho` ~545)
- Modify: `client-new-kpi/lib/carrinhoDaTela.ts:58`
- Modify: `client-new-kpi/components/simulador-preco/Carrinho.tsx` (~372, ~430), `client-new-kpi/lib/termoDeNegociacao.ts`
- Modify: `docs/rotinas/simulador-preco/validacao/sp49_st_de_entrada.mjs`

**Interfaces:**
- Consumes: `compraDaLinha` (Tarefa 2).
- Produces: `ItemDoCarrinho` ganha `custoNet`, `vlStEntrada`, `percIva`, `percAliqInt`, `percAliqExt` (number, 0 quando ausentes); `TotaisDoTermo` ganha `totalStEntrada`. `vlSt` e `totalSt` continuam sendo o ST **de saída**; `totalNfe` não muda.

- [ ] **Step 1: Write the failing test** (no sp49):
```js
const item = { ...itemBase, qtdComprada: 50, vlSt: 0.5, vlStEntrada: 1.223655 };
eq(totaisDoTermo([item]).totalStEntrada, 61.18275, "50 × 1,223655");
eq(totaisDoTermo([item]).totalNfe, totaisDoTermo([{ ...item, vlStEntrada: 0 }]).totalNfe, "o total da NF-e não muda");
eq(lerCarrinho(JSON.stringify({ versao: 1, itens: [itemSemCamposNovos], condicoes: {} })).itens[0].vlStEntrada, 0, "item antigo abre com 0");
```
- [ ] **Step 2: Run** o sp49. Expected: FALHA nesses três.
- [ ] **Step 3: Implement**: `EntradaDoItem` recebe a `CompraDaLinha`; `congelarItem` grava os cinco campos; `lerCarrinho` aceita item sem eles (vira 0, sem mudar a `versao`); `totaisDoTermo` soma `qtdComprada × vlStEntrada`. No `Carrinho.tsx` e no termo, a linha "+ ST" vira **"ST saída"** e entra **"ST entrada"** ao lado (por item onde o termo detalha o item, e no total), com a mesma formatação e % das outras.
- [ ] **Step 4: Run** o sp49 e toda a suíte (Expected: OK, sp35 e sp38 inclusive), `tsc` e `eslint` (Expected: sem erros).
- [ ] **Step 5: Conferir no navegador:** adicionar o 65120 F25 (50 un.) ao carrinho → "ST entrada" 61,18 e o "ST saída" de hoje; abrir o termo e ver os dois.
- [ ] **Step 6:** registrar no `CALCULADORA_RTC.md` e marcar a spec como implementada.
