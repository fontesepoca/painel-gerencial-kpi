# Pré-compra (carrinho e Termo de Negociação) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O comprador põe produtos simulados num carrinho (por filial, congelados) a partir do quadro do produto e emite um Termo de Negociação impresso por fornecedor e filial.

**Architecture:** A regra mora em `lib/carrinho.ts` e `lib/termoDeNegociacao.ts` (sem React, testadas por sp34/sp35). O carrinho vive no Local Storage por base e matrícula (`hooks/useCarrinho.ts`, padrão `useSimulacaoGuardada`). O termo é uma rota própria que lê o carrinho, busca as partes na API (consulta nova, só leitura) e imprime pelo navegador.

**Tech Stack:** Next.js 16 / React 19 / Tailwind 4; .NET 10 + Dapper + ODP.NET; testes `node --experimental-strip-types` (sp*).

**Spec:** `docs/superpowers/specs/2026-12-03-pre-compra-carrinho-e-termo-design.md`

## Global Constraints

- Nenhuma biblioteca nova (front e API). PDF = `window.print()` do navegador.
- Carrinho no Local Storage, chave por **base e matrícula**; leitura com `useSyncExternalStore`; Local Storage bloqueado cai na memória sem erro.
- Nada é gravado no banco. A consulta das partes é só leitura e o **SQL vai ao Gabriel antes** de entrar no código.
- O termo não recalcula: usa só o que o item congelou.
- ST e ICMS no termo **como na NF-e de hoje** (`vlSt`, `percIcmsEnt` crus, sem fator do cenário).
- Quantidades: custo, ST e IPI × **qtd. comprada**; custo NET, verba e créditos × **(comprada + bonificada)**.
- Somas em `lib/decimalExato` (`de`, `somar`, `multiplicar`, `paraNumero`); arredondar só na exibição.
- Toda tela leva `<ControlesDeExibicao />`; todo efeito visual nos dois temas e nas duas leituras.
- O Gabriel commita: nenhum passo roda `git commit`/`git push`.
- Testes rodam da raiz: `node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/<arquivo>`.

## Review Focus

1. Local Storage com JSON antigo/corrompido ou de outra versão → o carrinho abre vazio, sem quebrar a tela (teste em Task 1: `lerCarrinho`).
2. Trocar de base ou de usuário no mesmo navegador → o carrinho de um não aparece para o outro (Task 2: chave inclui base e matrícula; conferência na tela).
3. Adicionar o mesmo produto/filial duas vezes, e duas ocorrências (`#2`) do mesmo produto na mesma filial → substitui no primeiro caso, convivem no segundo (Task 1).
4. Item sem bonificação, sem verba, sem IPI ou com ST nula → totais com zero, nunca `NaN` (Task 1 e Task 5).
5. Partes não encontradas (filial ou fornecedor sem cadastro, API fora) → o termo sai com `[ ]` nos campos, não deixa de imprimir (Task 5).

---

### Task 1: A regra do carrinho (`lib/carrinho.ts`, sp34)

**Files:**
- Create: `client-new-kpi/lib/carrinho.ts`
- Test: `docs/rotinas/simulador-preco/validacao/sp34_carrinho.mjs`

**Interfaces:**
- Consumes: `ProdutoSimulado`, `CamposDaReforma` (`types/simulador-preco.ts`); `LinhaCalculada` (`lib/simuladorPreco.ts`); `ReformaDaLinha` (`lib/reformaDaLinha.ts`); `lib/decimalExato`.
- Produces:
  - `interface ItemDoCarrinho` — chave, codProd, descricao, codFilial, numRegiao, nomeRegiao, codFornec, fornecedor, regimeSimples (boolean), cenario {id, rotulo}, adicionadoEm (ISO), qtdComprada, qtdBonificada, bonifGeraCredito, custoCompra, percFreteFob, verbaPct, baseVerba ("NET"|"GROSS"|null), verbaFixa, verbaUnit, ncm, cst, cClassTrib, situacaoRfb, percIpi, vlIpi, percIcmsEnt, percBaseRedEnt, vlSt, perPis, perCofins, efetivaCbs, efetivaIbsUf, efetivaIbsMun, custoNet, creditoUnit (ICMS + PIS/COFINS + CBS + IBS, por unidade média). Números `number` (nulo do SQL vira 0).
  - `interface CondicoesDoTermo { representante: string; prazo: string; freteEntrega: string; validadeInicio: string; validadeFim: string }` (datas `AAAA-MM-DD`).
  - `interface Carrinho { versao: 1; itens: ItemDoCarrinho[]; condicoes: Record<string, CondicoesDoTermo> }`, `CARRINHO_VAZIO`.
  - `motivoParaNaoEntrar(campos: CamposDaReforma | undefined, reforma: ReformaDaLinha): string | null`
  - `congelarItem(e: EntradaDoItem): ItemDoCarrinho` com `EntradaDoItem = { chave; produto; campos; linha: LinhaCalculada; reforma: ReformaDaLinha & { caso: "calculado" }; cenario: {id: string; rotulo: string}; nomeRegiao: string; situacaoRfb: string; agora: Date }`
  - `adicionarItens(c: Carrinho, novos: ItemDoCarrinho[]): { carrinho: Carrinho; substituidos: number }`
  - `removerItem(c, chave)`, `removerTermo(c, chaveDoTermo)`, `esvaziar(): Carrinho`
  - `chaveDoTermo(item): string` = `${codFornec}|${codFilial}|${numRegiao}|${cenario.id}`
  - `agruparEmTermos(c: Carrinho): Array<{ chave: string; itens: ItemDoCarrinho[]; condicoes: CondicoesDoTermo }>` (ordem: fornecedor, filial)
  - `condicoesPadrao(agora: Date): CondicoesDoTermo` (validade: hoje até o último dia do mês)
  - `totaisDoTermo(itens): { skus; qtdComprada; qtdBonificada; totalBruto; totalSt; totalIpi; totalNfe; bonificacaoValor; verbas; creditos }`
  - `resumoDoCarrinho(c): { itens: number; total: number }` (total = Σ qtd. comprada × custo de compra)
  - `numeroProvisorio(agora: Date, codFilial: string, codFornec: number): string` = `AAAAMMDD-HHMM-F<filial>-<fornec>`
  - `lerCarrinho(texto: string | null): Carrinho` (inválido ou `versao` ≠ 1 → `CARRINHO_VAZIO`)

- [ ] **Step 1: Escrever sp34** com um item-fábrica `item(sobrescreve)` e estas conferências:
  - `motivoParaNaoEntrar`: qtd. 0/ausente → texto com "qtd. negociada"; `reforma.caso !== "calculado"` → texto com "preço novo"; `resultado.precoNovo === null` → "preço novo"; qtd. 10 e calculado com preço → `null`.
  - Os três itens do modelo (65118: 1.000 × 7,2205, ST 1,5976; 65120: 2.000 × 3,6870, ST 0,8150; 55044: 500 × 21,5449, ST 0,8709; IPI 0): `totalBruto` 25366.95, `totalSt` 3663.05, `totalNfe` 29030, `skus` 3, `qtdComprada` 3500.
  - Verba 2% NET, custoNet 5,1211, qtd. 1.000, sem bonificação, `verbaUnit` 0,102422 → `verbas` 102.422 (exibe 102,42).
  - Bonificação: qtd. 1.000, bonif. 50, custo 7,2205 → `bonificacaoValor` 361.025; `creditos` usa 1.050 unidades (creditoUnit 1 → 1050).
  - `adicionarItens`: mesma chave substitui (`substituidos` 1, um item só, com a qtd. nova); chaves `…|65118` e `…|65118#2` convivem.
  - `agruparEmTermos`: dois fornecedores em F7 + um em F12 → 3 termos; mesmo fornecedor e filial com cenários diferentes → 2 termos; grupo sem condições salvas recebe `condicoesPadrao`.
  - `removerTermo` tira só os itens do grupo e as condições dele; `resumoDoCarrinho` do modelo → `{ itens: 3, total: 25366.95 }`.
  - `numeroProvisorio(new Date(2026,11,3,14,5), "7", 815)` → `"20261203-1405-F7-815"`; `condicoesPadrao(new Date(2026,11,3))` → validade `2026-12-03` a `2026-12-31`.
  - `lerCarrinho(null)`, `lerCarrinho("{")`, `lerCarrinho('{"versao":2}')` → vazio; ida e volta `lerCarrinho(JSON.stringify(c))` igual.
  - Item congelado com campos nulos do SQL (`vlSt: null`) → 0, e totais sem `NaN`.
- [ ] **Step 2: Rodar sp34** — Expected: falha no import (`lib/carrinho.ts` não existe).
- [ ] **Step 3: Implementar `lib/carrinho.ts`.** `congelarItem` lê: custo de compra = `linha.vlUltPCompra` (já é o efetivo da linha); `vlIpi`/`vlSt` de `linha`; percentuais de `produto`; Reforma de `reforma.resultado` (`efetivaCbs`, `custoNet`, `verba`, créditos); `efetivaIbsUf/Mun` = `efetivaIbs` repartida na proporção `aliquota.ibsUf : aliquota.ibsMun` (soma zero → tudo na UF). Totais em decimal exato.
- [ ] **Step 4: Rodar sp34** — Expected: `sp34: N conferências, 0 falha(s).`
- [ ] **Step 5: Checkpoint** (sem commit).

### Task 2: A loja no navegador (`useCarrinho`)

**Files:**
- Modify: `client-new-kpi/lib/chavesPorBase.ts` — `chaveDoCarrinho(baseId: string, matricula: number)` = `epoca:simulador-preco:carrinho:v1:${baseId}:${matricula}`
- Create: `client-new-kpi/hooks/useCarrinho.ts`

**Interfaces:**
- Consumes: Task 1 (`Carrinho`, `lerCarrinho`, `CARRINHO_VAZIO`), `useSessao`.
- Produces: `useCarrinho(): { carrinho: Carrinho; pronto: boolean; mudar: (f: (c: Carrinho) => Carrinho) => void }` — `pronto` falso até a sessão chegar (sem sessão não grava, como `useSimulacaoGuardada`).

- [ ] **Step 1:** Implementar copiando a estrutura de `hooks/useSimulacaoGuardada.ts` (cache do texto cru por chave, memória de reserva, `useSyncExternalStore`, evento `storage` para outra aba).
- [ ] **Step 2:** `npx tsc --noEmit -p client-new-kpi` e eslint nos dois arquivos — Expected: limpo.
- [ ] **Step 3: Checkpoint.**

### Task 3: Adicionar pelo quadro do produto

**Files:**
- Modify: `client-new-kpi/components/simulador-preco/QuadroSimulacao.tsx` (modo `"existente"`)
- Modify: `client-new-kpi/app/simulador-preco/page.tsx`

**Interfaces:**
- Consumes: Task 1 (`motivoParaNaoEntrar`, `congelarItem`, `adicionarItens`), Task 2 (`useCarrinho`).
- Produces: novas props do modo `"existente"`:
  - `filiaisDoProduto: Array<{ chave: string; codFilial: string; qtdComprada: number | null; motivo: string | null }>` — as linhas irmãs na página (a própria incluída); `motivo` já calculado pela página para as outras e recalculado no quadro para a aberta.
  - `onAdicionarAoCarrinho: (ajusteDoQuadro: AjusteDaLinha | undefined, totais: {familia; valores} | undefined, chaves: string[]) => void`

- [ ] **Step 1:** No quadro, acima dos botões: "Adicionar ao carrinho nas filiais:" com um checkbox por filial (`F7 (1.000 un)`), a aberta marcada por padrão; desabilitado com `title={motivo}` quando há motivo. Botões: **"Continuar simulando"** (fecha, igual ao X) e **"🛒 Adicionar ao carrinho"** (azul `--primary`, desabilitado sem filial marcada, dica "Marque pelo menos uma filial"). O Confirmar e o Cancelar existentes continuam.
- [ ] **Step 2:** Na página: `onAdicionarAoCarrinho` faz o mesmo que `onConfirmar` com o ajuste do quadro, depois congela cada chave marcada (a aberta com o ajuste novo; as outras com o ajuste delas), chama `mudar(c => adicionarItens(c, itens).carrinho)`, fecha o quadro e mostra o aviso "N itens adicionados ao carrinho" (+ "M substituídos" quando houver) pelo mesmo mecanismo de aviso que a página já usa ao salvar.
- [ ] **Step 3:** tsc e eslint — Expected: limpo. sp28–sp34 passando.
- [ ] **Step 4: Checkpoint.** Conferência do Gabriel: abrir F7, marcar F7 e F12, adicionar; adicionar de novo com outra qtd. (substitui).

### Task 4: "Ver carrinho" e a tela do carrinho

**Files:**
- Modify: `client-new-kpi/components/simulador-preco/BarraDeAcoes.tsx` (`PropsDasAcoes` + botão)
- Create: `client-new-kpi/components/simulador-preco/Carrinho.tsx`
- Modify: `client-new-kpi/app/simulador-preco/page.tsx`

**Interfaces:**
- Consumes: Task 1 (`resumoDoCarrinho`, `agruparEmTermos`, `totaisDoTermo`, `removerItem`, `removerTermo`, `esvaziar`), Task 2.
- Produces: `PropsDasAcoes` ganha `carrinho: { itens: number; total: number }` e `onVerCarrinho: () => void`; `<Carrinho carrinho onMudar onFechar onEmitir />`.

- [ ] **Step 1:** Em `AcoesDaSimulacao`, antes de Salvar: botão `[🛒 Ver carrinho]` e ao lado `5 itens · Total: R$ 25.366,95` (`Carrinho vazio` com zero), sempre visível (mesmo sem consulta).
- [ ] **Step 2:** `Carrinho.tsx`: camada de tela cheia (mesmo desenho da Tela cheia; Esc fecha com a mesma guarda de diálogo da página), título com o resumo, `[Esvaziar]` (com `confirm` de texto claro) e `[Emitir pedido]`. Um bloco por termo: título `FORNECEDOR (cód.) · Filial 7 – <região> · <cenário> · N itens · R$ total`, os quatro campos de condições (texto livre; validade com dois `input type="date"`), `[Remover termo]` e a tabela dos itens (Cód., Descrição, Qtd., Bonif., Custo, Verba % / R$, Base, Total bruto, ×). Editar condição grava em `carrinho.condicoes[chave]`.
- [ ] **Step 3:** "Emitir pedido" abre `/simulador-preco/termo` numa aba nova (`window.open`).
- [ ] **Step 4:** tsc, eslint — limpo. **Checkpoint.**

### Task 5: Partes do termo na API (SQL validado pelo Gabriel)

**Files:**
- Create: `docs/rotinas/simulador-preco/validacao/sp36_partes_do_termo.sql`
- Modify: `api-new-kpi/Infrastructure/Persistence/Queries/SimuladorPrecoQueries.cs` (`PartesFiliais`, `PartesFornecedores`)
- Create: `api-new-kpi/Domain/Entities/ParteDoTermo.cs`
- Modify: `api-new-kpi/Domain/Interfaces/ISimuladorPrecoRepository.cs`, o repositório, `SimuladorPrecoService.cs`, `Dtos/`, `Controllers/SimuladorPrecoController.cs`

**Interfaces:**
- Produces: `GET /api/simulador-preco/partes?filiais=7,12&fornecedores=815,902` → `ApiResponse<PartesDoTermoDto>` com `filiais: ParteDto[]` e `fornecedores: ParteDto[]`, `ParteDto = { codigo: string; razaoSocial; cnpj; ie; endereco; cidade; uf }` (nulos permitidos). Lista vazia ou código inexistente → simplesmente não vem.

- [ ] **Step 1:** Escrever `sp36_partes_do_termo.sql` com as duas consultas (PCFILIAL e PCFORNEC; listas no mesmo idioma de texto separado por vírgula do `:fornecedores` da `Consulta`; apelidos sem sublinhado, como manda a A7). **PARAR e mandar ao Gabriel** para rodar e confirmar as colunas. Só seguir com o SQL que ele devolver.
- [ ] **Step 2:** Constantes, entidade (`class` com `init`), repositório, serviço (`Result<T>`), endpoint `[HttpGet("partes")]` com `[Authorize]` como os vizinhos; a base é a da sessão.
- [ ] **Step 3:** `dotnet build api-new-kpi` — Expected: 0 erros. Conferência no Scalar pelo Gabriel.
- [ ] **Step 4: Checkpoint.**

### Task 6: O termo impresso (`lib/termoDeNegociacao.ts`, sp35, rota)

**Files:**
- Create: `client-new-kpi/lib/termoDeNegociacao.ts`, `client-new-kpi/types/termo.ts` (DTO das partes)
- Create: `client-new-kpi/app/simulador-preco/termo/page.tsx`, `client-new-kpi/components/simulador-preco/TermoDeNegociacao.tsx`
- Modify: `client-new-kpi/app/globals.css` (bloco `@media print` do termo)
- Test: `docs/rotinas/simulador-preco/validacao/sp35_termo_de_negociacao.mjs`

**Interfaces:**
- Consumes: Task 1 (`agruparEmTermos`, `totaisDoTermo`, `numeroProvisorio`), Task 2, Task 5 (endpoint).
- Produces: `montarTermos(c: Carrinho, partes: PartesDoTermo | null, comprador: string, agora: Date): TermoMontado[]`, cada um com `numero`, `dataEmissao`, `filialRegiao`, `cenario`, `validade`, `comprador`/`fornecedor` (campos faltando = `"[ ]"`), `regime` ("Simples Nacional" se `regimeSimples`, senão "Regime Regular"), `itens`, `fiscal`, `totais`, `localData` (`"<cidade>/<UF>, 03 de dezembro de 2026."`; sem cidade, `"[ ]"`).

- [ ] **Step 1: sp35** — modelo do docx: 3 itens → `totais` 25.366,95 / 3.663,05 / 29.030,00 formatados `pt-BR`; `partes` nulo → razão social `"[ ]"`; regime S/N; `localData` com mês por extenso; dois termos para dois fornecedores, cada um com o seu número.
- [ ] **Step 2: Rodar sp35** — Expected: falha no import.
- [ ] **Step 3: Implementar `montarTermos`.** Textos fixos das cláusulas 2, 4 (dois parágrafos), 6 e 7 copiados do modelo (seção 7 da spec / docx).
- [ ] **Step 4: Rodar sp35** — Expected: 0 falhas.
- [ ] **Step 5:** Rota `/simulador-preco/termo`: lê `useCarrinho`, busca as partes (React Query, `apiClient`), renderiza `<ControlesDeExibicao />` (some na impressão) + um `<TermoDeNegociacao>` por termo, cada um com `break-before: page` (menos o primeiro), e um botão "Imprimir / salvar PDF" que chama `window.print()`; dispara a impressão sozinha quando as partes chegam (ou falham). Folha A4 retrato, fonte e tabelas legíveis no papel; nos dois temas na tela, sempre preto no branco na impressão.
- [ ] **Step 6:** tsc, eslint, sp28–sp35 — limpo/0 falhas. **Checkpoint.** Conferência do Gabriel: PDF contra o docx e contra o quadro do produto.

### Task 7: Documentação

- [ ] `CALCULADORA_RTC.md` (ou a doc da rotina): seção "Pré-compra (03/12/2026)" com o fluxo, o Local Storage provisório e as decisões. Spec: situação "implementada". Memória `pendencias-dev-simulador`: carrinho no navegador é provisório (ir ao banco).
