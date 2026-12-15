# Relatório Pré-Compra (impressão da grade no desenho da 9815) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Exportar ▸ Imprimir passa a sair no desenho do "9815 - Relatório Pré-Compra" (4 produtos por folha, linha dupla por filial, TOTAL), com Compra/Verba digitadas, o preço simulado e a faixa da Reforma.

**Architecture:** Um endpoint só de leitura, `POST /api/simulador-preco/relatorio`, recebe o mesmo filtro da consulta, junta todas as páginas da consulta da grade e acrescenta os campos da 9815 (SQL copiado do tracer) e o cabeçalho do fornecedor. O front calcula cada linha com as mesmas funções da grade (digitado, totais da família, Reforma), monta as folhas numa função pura e imprime na própria aba com `window.print()`.

**Tech Stack:** .NET 10 + Dapper (ODP.NET, binds posicionais) · Next 16 / React 19 · React Query v5 · Tailwind 4 · testes `sp*.mjs` (node, sem framework).

**Spec:** [docs/superpowers/specs/2026-12-15-simulador-relatorio-pre-compra-design.md](../specs/2026-12-15-simulador-relatorio-pre-compra-design.md) · tracer: `docs/rotinas/simulador-preco/referencia/tracer-9815-impressao-2026-12-15.txt`

## Global Constraints

- **Nunca commitar:** cada "Commit" deste plano = sugerir a mensagem; o Gabriel commita.
- **Nunca executar query no Oracle:** a query vai ao Gabriel, e se trabalha com o resultado colado. Nada de INSERT/UPDATE/DELETE/DDL.
- "A versão web produz os mesmos números da rotina Delphi" — as expressões dos campos da 9815 são **copiadas do tracer**; divergência só medida e aprovada no `DIVERGENCIAS.md`.
- Princípio da spec: "fazermos a 9815 igual mas melhorada" — o que a 9815 mostra fica no mesmo lugar.
- Nenhuma biblioteca nova. Nada guardado no navegador. Dois temas na tela; o papel sempre claro.
- A matrícula vem do token (`GeradorDeToken.ClaimMatricula`), nunca do corpo; base da sessão; `Result<T>` → status HTTP como no `Consultar`.
- Consulta nova com Dapper: seguir a skill `new-query` (binds posicionais do ODP.NET).
- Editar arquivos CRLF preservando CRLF (helper `scratchpad/editar.js`).
- Suíte: `bash .superpowers/sdd/2026-12-14-simulador-alterar-cancelar-pre-pedido/suite.sh` (roda todos os `sp*.mjs`); front: `npx tsc --noEmit -p .` e `npx eslint <arquivos>`; back: `dotnet build`.

## Review Focus

1. **Consulta com 10 filiais** (o limite): a folha leva menos produtos, nunca letra menor, e nenhum produto quebra entre folhas — teste em Task 3 (`montarFolhas` com 10 filiais).
2. **Linha sem cálculo da Reforma** (sem cadastro RTC, inconsistência, calculadora fora): a faixa sai "—" com o motivo curto, e a impressão não trava esperando — teste em Task 3 (`linhaDoRelatorio` com `caso: "semCadastro"` e `"indisponivel"`).
3. **Consulta grande** (acima do teto de 1000 produtos): a API recusa com mensagem clara, sem rodar o SQL pesado — teste em Task 2 (guarda do limite).
4. **Vários fornecedores na mesma consulta:** cada um começa folha nova com o próprio cabeçalho — teste em Task 3.
5. **Produto com "#2" (duas tributações na filial):** duas linhas duplas, a segunda marcada "#2", e o TOTAL soma as duas — teste em Task 3.

---

### Task 1: Confirmar os rótulos C1–C6 com o Gabriel

**Files:**
- Create: `docs/rotinas/simulador-preco/validacao/sp65_rotulos_do_relatorio.sql`
- Modify: `docs/superpowers/specs/2026-12-15-simulador-relatorio-pre-compra-design.md` (tabela "A confirmar")

**Interfaces:**
- Produces: o mapeamento final de P:, Tr:, Repos, ICMS, PV/MC (região) e Pz Pgto, que o SQL da Task 2 usa.

- [ ] **Step 1:** Escrever a sp65: só SELECT, uma célula JSON por bloco, NVL. Bloco 1: para os produtos 66632 e 66635 do fornecedor 234, filiais 7, 24, 27 e 34, os candidatos de cada rótulo, lado a lado: `QTPEDIDA`, `QTPENDENTE` (C1); `QTTRANSITO`, `QTTRANSF` (C2); `TEMREPOS`, `PRAZOENTREGA`, `QTMINSUGCOMPRA` (C3); `tipoimposto`, `sittribut`, `perc_ckt` (C4); o `pvenda` da PCTABPR na região 83 e na região do vínculo (C5); `DESC_PARCELA` e os prazos da PCPARCELASC do fornecedor (C6). As expressões são as da consulta da apuração no tracer. Cabeçalho do arquivo com os valores esperados do print (66632 F27: P: 852; Repos 7; ICMS "ST"; PV 33,98 / MC 42,22; Pz Pgto 007…).
- [ ] **Step 2:** Entregar ao Gabriel (só SELECT; pode rodar em qualquer ambiente, com o usuário da API). **Parar até ele colar o resultado.**
- [ ] **Step 3:** Preencher RESULTADOS na sp65 e trocar a tabela "A confirmar" da spec pelo mapeamento decidido. O que não fechar: perguntar ao Gabriel antes da Task 2.

### Task 2: API — `POST /api/simulador-preco/relatorio`

**Files:**
- Modify: `api-new-kpi/Application/Features/SimuladorPreco/SimuladorPrecoService.cs` (extrair a validação do filtro; novo método)
- Modify: `api-new-kpi/Application/Features/SimuladorPreco/Dtos/SimuladorPrecoDtos.cs`
- Modify: `api-new-kpi/Domain/Interfaces/ISimuladorPrecoRepository.cs`, `api-new-kpi/Infrastructure/Persistence/Repositories/SimuladorPrecoRepository.cs`
- Create: `api-new-kpi/Infrastructure/Persistence/Queries/RelatorioPreCompraQueries.cs`, `api-new-kpi/Domain/Entities/ExtraDoRelatorio.cs` (+ `FornecedorDoRelatorio`)
- Modify: `api-new-kpi/Controllers/SimuladorPrecoController.cs`
- Test: `docs/rotinas/simulador-preco/validacao/sp66_relatorio_api.mjs`

**Interfaces:**
- Consumes: o mapeamento da Task 1.
- Produces (contrato do front, Task 4):
  - `record RelatorioPreCompraDto(IReadOnlyList<ProdutoSimuladoDto> Linhas, IReadOnlyList<RegiaoDaFilialDto> Regioes, IReadOnlyList<ExtraDaLinhaDto> Extras, IReadOnlyList<FornecedorDoRelatorioDto> Fornecedores, BaseDto? Base = null)`
  - `record ExtraDaLinhaDto(string CodFilial, long CodProd, decimal PesoBruto, int QtUnitCx, int? QtTotPal, int? AlturaPal, int? LastroPal, decimal CapacidadePicking, decimal? Repos, string PisCofins, string? Icms, decimal? PercCkt, string? Classe, decimal UltPCompra, decimal ValorUltEnt, decimal? QtUltEnt, DateTime? DtUltEnt, decimal CustoFin, decimal Pendente, decimal Transito, decimal GiroMes, decimal QtReserv, decimal QtDisp, decimal QtAvaria, decimal QtFuro, decimal QtVencido, decimal? PrVenda, decimal? Margem, decimal PercIpi, decimal PercIva, decimal PercSt, decimal? PrecoSugFornec, decimal? PrConcorrente)` — `Pendente` = P:, `Transito` = Tr:, `Repos`, `Icms`, `PrVenda`/`Margem` conforme a Task 1.
  - `record FornecedorDoRelatorioDto(int CodFornec, string Fornecedor, string? Contato, string? TelRep, string? TelFab, string? PrazoPagamento)`
  - Service: `Task<Result<RelatorioPreCompraDto>> GerarRelatorioAsync(SimuladorPrecoFiltroDto filtro, int matricula, CancellationToken ct)`

- [ ] **Step 1: Teste-guarda (falha primeiro).** sp66 lê os fontes e confere:
  - `RelatorioPreCompraQueries.cs` existe e não tem `INSERT|UPDATE|DELETE|MERGE|ALTER|CREATE|DROP`;
  - o controller tem `[HttpPost("relatorio")]`, chama `PodeAbrir()` e lê a matrícula de `GeradorDeToken.ClaimMatricula`;
  - o service tem `LimiteDoRelatorio = 1000` e devolve `Invalido` com "Mais de 1000 produtos" **antes** de chamar `ObterExtrasDoRelatorioAsync`;
  - `ConsultarAsync` e `GerarRelatorioAsync` usam a mesma validação extraída (`ValidarFiltroAsync`).
- [ ] **Step 2:** Rodar: `node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp66_relatorio_api.mjs` → FALHA (arquivo inexistente).
- [ ] **Step 3: Extrair** `private async Task<Result<FiltroValidado>> ValidarFiltroAsync(SimuladorPrecoFiltroDto filtro, int matricula, CancellationToken ct)` de `ConsultarAsync` (tudo até `pares`, sem mudar mensagem nenhuma); `FiltroValidado` = record privado com `Pares, Fornecedores, Busca, Classes, Codigos, SemResultado, IncluirForaDeLinha`. `ConsultarAsync` passa a usá-la.
- [ ] **Step 4: Implementar `GerarRelatorioAsync`:** valida; percorre `ConsultarPaginaAsync` da página 1 até a última (`TamanhoDaPagina`); se o total de produtos passar de `LimiteDoRelatorio`, `Invalido("Mais de 1000 produtos: filtre a consulta para imprimir.")` logo na primeira página. Depois `ObterExtrasDoRelatorioAsync(pares, fornecedores, ct)` (SQL por filial + fornecedores; o C# guarda só os pares produto+filial que vieram na grade) e `ObterFornecedoresDoRelatorioAsync(fornecedores, ct)`.
- [ ] **Step 5: SQL** em `RelatorioPreCompraQueries.cs`: o miolo da consulta da apuração do tracer **só com os campos do `ExtraDaLinhaDto`**, expressões copiadas (CAPACIDADEPICKING com a regra do WMS; `QTReserv` descontado; `piscofinsretido` decodificado; ULT. entrada pela PCEST). Binds: filial, região (C5) e a lista de fornecedores (como a consulta da grade já faz). Cabeçalho do fornecedor: `REPRES`, `TELREP`, `TELFAB` e o prazo da Task 1. Entregar ao Gabriel o SQL montado com os valores do 234/F27 para ele rodar, anotar o tempo (o 234 é a referência de tamanho da spec; passou de alguns segundos, medir e propor antes de seguir) e conferir com o print (66632: PesoBr 1,673, Cx 6, Palet 72, Alt 4, Las 18, Pick 20, %CKT 2,55 na F27, Ult.entrada 24,32 / 876 / 08/10/26, P: 852).
- [ ] **Step 6: Controller** `Relatorio([FromBody] SimuladorPrecoFiltroDto, CancellationToken)`, igual ao `Consultar` (403, 401, 400), devolvendo `ApiResponse<RelatorioPreCompraDto>` com a `Base`.
- [ ] **Step 7:** sp66 → OK; `dotnet build` → "Compilação com êxito"; suíte verde.
- [ ] **Step 8:** Sugerir commit "Relatório Pré-Compra: endpoint de leitura com os campos da 9815".

### Task 3: Front — a conta e a paginação das folhas (funções puras)

**Files:**
- Create: `client-new-kpi/lib/relatorioPreCompra.ts`
- Test: `docs/rotinas/simulador-preco/validacao/sp67_relatorio_folhas.mjs`

**Interfaces:**
- Consumes: `linhaCalculada`, `percentuaisEfetivos`, `stEfetivo`, `lerPreco` (`lib/simuladorPreco.ts`); `reformaDaLinha`, `ReformaDaLinha`, `ContextoReforma` (`lib/reformaDaLinha.ts`); os tipos da Task 4 (`ExtraDaLinha`, `FornecedorDoRelatorio`) — declarar os tipos em `types/simulador-preco.ts` já nesta task.
- Produces:
  - `export const CAPACIDADE_DA_FOLHA = 32;` `export const PRODUTOS_POR_FOLHA = 4;` (custo de um produto = linhas + 2: cabeçalho e TOTAL; 6 filiais → 8 → 4 por folha)
  - `export interface LinhaDoRelatorio { produto: ProdutoSimulado; extra: ExtraDaLinha | null; compra: { qde: number | null; bonif: number | null; preco: number | null }; verba: { pct: number | null; valor: number | null }; simulado: { futuro: number | null; final: number | null }; reforma: ReformaNoPapel }`
  - `export type ReformaNoPapel = { cbsPct: number | null; ibsPct: number | null; cbs: number | null; ibs: number | null; net: number | null; gross: number | null; difValor: number | null; difPct: number | null } | { motivo: string }`
  - `export function linhaDoRelatorio(p: ProdutoSimulado, ajuste: AjusteDaLinha | undefined, campos: CamposDaReforma | undefined, ctx: ContextoReforma, extra: ExtraDaLinha | null): LinhaDoRelatorio`
  - `export interface ProdutoDoRelatorio { codProd: number; descricao: string; codFornec: number; linhas: LinhaDoRelatorio[]; total: TotalDoProduto }`
  - `export function totalDoProduto(linhas: LinhaDoRelatorio[]): TotalDoProduto` (soma: `qtVendMes`…`qtVendMes3`, `pendente`, `transito`, `giroMes`, `qtReserv`, `qtDisp`, `qtAvaria`, `qtFuro`, `qtVencido`, `compra.qde`; nulos contam 0; preços e Reforma não somam)
  - `export interface Folha { fornecedor: FornecedorDoRelatorio; produtos: ProdutoDoRelatorio[]; numero: number; total: number }`
  - `export function montarFolhas(produtos: ProdutoDoRelatorio[], fornecedores: FornecedorDoRelatorio[]): Folha[]`
  - `export function estimarFolhas(totalProdutos: number, filiais: number): number` = `ceil(totalProdutos / max(1, min(4, floor(32 / (filiais + 2)))))`

- [ ] **Step 1: Testes (falham primeiro)** na sp67, com produtos fabricados:
  - `montarFolhas`: 9 produtos de 6 filiais, um fornecedor → 3 folhas (4, 4, 1), `numero` 1..3 e `total` 3;
  - 10 filiais (custo 12) → 2 produtos por folha; um produto com custo maior que 32 sai sozinho, nunca partido;
  - dois fornecedores (5 do A, 2 do B) → folhas [4 A], [1 A], [2 B]: o B começa folha nova com o `fornecedor` dele;
  - a ordem dos produtos é a de entrada.
  - `linhaDoRelatorio`: sem ajuste → compra e verba nulas, `simulado` = `p.prFuturo`/`p.prFinal`; com ajuste (`preco: "9,05"`, campos `qtdComprada 120, qtdBonificada 12, verbaPct 2, verbaFixa 0.18`) → `compra {120, 12, 9.05}`, `verba {2, 0.18}`, `simulado` = `linhaCalculada(p, ajuste)`; Reforma `caso: "calculado"` → os mesmos `efetivaCbs`, `efetivaIbs`, `cbs`, `ibs`, NET, GROSS e Dif que a grade mostra (mesmas fontes de `CelulasReforma.tsx`); `semCadastro` → `{ motivo: "Sem tributação RTC" }`; `indisponivel` → `{ motivo: "Calculadora indisponível" }`; `inconsistencia` → `{ motivo: "Inconsistência" }`.
  - `totalDoProduto`: duas linhas (uma "#2") somam as quantidades; `simulado` e Reforma ficam fora.
  - `estimarFolhas(132, 6) === 33`; `estimarFolhas(132, 10) === 66`; `estimarFolhas(0, 6) === 0`.
- [ ] **Step 2:** Rodar a sp67 → FALHA (módulo inexistente).
- [ ] **Step 3:** Implementar `lib/relatorioPreCompra.ts`. `montarFolhas`: guloso, na ordem — fecha a folha ao trocar de fornecedor, ao chegar a 4 produtos ou quando o próximo não cabe em 32.
- [ ] **Step 4:** sp67 → OK; `tsc` e `eslint` limpos; suíte verde.
- [ ] **Step 5:** Sugerir commit "Relatório Pré-Compra: a linha e as folhas (4 produtos por folha)".

### Task 4: Front — buscar o relatório e as alíquotas de todas as linhas

**Files:**
- Modify: `client-new-kpi/types/simulador-preco.ts` (`RelatorioPreCompra`, espelho do DTO)
- Create: `client-new-kpi/hooks/useRelatorioPreCompra.ts`
- Modify: `client-new-kpi/hooks/useSimuladorPreco.ts` (extrair a busca das alíquotas para uma função reutilizável, sem mudar o `useAliquotasRtc`)

**Interfaces:**
- Consumes: `RelatorioPreCompraDto` (Task 2); `combinacoesRtc` (`lib/simuladorPreco.ts`).
- Produces:
  - `export async function buscarAliquotasRtc(filiais: readonly string[], linhas: ProdutoSimulado[], signal?: AbortSignal): Promise<Record<string, { porChave: Map<string, AliquotaRtc>; disponivel: boolean }>>` — a mesma chamada `POST /api/simulador-preco/aliquotas-rtc` que o hook faz, uma por filial; o `useAliquotasRtc` passa a usá-la por dentro.
  - `export function useRelatorioPreCompra(): { gerar: (filtro: PedidoDePagina) => Promise<{ relatorio: RelatorioPreCompra; aliquotas: Record<string, { porChave: Map<string, AliquotaRtc>; disponivel: boolean }> }>; gerando: boolean; erro: string | null }` (React Query `useMutation`; não guarda nada no navegador; a calculadora fora não derruba o relatório: `disponivel: false` e as linhas saem com o motivo).

- [ ] **Step 1: Teste (falha primeiro):** acrescentar à sp67 um bloco de fonte: `useSimuladorPreco.ts` exporta `buscarAliquotasRtc` e o `useAliquotasRtc` a chama; `useRelatorioPreCompra.ts` chama `"/api/simulador-preco/relatorio"` e não usa `localStorage`/`sessionStorage`.
- [ ] **Step 2:** Rodar → FALHA.
- [ ] **Step 3:** Implementar. O filtro do relatório é o `pedido` da página atual sem `pagina`.
- [ ] **Step 4:** sp67 → OK; `tsc`/`eslint`; suíte verde (o `useAliquotasRtc` não mudou de comportamento).
- [ ] **Step 5:** Sugerir commit.

### Task 5: Front — a folha impressa

**Files:**
- Create: `client-new-kpi/components/simulador-preco/relatorio/RelatorioPreCompra.tsx` (as folhas), `CabecalhoDoRelatorio.tsx`, `BlocoDoProduto.tsx`
- Modify: `client-new-kpi/app/globals.css` (bloco `@media print` do relatório)

**Interfaces:**
- Consumes: `Folha`, `ProdutoDoRelatorio`, `LinhaDoRelatorio` (Task 3); o cenário (`definicaoDoCenario` da página: nome e selo).
- Produces: `export function RelatorioPreCompra({ folhas, cenario, emissao, regioes }: { folhas: Folha[]; cenario: { nome: string; selo: string }; emissao: Date; regioes: RegiaoDaFilial[] })`

- [ ] **Step 1: Teste de fonte (falha primeiro)** na sp67: `globals.css` tem `@page` A4 deitada para o relatório e `break-inside: avoid` no bloco do produto; `RelatorioPreCompra.tsx` mostra "Relatório Pré-Compra", "Página {n} de {total}", as caixas `CIF` e `FOB` vazias, o cenário com o selo, e as colunas na ordem da spec: Fil, ICMS/%CKT, Cla/Ult.Pr, Última entrada, Qt. fat. mês (P:, Tr:, GMês), Estoque, PV/MC, **Simulado**, Tributação, Compra, Verba, Reforma.
- [ ] **Step 2:** Rodar → FALHA.
- [ ] **Step 3:** Implementar no desenho da spec (seção "A folha"): cabeçalho da folha; por produto, o cabeçalho (código e descrição em destaque; PesoBr, Repos, Cx, Palet, Alt, Las, Pick, Pis/Cof), a linha dupla de cada filial ("#2" ao lado da filial quando `ocorrencia > 1`) e o TOTAL. Região no cabeçalho: uma, ou "F7: 1 · F27: 83" quando diferem. Números com os formatadores de `lib/formato.ts`. O componente só aparece na impressão (fora dela, `display:none`); no papel, sempre claro.
- [ ] **Step 4:** sp67 → OK; `tsc`/`eslint`.
- [ ] **Step 5:** Sugerir commit.

### Task 6: Front — o fluxo de imprimir na página

**Files:**
- Create: `client-new-kpi/components/simulador-preco/relatorio/QuadroDoRelatorio.tsx`
- Modify: `client-new-kpi/app/simulador-preco/page.tsx`, `client-new-kpi/components/simulador-preco/TabelaSimulador.tsx`, `client-new-kpi/components/simulador-preco/RodapeDaSelecao.tsx`, os `lib/` da seleção de impressão (`linhasParaImprimir`, `textoDoQueImprime`)
- Modify: os `sp*.mjs` que conferem a impressão de 07/12 (achar com `grep -l "Marcar para imprimir\|linhasParaImprimir\|textoDoQueImprime\|RodapeDaImpressao" docs/rotinas/simulador-preco/validacao`)

**Interfaces:**
- Consumes: `useRelatorioPreCompra` (Task 4), `linhaDoRelatorio`/`montarFolhas`/`estimarFolhas` (Task 3), `RelatorioPreCompra` (Task 5); `camposEfetivosDaConsulta` (`lib/totaisDaNegociacao.ts`) e os rascunhos da página para o digitado.
- Produces: `export function QuadroDoRelatorio(props: { produtos: number; folhas: number; cenario: string; gerando: boolean; erro: string | null; onImprimir: () => void; onCancelar: () => void })`

- [ ] **Step 1: Testes (falham primeiro):** na sp67, bloco de fonte: a página não tem mais `imprimindoMarcadas`, `RodapeDaImpressao` nem `textoDoQueImprime`; o `MenuExportar` abre o `QuadroDoRelatorio`; o quadro mostra "Relatório Pré-Compra", "{n} produtos · {m} folhas" e o cenário. Inverter os blocos antigos dos testes de 07/12 (o "Marcar para imprimir" não existe mais).
- [ ] **Step 2:** Rodar → FALHA.
- [ ] **Step 3:** Implementar:
  - Imprimir desligado sem consulta. Produtos novos (digitados à mão) ficam fora: o relatório leva só as linhas da consulta. O quadro usa `estimarFolhas(totalDeProdutos, filiais)` (o total vem da resposta da grade).
  - Imprimir no quadro: "Preparando o relatório…"; `gerar(filtro)`; para cada linha, o ajuste e os campos efetivos dos rascunhos (mesma chave da grade) e o contexto da Reforma da filial com as alíquotas do relatório; `montarFolhas`; renderizar `RelatorioPreCompra` (via `flushSync`) e `window.print()`; ao voltar, desmontar. Erro da API: no quadro.
  - Tirar o checkbox de imprimir do modo Simulação, o rodapé e a seleção de impressão. **A coluna do 🛒 continua na mesma posição nos dois modos** (as posições da grade não mudam); no Simulação ela fica vazia, sem título de checkbox.
  - O quadro nos dois temas, sem rolagem.
- [ ] **Step 4:** sp67 e os testes ajustados → OK; suíte verde; `tsc`/`eslint`.
- [ ] **Step 5:** Sugerir commit.

### Task 7: Conferência na tela e com a 9815

**Files:**
- Modify: `docs/rotinas/simulador-preco/CALCULADORA_RTC.md`, a spec (situação), `docs/rotinas/simulador-preco/DIVERGENCIAS.md` (só se algo divergir com aprovação)

- [ ] **Step 1:** No painel do app, filial 7, 24, 27 e 34, fornecedor 234: Exportar ▸ Imprimir → o quadro mostra os produtos e as folhas; Imprimir gera as folhas (conferir pelo `read_page`/screenshot da pré-visualização: 4 produtos por folha, cabeçalho, TOTAL, faixa da Reforma com o cenário, nos dois temas na tela).
- [ ] **Step 2:** Pedir ao Gabriel para imprimir em PDF e comparar com o print da 9815 (66632 e 66635, e o número de folhas). Cada diferença: ou é defeito (corrigir com teste antes) ou vai ao `DIVERGENCIAS.md` com a aprovação dele.
- [ ] **Step 3:** Registrar no `CALCULADORA_RTC.md` (nova seção) e marcar a spec como implementada e conferida.
- [ ] **Step 4:** Sugerir commit.
