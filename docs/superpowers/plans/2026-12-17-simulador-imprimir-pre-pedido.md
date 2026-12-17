# Imprimir o pré-pedido pela consulta — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pôr no cabeçalho do pré-pedido selecionado um "Imprimir ▾" que abre, numa aba nova, a folha do pré-pedido no desenho da 9815.

**Architecture:** Uma rota GET nova devolve tudo de que a folha precisa num JSON só: cabeçalho, itens com peso, volume e dados da filial, contatos das filiais e prazos. Ela é só leitura e segue a regra de acesso dos outros GETs. O front agrupa e soma numa função pura (testada com os números do 44272) e desenha a folha numa página própria, que imprime sozinha, como o termo do carrinho.

**Tech Stack:** .NET 10 + Dapper (Oracle 19c), Next.js 16 + React Query, Tailwind 4 / `globals.css`.

**Spec:** `docs/superpowers/specs/2026-12-17-simulador-imprimir-pre-pedido-design.md`

## Global Constraints

- Só leitura: nenhum `INSERT`, `UPDATE`, `DELETE` ou DDL nas consultas novas (AGENTS.md).
- Os números da folha são os da 9815 (CLAUDE.md). Divergência só com entrada no `DIVERGENCIAS.md`.
- SQL em `const string` no `PrePedidoQueries.cs`, aliases sem aspas, binds na ordem (skill `new-query`).
- A tela leva `<ControlesDeExibicao />` e funciona nos dois temas. A folha IMPRESSA é sempre preto no branco, como o termo (`.pagina-termo`).
- Nenhum dado guardado no navegador. Nenhuma biblioteca nova.
- Os arquivos usam CRLF: edite com script que normaliza para LF e restaura o CRLF.
- Nada é commitado: o Gabriel commita.

## Review Focus

1. **Pré-pedido da 9815 com mais de um fornecedor:** o cabeçalho mostra `<VARIOS>`, e os blocos se agrupam por fornecedor e depois por filial, como o `ORDER BY` do tracer.
2. **Produto que não está na `PCPRODUT`, filial sem linha na `PCFILIAL` ou na `FILIAIS`, e comprador ou plano inexistentes:** a folha sai assim mesmo, com o campo vazio. As junções são externas.
3. **Pré-pedido de outra filial (fora do token) ou número inexistente:** 404, sem dizer que existe, igual ao `/itens`.
4. **Pré-pedido cancelado:** imprime, com a faixa "CANCELADO".
5. **Totais:** soma dos valores crus, arredondada só no fim. Somar os valores já arredondados erra o centavo.

Cada linha tem um teste na tarefa dona: 1, 4 e 5 na Tarefa 2; 2 e 3 na Tarefa 1.

---

### Task 1: A rota de leitura da impressão (API)

**Files:**
- Modify: `api-new-kpi/Infrastructure/Persistence/Queries/PrePedidoQueries.cs`
- Create: `api-new-kpi/Domain/Entities/ImpressaoDoPrePedido.cs`
- Modify: `api-new-kpi/Domain/Interfaces/IPrePedidoRepository.cs`
- Modify: `api-new-kpi/Infrastructure/Persistence/Repositories/PrePedidoRepository.cs`
- Modify: `api-new-kpi/Application/Features/SimuladorPreco/Dtos/PrePedidoDtos.cs`
- Modify: `api-new-kpi/Application/Features/SimuladorPreco/PrePedidoService.cs`
- Modify: `api-new-kpi/Controllers/SimuladorPrecoController.cs`
- Modify: `docs/rotinas/simulador-preco/SCHEMA_BANCO.md` (leituras da rota nova)
- Test: `docs/rotinas/simulador-preco/validacao/sp73_impressao_do_pre_pedido.mjs` (seção 1)

**Interfaces:**
- Produces (JSON, camelCase) — `GET /api/simulador-preco/pre-pedidos/{numero}/impressao`:
  - `ImpressaoDoPrePedidoDto(long CodPrePedido, string Posicao, DateTime? DtLanc, string Comprador, string FornecedorDoCabecalho, string Prazo, IReadOnlyList<string> Obs, IReadOnlyList<PrazoDaFilialLidoDto> Prazos, IReadOnlyList<ItemDaImpressaoDto> Itens, IReadOnlyList<ContatoDaFilialDto> Contatos)`
  - `ItemDaImpressaoDto(int NroItem, int CodProd, string? Descricao, string CodFilial, string? RazaoFilial, string? CnpjFilial, int? CodFornec, string? Fornecedor, decimal QtPedida, decimal PrNet, decimal PrCompra, decimal PesoBruto, decimal Volume, decimal BnfDin, decimal BnfMerc, decimal PrFinal)`. `PesoBruto` e `Volume` já vêm multiplicados pela quantidade, como no tracer.
  - `ContatoDaFilialDto(string CodFilial, string? Fantasia, string? Contato, string? EmailAgendamento, string? EmailXml)`
  - Valores do cabeçalho:
    - `Comprador` = "183 - PEDRO VB" (código, " - ", nome), ou "" sem comprador.
    - `Prazo` = "{PL.DESCRICAO} dias", ou "" fora da `PCPARCELASC`.
    - `FornecedorDoCabecalho` = "1-COLGATE-PALMOLIVE COMERCIAL LTDA", ou "<VARIOS>" com mais de um fornecedor nos produtos.
    - `Obs` = as `OBS1` a `OBS4` não vazias, com `Trim`.
- Produces (C#): `IPrePedidoRepository.ImpressaoAsync(long numero, CancellationToken ct) : Task<DadosDaImpressao?>`. Devolve `null` sem cabeçalho. `PrePedidoService.ImpressaoAsync(long numero, IReadOnlyList<string> filiaisDoToken, CancellationToken ct) : Task<Result<ImpressaoDoPrePedidoDto>>`.

- [ ] **Step 1: Write the failing test.** Crie a `sp73` com a seção 1, uma guarda de código que lê os arquivos como texto, no padrão da sp70 seção 1. Conferências:
  - `PrePedidoQueries.cs` tem `ImpressaoCabecalho`, `ImpressaoItens` e `ImpressaoContatos`.
    - As colunas do tracer estão lá: `PESOBRUTO`, `VOLUME`, `BNFDIN`, `BNFMERC`, `CNPJ`, `RAZAO`, `NOMEREMETENTE`, `EMAILREMETENTE`, `EMAIL`, `FANTASIA`.
    - O `ORDER BY` dos itens é `fornecedor, TO_NUMBER(codfilial), descricao`.
    - As junções da `PCPRODUT`, `FILIAIS`, `PCFORNEC`, `PCEMPR` e `PCPARCELASC` usam `(+)` (Review Focus 2).
    - O trecho entre `ImpressaoCabecalho` e o fim de `ImpressaoContatos` não tem `INSERT`, `UPDATE`, `DELETE`, `MERGE` nem DDL.
  - O controller tem `[HttpGet("pre-pedidos/{numero:long}/impressao")]`, com `PodeAbrir()` (403) e `NotFound` na falha.
  - O `ImpressaoAsync` do serviço chama `VisivelAsync` antes do repositório, e `numero <= 0` dá `NaoEncontrado` (Review Focus 3).
  - O DTO `ImpressaoDoPrePedidoDto` existe com os 10 campos na ordem acima.

- [ ] **Step 2: Run it and watch it fail.**
  Run: `node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp73_impressao_do_pre_pedido.mjs`
  Expected: FAIL nas conferências da seção 1.

- [ ] **Step 3: Implement the queries.**
  - **`ImpressaoCabecalho`** (bind `:pNum`): o `SELECT` da `Lista` restrito ao número, com junções `(+)` no comprador e no plano. Inclui `POSICAO`, `DTLANC`, `OBS1`..`OBS4`, `CODCOMPRADOR`, `NOME`, a descrição do plano e o `Fornec_Cabecalho` (o `CASE` do tracer).
  - **`ImpressaoItens`** (bind `:pNum`): a consulta de itens do tracer, com `(+)` na `PCPRODUT`, `PCFORNEC` e `FILIAIS`. Só as colunas do DTO. Em `PESOBRUTO` e `VOLUME`, `NVL(...,0)` antes de multiplicar.
  - **`ImpressaoContatos`** (bind `:pNum`): a última consulta do tracer, ordenada por `TO_NUMBER(codigo)`.

- [ ] **Step 4: Implement entities, repository, service, DTOs and route.**
  - Entidades: `class` com `init` (`CabecalhoDaImpressao`, `ItemDaImpressao`, `ContatoDaFilial`) e `record DadosDaImpressao(Cabecalho, Itens, Contatos)`.
  - Repositório: as três consultas numa conexão só, com `commandTimeout: TempoLimiteSegundos`.
  - Serviço:
    - confere `VisivelAsync` primeiro, como o `ItensAsync`;
    - busca os prazos com `PrazosAsync([numero])` e monta com `PrazosLidos`;
    - faz `Trim` em código de filial, descrições e e-mails.
  - Controller: espelha o `ItensDoPrePedido`.
  - `SCHEMA_BANCO.md`: uma linha na tabela de leituras da consulta para cada objeto da rota nova (`TAB_PRE_PEDIDO_CAB/ITEM/PRAZO`, `PCPRODUT`, `PCFORNEC`, `PCEMPR`, `PCPARCELASC`, `FILIAIS`, `PCFILIAL`), todas como leitura.

- [ ] **Step 5: Run the test and the build.**
  Run: o comando do Step 2, e `dotnet build api-new-kpi -p:OutDir=<scratchpad>/build/`
  Expected: sp73 seção 1 passa; build com 0 erros (só os avisos NU190x de antes).

### Task 2: O agrupamento e as somas da folha (front, função pura)

**Files:**
- Modify: `client-new-kpi/types/pre-pedido.ts` (espelha os 3 DTOs: `ImpressaoDoPrePedido`, `ItemDaImpressao`, `ContatoDaFilial`)
- Create: `client-new-kpi/lib/impressaoDoPrePedido.ts`
- Test: `sp73` seção 2

**Interfaces:**
- Consumes: os tipos espelhados da Tarefa 1.
- Produces:
  - `folhaDoPrePedido(d: ImpressaoDoPrePedido): FolhaMontada`
  - `FolhaMontada = { cancelado: boolean; fornecedores: BlocoDoFornecedor[]; totalFinal: Totais; total: number }`
  - `BlocoDoFornecedor = { codFornec: number | null; fornecedor: string; filiais: BlocoDaFilial[] }`
  - `BlocoDaFilial = { codFilial; razao; cnpj; prazo: string | null; itens: LinhaDaFolha[]; totais: Totais }`
  - `LinhaDaFolha = ItemDaImpressao & { vlTotal: number; subTotal: number }`
  - `Totais = { vlTotal; peso; volume; bnfDin; bnfMerc; subTotal }`
  - Formatos: `preco6(n)` dá "7,219838"; `valor2(n)` dá "1.371,63"; `qtd(n)` dá "100".

- [ ] **Step 1: Write the failing test** (seção 2, com os números da foto do 44272).
  - **Fixture:** 6 itens (nroItem 1–6; filiais "7" e "12"; produtos 65118, 65121, 65122).
    - Filial 7: prNet e prCompra 7.219838 / 2.567834 / 3.928614; peso 19.92 / 5.92 / 10.21; volume 0.04 / 0.01 / 0.02.
    - Filial 12: prNet 5.781406 / 1.945695 / 3.327364; prCompra 7.2198 / 2.429777 / 4.1552; peso e volume iguais aos da 7.
    - Em todos: qt 100; prFinal = prCompra.
  - **Por filial:**
    - `totais` da filial 7: vlTotal 1371.63, peso 36.04, volume 0.07, subTotal 1371.63 (`valor2`).
    - Da filial 12: vlTotal 1380.48, subTotal 1380.48.
  - **Total final:** vlTotal 2752.11, peso 72.08, volume 0.14 e `total` 2752.11.
  - **Ordem:**
    - dentro da filial, por descrição: "…1X180GR", "…1X50GR", "…1X90GR";
    - filial "12" antes de "27", em ordem numérica e não de texto.
  - **Review Focus 1:** dois fornecedores dão dois `BlocoDoFornecedor`, em ordem de nome.
  - **Review Focus 4:** `posicao: "C"` dá `cancelado: true`; "L", "E" e "B" dão `false`.
  - **Review Focus 5:** três itens de 0.333333 × 1 somam `valor2` "1,00", e não 0,99.
  - **Prazo:**
    - `prazo` vem `null` em todas as filiais quando os prazos têm um plano só, ou quando não há linhas;
    - com planos diferentes, cada filial recebe a descrição do seu prazo;
    - uma filial sem linha de prazo recebe `d.prazo`, o do cabeçalho (P5).
  - **Formatos:** `preco6(7.219838)` "7,219838"; `valor2(1371.63)` "1.371,63"; `qtd(100)` "100".

- [ ] **Step 2: Run it and watch it fail.** Mesmo comando. Expected: FAIL no import de `@/lib/impressaoDoPrePedido.ts`.

- [ ] **Step 3: Implement `lib/impressaoDoPrePedido.ts` and the types.**
  - Some os valores crus e arredonde só ao formatar.
  - `valor2` e `preco6` usam `Intl.NumberFormat("pt-BR")` com 2 e 6 casas fixas.
  - Ordene os itens por fornecedor (nome), `Number(codFilial)` e descrição (`localeCompare` "pt-BR").

- [ ] **Step 4: Run.** Expected: sp73 seções 1 e 2 passam.

### Task 3: A página da folha (front)

**Files:**
- Create: `client-new-kpi/hooks/useImpressaoDoPrePedido.ts`
- Create: `client-new-kpi/components/simulador-preco/FolhaDoPrePedido.tsx`
- Create: `client-new-kpi/app/simulador-preco/pre-pedidos/imprimir/page.tsx`
- Modify: `client-new-kpi/app/globals.css` (bloco `.folha-pp-*`, ao lado do bloco do termo)
- Test: `sp73` seção 3 (guarda de código)

**Interfaces:**
- Consumes: `folhaDoPrePedido`, `preco6`, `valor2` e `qtd` (Tarefa 2), e a rota (Tarefa 1).
- Produces: a rota de tela `/simulador-preco/pre-pedidos/imprimir?numero=N`.

- [ ] **Step 1: Write the failing test** (seção 3).
  - **A página:**
    - existe;
    - usa `useSearchParams` dentro de `<Suspense>`;
    - tem `<ControlesDeExibicao />`;
    - escreve `@page { size: 297mm 210mm`;
    - chama `window.print()` uma vez só, guardado por `useRef`;
    - não toca `localStorage`.
  - **O hook** pede `/pre-pedidos/${...}/impressao`, com a base na chave.
  - **A folha:**
    - tem os rótulos da 9815: "Pré-Pedido", "Nro:", "Fornecedor:", "Comprador:", "Prazo", "TOTAL", "FIL:", "CNPJ:", "COMPRA", "BONIFIC", "FINAL", "QDE", "Pr.NET", "Pr.Unit", "Vl.Total", "Peso(kg)", "Volume", "Din", "Merc", "Preço", "SubTotal", "TOTAL DA FIL:", "TOTAL FINAL", "**Observações:", "Gentileza solicitar agendamento no departamento de RM", "Contato", "Email Agendamento", "Email XML";
    - mostra "CANCELADO" quando `cancelado`.
  - **O `globals.css`** tem `body:has(.pagina-folha-pp)` dentro de `@media print`, com fundo branco.

- [ ] **Step 2: Run and watch it fail.** Expected: FAIL na seção 3.

- [ ] **Step 3: Implement.**
  - **A página** segue a `termo/page.tsx`:
    - barra `nao-imprime` com o título "Pré-pedido N", o estado (carregando, não encontrado, pronto), `<ControlesDeExibicao />` e o botão "Imprimir / salvar PDF";
    - imprime sozinha 300 ms depois de os dados chegarem.
  - **A folha**, A4 deitada (`@page { size: 297mm 210mm; margin: 8mm 8mm 12mm; }`):
    - faixa cinza "Pré-Pedido";
    - caixa do cabeçalho com "Nro:" em vermelho, fornecedor, comprador, prazo e "TOTAL R$";
    - linha "Fornec:", depois um bloco por filial (com o prazo da filial quando houver), depois "TOTAL FINAL", observações e o quadro de agendamento.
  - **Rodapé:** na margem do `@page`, `@bottom-left` com a data e hora da abertura e `@bottom-right` com `"Página " counter(page) " / " counter(pages)`.
  - **Cores e quebras:**
    - na tela, as cores do tema; no papel, preto no branco, com o cinza e o vermelho da 9815;
    - `break-inside: avoid` nas linhas.

- [ ] **Step 4: Run** sp73 completa, `npx tsc --noEmit` e `npx eslint` nos arquivos novos. Expected: tudo passa, sem erros.

### Task 4: O botão "Imprimir ▾" na consulta, docs e conferência na tela

**Files:**
- Create: `client-new-kpi/components/simulador-preco/MenuImprimirPrePedido.tsx`
- Modify: `client-new-kpi/app/simulador-preco/pre-pedidos/page.tsx`
- Modify: `docs/rotinas/simulador-preco/DIVERGENCIAS.md`, `docs/rotinas/simulador-preco/CALCULADORA_RTC.md`
- Test: `sp73` seção 4

**Interfaces:**
- Consumes: a rota de tela da Tarefa 3.
- Produces: `MenuImprimirPrePedido({ numero: number })`.

- [ ] **Step 1: Write the failing test** (seção 4).
  - **O menu:**
    - tem "Imprimir", "Pré-pedido" e "Termo de negociação";
    - abre `/simulador-preco/pre-pedidos/imprimir?numero=` com `"_blank"` e `noopener`;
    - deixa o item do termo `disabled`, com um `title` que diz que ele depende da spec do termo.
  - **A consulta:** a `pre-pedidos/page.tsx` monta `<MenuImprimirPrePedido` dentro do `header` dos itens, antes do "Alterar".
  - **A divergência:** o `DIVERGENCIAS.md` tem a entrada "Prazo por filial na impressão do pré-pedido".

- [ ] **Step 2: Run and watch it fail.**

- [ ] **Step 3: Implement.**
  - **O menu** copia o padrão do `MenuMais` da `BarraDeAcoes`: fecha com clique fora e com Esc, usa `role="menu"` e fica alinhado à direita.
  - **A divergência** é a entrada 18: com planos diferentes, a barra "FIL:" mostra o prazo da filial, e o cabeçalho mantém o do cabeçalho, como a 9815.
  - **O `CALCULADORA_RTC.md`** ganha uma seção curta.

- [ ] **Step 4: Run** a suíte inteira (`suite.sh`), `tsc` e `eslint`. Expected: 36/36 arquivos, sem erros.

- [ ] **Step 5: Conferir na tela, com a API do Gabriel na homologação.** Na consulta:
  - abrir um pré-pedido de duas filiais pelo "Imprimir ▾ → Pré-pedido";
  - conferir a folha contra a foto da 9815 do mesmo número (somas e ordem);
  - conferir os dois temas na tela;
  - conferir o "Termo de negociação" desligado.

  O papel (rodapé com página x / y) o Gabriel confere na prévia de impressão.
