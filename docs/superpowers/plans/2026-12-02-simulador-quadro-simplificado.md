# Quadro do produto simplificado + "Modo auditoria" — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o quadro do produto abre numa cascata simples (Custo → Formação → Por fora → Resultado), com os campos em três linhas (Entrada / Custo / Saída), e um botão "Modo auditoria" mostra as tabelas de hoje.

**Architecture:** uma função pura `cascataDoPreco` (em `lib/`) reorganiza o `ReformaDaLinha` calculado — o mesmo que o `MemoriaReforma` já recebe — em linhas; um componente a desenha. Nenhuma conta muda: `lib/precoReforma.ts` não é tocado.

**Tech Stack:** Next.js 16, React 19, TypeScript strict, Tailwind 4; testes `.mjs` com `--experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-12-02-simulador-quadro-simplificado-design.md` (aprovada 02/12/2026).

## Global Constraints

- Branch `feat/calculadora-preco-rtc`; **só o Gabriel commita** (os passos de commit são "avisar o ponto de commit").
- `lib/precoReforma.ts` não muda; a sp21 continua passando sem ajuste.
- Renomeações nas DUAS visões: "Valor (R$)", "% do Preço", "Custo após créditos antigos", "Preço de Venda" + selo do cenário.
- Visão padrão = simplificada; a escolha do modo não é guardada.
- Quadro sem rolagem (o `overflow-auto` só de reserva); todo efeito nos dois temas.
- Valores com 4 casas na tela (`formatarValor4`); "% do Preço" sobre o preço de venda final.
- Biblioteca nova: nenhuma.

## Review Focus

1. **A cascata fecha** com bonificação, verba (NET e GROSS), IPI, frete e PIS/COFINS ativos — soma das linhas = subtotal (tolerância 0,000001). Teste: Task 1.
2. **Sem preço** (índice ≤ 0, base da verba não escolhida): sem linha de resultado e com o motivo; nada lança. Teste: Task 1.
3. **Simples e CST sem crédito:** créditos zerados aparecem como 0,0000, a cascata fecha. Teste: Task 1.
4. **A auditoria não muda** além das renomeações: diff do `MemoriaReforma` só nos rótulos e na faixa extraída. Conferência: Task 2.
5. **Expandir um de cada vez** e por teclado (Enter/Espaço, `aria-expanded`). Conferência: Task 3 (print).

---

### Task 1: `cascataDoPreco` + sp29

**Files:**
- Create: `client-new-kpi/lib/cascataDoPreco.ts`
- Create: `docs/rotinas/simulador-preco/validacao/sp29_cascata_do_preco.mjs`

**Interfaces:**
- Consumes: `ReformaDaLinha` (`lib/reformaDaLinha.ts`) no caso `"calculado"`; `regraDoCst`, `MOTIVO_SEM_PRECO` (`lib/precoReforma.ts`).
- Produces:
  ```ts
  export type EtapaDaCascata = "custo" | "formacao" | "porFora" | "resultado";
  export interface LinhaDaCascata {
    id: string;                 // "custoCompra", "ipiFrete", "bonificacao", "verba", "creditos", "custoLiquido", "margem", "icmsSaida", "pisCofinsSaida", "precoBase", "cbsIbs", "st", "precoVenda"
    etapa: EtapaDaCascata;
    sinal: "+" | "−" | "=" | "";
    rotulo: string;             // sem o sinal: "Créditos de impostos (ICMS + CBS + IBS)"
    dica?: string;
    aliquota: number | null;    // em %, ou nulo ("—")
    valor: number | null;       // com o sinal da conta (créditos/bonificação/verba negativos)
    detalhes?: LinhaDaCascata[];// só em "bonificacao", "creditos" e "cbsIbs"
  }
  export interface Cascata { linhas: LinhaDaCascata[]; precoVenda: number | null; motivoSemPreco: string | null }
  export function cascataDoPreco(reforma: Extract<ReformaDaLinha, { caso: "calculado" }>): Cascata;
  ```

- [ ] **Step 1: sp29 que falha.** Casos (montar o `ReformaDaLinha` calculado com `calcularReforma` sobre a linha base da sp21 — custo 10, ICMS 12%, margem 21,5%, ICMS saída 12%, cenário 2027 — e variações):
  - ids na ordem da spec; `ipiFrete` ausente com IPI e frete 0 e presente com IPI 10%; `bonificacao` presente com bonificada 0 (valor 0) e com 100/10 (valor = precoMedio − custo < 0); `pisCofinsSaida` ausente com PIS/COFINS inativo.
  - **fecha:** custoCompra + ipiFrete + bonificacao + verba + creditos ≈ custoLiquido; custoLiquido + margem + icmsSaida + pisCofinsSaida ≈ precoBase; precoBase + cbsIbs + st ≈ precoVenda = `resultado.precoNovo` (|Δ| ≤ 1e-6), com bonificação 100/10, verba 5% NET e 5% GROSS, IPI 10%, frete 2%, PIS/COFINS ativo.
  - detalhes de `creditos` somam o valor da linha (ICMS, PIS, COFINS, CBS, IBS est., IBS mun.); `cbsIbs` = CBS + IBS est. + IBS mun.
  - alíquota de `creditos` = −créditos ÷ preço médio × 100 (ver lembrete do Gabriel).
  - Simples / CST "999"-sem-crédito: créditos CBS/IBS 0, fecha.
  - sem preço (margem 90): `precoVenda` nulo, `motivoSemPreco` = `MOTIVO_SEM_PRECO.indice`, sem linha `precoVenda`, nada lança.
- [ ] **Step 2: rodar** `node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp29_cascata_do_preco.mjs` → FALHA na importação.
- [ ] **Step 3: implementar** reaproveitando as fórmulas de exibição do `MemoriaReforma` (fator da bonificação, `parteDoIbs`, `saida(pct)`) — mover essas fórmulas para a lib e o `MemoriaReforma` passar a usá-las é permitido (DRY), desde que a auditoria mostre os mesmos números.
- [ ] **Step 4:** sp29 passa; sp21 passa sem mudança.
- [ ] **Step 5:** avisar o ponto de commit.

### Task 2: faixa NET/GROSS própria + renomeações na auditoria

**Files:** Modify `client-new-kpi/components/simulador-preco/MemoriaReforma.tsx`; Create `client-new-kpi/components/simulador-preco/FaixaNetGross.tsx`.

- [ ] **Step 1:** extrair a faixa NET/GROSS (antes e depois) para `FaixaNetGross({ reforma: ReformaDaLinha calculado })`, sem mudar o visual.
- [ ] **Step 2:** renomear na auditoria: cabeçalhos "R$ sobre preço final" → "Valor (R$)", "% sobre preço final" → "% do Preço"; "= Base RTC entrada (V)" → "= Custo após créditos antigos (V)"; "= Preço depois reforma (AR)" → "= Preço de Venda (AR)" com `SeloDoCenario` compacto ao lado (Q4).
- [ ] **Step 3:** `npx tsc --noEmit` + eslint limpos; `git diff` do `MemoriaReforma`: só rótulos e a faixa extraída.
- [ ] **Step 4:** avisar o ponto de commit.

### Task 3: componente da cascata

**Files:** Create `client-new-kpi/components/simulador-preco/CascataDoPreco.tsx`.

- [ ] **Step 1:** `CascataDoPreco({ reforma, rotuloDoCenario, natureza })`: casos ≠ "calculado" mostram os mesmos avisos do `MemoriaReforma` (reaproveitar o `Corpo` de aviso, exportado); "calculado" → uma `<table className="table-fixed">` com colunas Item · Alíquota · Valor (R$) · % do Preço; faixas de etapa (1. Custo, 2. Formação, 3. Por fora, Resultado) com as cores da grade (verde, vermelho, azul, verde do preço); subtotais em negrito; linha de resultado com `SeloDoCenario` compacto; sem preço → a linha mostra o motivo.
- [ ] **Step 2:** expandir: linha com `detalhes` vira `button` na célula do item, `aria-expanded`, Enter/Espaço; estado `aberta: string | null` (uma por vez); sublinhas recuadas, texto secundário.
- [ ] **Step 3:** tsc + eslint limpos.

### Task 4: quadro — campos em três linhas e o botão

**Files:** Modify `client-new-kpi/components/simulador-preco/QuadroSimulacao.tsx`.

- [ ] **Step 1:** estado `auditoria` (falso ao abrir). Botão "Modo auditoria" / "Visão simplificada" no cabeçalho, antes do Cancelar, `aria-pressed`.
- [ ] **Step 2:** os campos do produto da consulta em três linhas rotuladas — **Entrada** (Custo, IPI, ICMS ent., Red. ICMS, PIS, COFINS, Frete FOB), **Custo** (CBS, Qtd. negociada, Qtd. bonificada, Bonif. crédito?, Verba %, Base verba, Verba R$/un, Totais da negociação), **Saída** (Margem, ICMS saída, ST) —; o rótulo da linha com a cor da faixa; PIS e COFINS com a dica "vale também na saída". Mesmo `Campo`, mesmo estado embaixo do campo. Produto novo: formulário de hoje.
- [ ] **Step 3:** corpo: simplificada = `CascataDoPreco` (até ~56rem) + `FaixaNetGross` ao lado; auditoria = `MemoriaReforma` (com a faixa). Sem rolagem.
- [ ] **Step 4:** tsc + eslint; sp13, sp21, sp24, sp28, sp29 passam. Pedir ao Gabriel prints com a Leitura ampliada: simplificada (com um detalhe aberto) e auditoria, nos dois temas.
- [ ] **Step 5:** registrar no `CALCULADORA_RTC.md` (seção "Quadro simplificado") e marcar a spec como implementada; avisar o ponto de commit; **lembrar o Gabriel da alíquota dos créditos**.
