# Tabela gabarito do Relatório Pré-Compra — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** um item "Tabela gabarito" no menu ⋯ da grade abre um painel lateral que explica, em linguagem de comprador, cada campo e cada conta do Relatório Pré-Compra.

**Architecture:** o texto mora num arquivo só (`lib/gabaritoDoRelatorio.ts`), com uma lista por aba e uma função de busca pura. Um componente de painel, no molde do `Carrinho.tsx`, mostra as listas. Os textos que a grade já tem em hover (meses, GMês, Cob., Cob. ritmo) passam a ser constantes em `lib/coberturaDoEstoque.ts`, usadas pela grade e pelo gabarito. Um teste-guarda (sp78) amarra o gabarito aos rótulos que o papel imprime.

**Tech Stack:** Next.js 16 + React 19, TypeScript strict, Tailwind 4 com os tokens de `app/globals.css`. Testes: scripts `node` em `docs/rotinas/simulador-preco/validacao/`.

**Spec:** `docs/superpowers/specs/2026-12-17-simulador-tabela-gabarito-design.md`

## Global Constraints

- Linguagem de comprador: nenhum nome de tabela/coluna do banco (`PC…`, `TAB_…`), nenhum "Da 9815" / "Da grade", nenhum link para divergência.
- Um arquivo só do gabarito: `client-new-kpi/lib/gabaritoDoRelatorio.ts`.
- Dois temas; `<ControlesDeExibicao />` no painel; nada guardado no navegador (abre sempre na aba "Colunas", busca vazia).
- Painel igual ao do carrinho: véu, fecha no clique fora, no Esc e no "Voltar à simulação"; < 768px ocupa a largura toda; rolagem dentro.
- Nenhuma biblioteca nova. O Gabriel commita: nenhum passo de commit.
- Exemplo das contas: 65118/7 em produção — Disp 11.355; meses 876 / 1.392 / 2.988; dezembro até ontem 1.524; GMês 1.752; 12 de 21 dias úteis; Ritmo 2.667; Cob 6,5 m; Cob.R 4,3 m.

## Review Focus

1. Busca escrita em outra aba (comprador está em "Cabeçalho e produto" e digita "cob"): deve achar Cob. e Cob.R. **Regra deste plano:** com busca preenchida, a tabela mostra os campos de TODAS as abas de campos, com a aba de cada um; vazia, volta à aba escolhida. Teste na Task 1.
2. Busca com maiúscula e sem acento ("DISPONIVEL", "medio"): acha Disp e C.Méd.F. Teste na Task 1.
3. Painel aberto sem consulta na tela: o item do ⋯ fica habilitado e o painel abre. Guarda na Task 2.
4. Esc com o painel aberto fecha só o painel (não fecha a tela cheia da grade nem outro quadro). Conferido na tela, Task 3.
5. Rótulo novo no papel sem linha no gabarito (ou o Furo de volta): a sp78 falha. Teste na Task 1.

---

### Task 1: O texto do gabarito, a busca e o teste-guarda

**Files:**
- Create: `client-new-kpi/lib/gabaritoDoRelatorio.ts`
- Modify: `client-new-kpi/lib/coberturaDoEstoque.ts` (constantes de texto), `client-new-kpi/components/simulador-preco/TabelaSimulador.tsx` (usa as constantes)
- Test: `docs/rotinas/simulador-preco/validacao/sp78_tabela_gabarito.mjs` (roda com `--experimental-strip-types --import …/_alias.mjs`, como a sp77)

**Interfaces:**
- Produces, em `coberturaDoEstoque.ts`: `TEXTO_DO_MES`, `TEXTO_DO_GMES`, `TEXTO_DA_COBERTURA`, `TEXTO_DA_COBERTURA_NO_RITMO: string` — os hovers dos títulos da grade, em linguagem de comprador (sem "PCDIASUTEIS", sem "data mart"). A grade passa a usá-los no lugar das strings soltas e do `TITULO_DO_MES`.
- Produces, em `gabaritoDoRelatorio.ts`:
  ```ts
  export type AbaDoGabarito = "cabecalho" | "colunas" | "contas" | "cores";
  export const ABAS_DO_GABARITO: readonly { id: AbaDoGabarito; rotulo: string }[];
  // rótulos: "Cabeçalho e produto", "Colunas", "As contas", "As cores" (nessa ordem)
  export interface CampoDoGabarito { campo: string; linha: 1 | 2 | null; significado: string; explicacao: string; aba: "cabecalho" | "colunas" }
  export const CAMPOS_DO_GABARITO: readonly CampoDoGabarito[]; // cabeçalho, título do produto, colunas, linha TOTAL
  export interface ContaDoGabarito { nome: string; conta: string; exemplo: string; porque: string }
  export const CONTAS_DO_GABARITO: readonly ContaDoGabarito[]; // GMês, Cob., Ritmo, Cob.R, TOTAL
  export interface CorDoGabarito { onde: string; cor: string; quando: string }
  export const CORES_DO_GABARITO: readonly CorDoGabarito[]; // fundo das etapas + cor do número
  export function buscarCampos(busca: string): readonly CampoDoGabarito[]; // vazia → []
  export function normalizar(texto: string): string; // minúscula, sem acento
  ```
  O conteúdo vem das seções 1–6 do `RELATORIO_PRE_COMPRA.md`, reescrito para o comprador. Onde a grade tem o mesmo campo, a `explicacao` usa a constante de `coberturaDoEstoque.ts`.

- [ ] **Step 1: Escrever a sp78** com estas conferências:
  - Todo rótulo de coluna das duas linhas de rótulos do `CabecalhoDasColunas` (`BlocoDoProduto.tsx`, os `<th>` com texto, fora os meses dinâmicos `{m}`) tem um `CampoDoGabarito` com `campo` igual; os meses aparecem como "Atual", "(mês −1)", "(mês −2)", "(mês −3)".
  - Os campos do título do produto (`PesoBr`, `Repos`, `Cx`, `Palet`, `Alt`, `Las`, `Pick`, `Pis/Cof`) existem no `BlocoDoProduto.tsx` E no gabarito.
  - Nenhum `campo` é "Furo"; todo `campo` do gabarito da aba "colunas" existe como rótulo do papel ou é um dos meses, "TOTAL" ou "— (motivo)".
  - Nenhum texto (campo, significado, explicacao, conta, exemplo, porque) casa com `/\bPC[A-Z]{3,}|TAB_|Da 9815|Da grade|DIVERGENCIAS/`.
  - `buscarCampos("cob")` traz `Cob.` e `Cob.R`; `buscarCampos("DISPONIVEL")` traz `Disp`; `buscarCampos("medio")` traz `C.Méd.F`; `buscarCampos("")` é `[]`; `buscarCampos("xyz")` é `[]`.
  - `ABAS_DO_GABARITO.map(a => a.rotulo)` é `["Cabeçalho e produto", "Colunas", "As contas", "As cores"]`.
  - A conta "Cob." tem no `exemplo` "11.355 ÷ 1.752" e "6,5"; a "Cob.R", "2.667" e "4,3"; a "Ritmo", "1.524 ÷ 12 × 21".
  - `TabelaSimulador.tsx` usa `TEXTO_DO_GMES`, `TEXTO_DA_COBERTURA`, `TEXTO_DA_COBERTURA_NO_RITMO` e `TEXTO_DO_MES`, e não tem mais `const TITULO_DO_MES`.
- [ ] **Step 2: Rodar a sp78.** Expected: falha ao importar `@/lib/gabaritoDoRelatorio`.
- [ ] **Step 3: Escrever as constantes em `coberturaDoEstoque.ts`, trocar os hovers da grade por elas, e escrever `gabaritoDoRelatorio.ts`.**
- [ ] **Step 4: Rodar a sp78, a suíte inteira, `npx tsc --noEmit` e `npx eslint` nos arquivos.** Expected: sp78 verde; suíte com 39 arquivos OK; tsc e eslint limpos.

### Task 2: O painel e o item do ⋯

**Files:**
- Create: `client-new-kpi/components/simulador-preco/PainelDoGabarito.tsx`
- Modify: `client-new-kpi/components/simulador-preco/BarraDeAcoes.tsx` (`MenuMais` ganha `onAbrirGabarito`), `client-new-kpi/app/simulador-preco/page.tsx` (estado `vendoGabarito`)
- Test: `sp78_tabela_gabarito.mjs` (guardas de fonte)

**Interfaces:**
- Consumes: tudo o que a Task 1 exporta.
- Produces: `export function PainelDoGabarito({ onFechar }: { onFechar: () => void })`. `MenuMais` recebe `onAbrirGabarito: () => void`; `BarraDeAcoes` repassa a prop com o mesmo nome.

- [ ] **Step 1: Acrescentar à sp78:**
  - `PainelDoGabarito.tsx` tem `<ControlesDeExibicao`, `aria-modal="true"`, "Voltar à simulação", trata `Escape`, e começa com `useState<AbaDoGabarito>("colunas")`.
  - O painel não usa `localStorage`/`sessionStorage`.
  - `BarraDeAcoes.tsx` tem o item "Tabela gabarito" com a linha de apoio "O que é cada campo do Relatório Pré-Compra e como se calcula", ANTES do "Descartar edições", e esse item não tem `disabled`.
  - `page.tsx` renderiza `<PainelDoGabarito` sob `vendoGabarito`.
  - A mensagem sem resultado: "Nenhum campo com".
- [ ] **Step 2: Rodar a sp78.** Expected: falham as guardas novas.
- [ ] **Step 3: Escrever o painel** copiando a casca do `Carrinho.tsx` (o `fixed inset-0`, o véu, o `aria-modal`, o Esc, a largura < 768px). Dentro: título "Tabela gabarito", `ControlesDeExibicao`, a busca, as abas como botões com `aria-pressed`, e a tabela da aba (campos: Campo · O que é · Como se lê / se calcula, com "linha 1/2" ao lado do campo; contas: Conta · Como se calcula · No exemplo · Por quê; cores: Onde · Cor · Quando). Com busca preenchida, a tabela de campos de `buscarCampos` com a aba de cada linha, e as abas ficam apagadas. Mudar o `MenuMais` e o `page.tsx`.
- [ ] **Step 4: Rodar a sp78, a suíte, tsc e eslint.** Expected: tudo verde.

### Task 3: Conferência na tela e documentação

**Files:**
- Modify: `docs/rotinas/simulador-preco/RELATORIO_PRE_COMPRA.md` (uma linha no topo: a versão para o comprador está na Tabela gabarito do simulador, `lib/gabaritoDoRelatorio.ts`, e a sp78 amarra as duas)

- [ ] **Step 1: Na tela (navegador embutido, front em :3000):** abrir o ⋯ sem consulta e com consulta; abrir o painel; trocar de aba; buscar "cob" e "disponivel"; Esc fecha só o painel; nos dois temas; em 375px de largura. Expected: tudo como a spec, sem erro no console.
- [ ] **Step 2: Acrescentar a linha no `RELATORIO_PRE_COMPRA.md` e rodar a suíte.** Expected: 39 arquivos OK.
