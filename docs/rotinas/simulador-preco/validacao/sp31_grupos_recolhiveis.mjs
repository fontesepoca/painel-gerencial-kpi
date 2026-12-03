/**
 * sp31: os grupos que encolhem, o aviso do menu Filtros e os títulos das vendas (specs 2026-12-02-
 * simulador-grupos-recolhiveis, -menu-de-filtros e -vendas-por-mes) — `client-new-kpi/lib/
 * gruposRecolhiveis.ts`.
 *
 * O que esconder (setinha + painel de colunas), os colSpan e o CSS são testados no sp32 desde
 * 03/12/2026. Sem banco e sem rede:
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp31_grupos_recolhiveis.mjs
 */
import { GRUPOS_RECOLHIVEIS, alternarGrupo, foraDoPadrao, rotulosDasVendas } from "@/lib/gruposRecolhiveis.ts";
import { GRUPOS_DA_GRADE } from "@/lib/colunasDaGrade.ts";

let conferencias = 0;
let falhas = 0;
function eq(obtido, esperado, descricao) {
  conferencias++;
  const a = JSON.stringify(obtido);
  const b = JSON.stringify(esperado);
  if (a !== b) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${b}, veio ${a}`);
  }
}

const nenhum = new Set();

// ── 1. Os grupos que encolhem, na ordem da grade, com as posições das faixas do globals.css ──
eq(GRUPOS_RECOLHIVEIS.map((g) => g.id), ["vendas", "entrada", "custo", "saida", "preco"], "os cinco grupos, na ordem");
eq(GRUPOS_RECOLHIVEIS.map((g) => [g.primeira, g.colunas]), [[11, 4], [19, 6], [25, 3], [28, 6], [34, 2]],
  "posições (nth-child) e tamanhos: Vendas 11–14, Entrada 19–24, Custo 25–27, Saída 28–33, Preço 34–35");
eq(GRUPOS_RECOLHIVEIS.map((g) => g.fica), ["ultima", "ultima", "ultima", "ultima", "ultima"],
  "todos ficam com a última: nas Vendas, o mês corrente (meses do mais antigo ao corrente desde 03/12/2026)");
// As mesmas posições do catálogo das colunas (sp32): um não pode andar sem o outro.
for (const g of GRUPOS_RECOLHIVEIS) {
  const daGrade = GRUPOS_DA_GRADE.find((x) => x.id === g.id);
  eq([daGrade?.primeira, daGrade?.ultima], [g.primeira, g.primeira + g.colunas - 1], `${g.id}: as mesmas posições de GRUPOS_DA_GRADE`);
}

// ── 2. Alternar ──
const um = alternarGrupo(nenhum, "saida");
eq([...um], ["saida"], "alternar encolhe");
eq([...nenhum], [], "alternar não muda o conjunto anterior (estado do React)");
eq([...alternarGrupo(um, "saida")], [], "alternar de novo expande");

// ── 3. O aviso do botão Filtros: Curva ABC e fora de linha (03/12/2026) ──
eq(foraDoPadrao(["A", "B", "C"], false), 0, "padrão: nada");
eq(foraDoPadrao(["A"], false), 1, "Curva ABC sem todas: 1");
eq(foraDoPadrao(["A", "B", "C"], true), 1, "fora de linha ligado: 1");
eq(foraDoPadrao(["B"], true), 2, "os dois: 2");

// ── 4. Os títulos das vendas: o mês corrente e os três anteriores, pelo calendário ──
eq(rotulosDasVendas(new Date(2026, 11, 2)), ["Dez/26", "Nov/26", "Out/26", "Set/26"], "02/12/2026");
eq(rotulosDasVendas(new Date(2027, 1, 15)), ["Fev/27", "Jan/27", "Dez/26", "Nov/26"], "a virada do ano");
eq(rotulosDasVendas(new Date(2027, 0, 31)), ["Jan/27", "Dez/26", "Nov/26", "Out/26"], "31 de janeiro não pula fevereiro nem dezembro");

console.log(`sp31: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
