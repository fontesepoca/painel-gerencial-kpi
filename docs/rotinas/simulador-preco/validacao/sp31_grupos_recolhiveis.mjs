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
import { GRUPOS_RECOLHIVEIS, alternarGrupo, alternarTodos, foraDoPadrao, rotulosDasVendas } from "@/lib/gruposRecolhiveis.ts";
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
// Identificação e Estoque desde 03/12/2026 (Gabriel: o grupo da Curva ABC "não tem a setinha… nem nome").
// A Compra também (Gabriel, 03/12/2026: "O de compra não tem também"): fica o custo de compra.
// E a Reforma (Gabriel, 03/12/2026): fica o GROSS depois reforma — a posição 42 (40 até a verba %
// e a base entrarem na Compra, 03/12/2026), no meio do grupo.
eq(GRUPOS_RECOLHIVEIS.map((g) => g.id), ["identificacao", "estoque", "vendas", "compra", "entrada", "custo", "saida", "preco", "reforma"],
  "os nove grupos, na ordem: todos menos o Produto");
// O 🛒 da linha entrou no fim da Compra (03/12/2026): tudo depois dela andou 1 posição. O NET (sem ST)
// e o ST entrada entraram depois do custo (10/12/2026, spec 2026-12-10): tudo depois andou mais 2.
eq(GRUPOS_RECOLHIVEIS.map((g) => [g.primeira, g.colunas]), [[2, 5], [7, 5], [12, 8], [20, 17], [37, 6], [43, 4], [47, 6], [53, 4], [57, 9]],
  "posições (nth-child) e tamanhos: Identificação 2–6, Estoque 7–11, Vendas 12–19, Compra 20–36 (17 desde 28/12/2026: camadas e paletes), Entrada 37–42, Custo 43–46 (4 desde 28/12/2026: IBS e verba no lugar da Base CBS), Saída 47–52, Preço 53–56, Reforma 57–65");
eq(GRUPOS_RECOLHIVEIS.map((g) => g.fica), ["primeira", 10, 15, "primeira", "ultima", "ultima", "ultima", 54, 63],
  "Identificação (Curva ABC) e Compra (custo de compra) ficam com a primeira; o Estoque com o disponível (10, desde o Próx. venc. de 28/12/2026); Vendas com o mês corrente (15); a Reforma com o GROSS (63, desde as Camadas e os Paletes negociados, 28/12/2026); os outros com a última");
// O "+/−" de todos, ao lado do botão de colunas (Gabriel, 03/12/2026): tudo aberto → encolhe todos;
// qualquer um encolhido → abre todos.
eq([...alternarTodos(new Set())].sort(), GRUPOS_RECOLHIVEIS.map((g) => g.id).sort(), "tudo aberto: encolhe os nove");
eq([...alternarTodos(new Set(["custo"]))], [], "um encolhido: abre todos");
eq([...alternarTodos(alternarTodos(new Set()))], [], "duas vezes: volta tudo aberto");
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
