/**
 * sp32: escolher as colunas da grade (spec 2026-12-03-simulador-escolher-colunas) —
 * `client-new-kpi/lib/colunasDaGrade.ts`.
 *
 * O painel do canto da grade esconde qualquer coluna; a setinha dos grupos encolhe por cima. A tela
 * junta os dois numa lista de posições (nth-child) e gera um <style> com `display:none` e a
 * divisória da primeira coluna à vista de cada grupo. Sem banco e sem rede:
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp32_escolher_colunas.mjs
 */
import {
  COLUNAS_DA_GRADE,
  GRUPOS_DA_GRADE,
  alternarColunas,
  colunasAVistaDoGrupo,
  cssDasColunas,
  posicoesEscondidas,
  totalAVista,
} from "@/lib/colunasDaGrade.ts";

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
const ok = (cond, descricao) => eq(!!cond, true, descricao);
const nada = new Set();
const ordenado = (s) => [...s].sort((a, b) => a - b);

// ── 1. O catálogo: 41 colunas depois da do produto, posições 2–42 sem buraco ──
eq(COLUNAS_DA_GRADE.length, 41, "41 colunas depois da do produto");
eq(COLUNAS_DA_GRADE.map((c) => c.posicao), Array.from({ length: 41 }, (_, i) => i + 2), "posições 2 a 42, em ordem");
eq(new Set(COLUNAS_DA_GRADE.map((c) => c.id)).size, 41, "ids sem repetição");
eq(GRUPOS_DA_GRADE.map((g) => [g.id, g.primeira, g.ultima]), [
  ["identificacao", 2, 6], ["estoque", 7, 10], ["vendas", 11, 14], ["compra", 15, 18], ["entrada", 19, 24],
  ["custo", 25, 27], ["saida", 28, 33], ["preco", 34, 35], ["reforma", 36, 42],
], "os grupos e as posições (as mesmas das faixas do globals.css)");
for (const c of COLUNAS_DA_GRADE) {
  const g = GRUPOS_DA_GRADE.find((x) => x.id === c.grupo);
  ok(g && c.posicao >= g.primeira && c.posicao <= g.ultima, `${c.id} cai dentro do grupo ${c.grupo}`);
}
eq(COLUNAS_DA_GRADE.find((c) => c.id === "curvaAbc")?.rotulo, "Curva ABC", "a coluna 2 é a Curva ABC (antes CL. giro est.)");

// ── 2. O que fica escondido: o painel e a setinha juntos ──
eq(ordenado(posicoesEscondidas(new Set(["cst"]), nada)), [5], "CST escondido: posição 5");
eq(ordenado(posicoesEscondidas(nada, new Set(["entrada"]))), [19, 20, 21, 22, 23], "Entrada encolhida: fica o Totalizador (24)");
eq(ordenado(posicoesEscondidas(nada, new Set(["vendas"]))), [11, 12, 13], "Vendas encolhida: fica o mês corrente (14, o último desde 03/12/2026)");
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "vendas").map((c) => c.id), ["vendasMes3", "vendasMes2", "vendasMes1", "vendasMes0"],
  "Vendas do mais antigo ao corrente: Set, Out, Nov, Dez (Gabriel, 03/12/2026)");
eq(ordenado(posicoesEscondidas(nada, new Set(["identificacao"]))), [3, 4, 5, 6], "Identificação encolhida: fica a Curva ABC (2)");
eq(ordenado(posicoesEscondidas(nada, new Set(["estoque"]))), [7, 8, 9], "Estoque encolhido: fica o Estoque disp. (10)");
eq(ordenado(posicoesEscondidas(nada, new Set(["compra"]))), [16, 17, 18], "Compra encolhida: fica o custo de compra (15)");
eq(ordenado(posicoesEscondidas(nada, new Set(["reforma"]))), [36, 37, 38, 39, 41, 42], "Reforma encolhida: fica o GROSS depois reforma (40)");
eq(COLUNAS_DA_GRADE.find((c) => c.posicao === 40)?.id, "gross", "a posição 40 é o GROSS depois reforma");
ok(cssDasColunas(posicoesEscondidas(nada, new Set(["reforma"]))).includes("td:nth-child(40) { box-shadow"),
  "Reforma encolhida: a divisória do bloco vai para o GROSS");
ok(cssDasColunas(posicoesEscondidas(nada, new Set(["estoque"]))).includes("td:nth-child(10) { box-shadow"),
  "Estoque encolhido: a divisória do bloco vai para o Estoque disp.");
eq(ordenado(posicoesEscondidas(new Set(["totalEntrada"]), new Set(["entrada"]))), [19, 20, 21, 22, 23, 24],
  "Entrada encolhida E o Totalizador desmarcado: o grupo some");
eq(ordenado(posicoesEscondidas(new Set(["ipi", "cst"]), nada)), [5, 19], "duas de grupos diferentes");

// ── 3. Títulos dos grupos e o total à vista (o colSpan) ──
eq(colunasAVistaDoGrupo("identificacao", new Set([5])), 4, "Identificação sem o CST: 4");
eq(colunasAVistaDoGrupo("entrada", new Set([19, 20, 21, 22, 23, 24])), 0, "Entrada inteira escondida: 0 (o título some)");
eq(colunasAVistaDoGrupo("reforma", nada), 7, "Reforma inteira: 7");
eq(totalAVista(nada), 42, "tudo à vista: 42 (com a do produto)");
eq(totalAVista(new Set([5, 19])), 40, "duas escondidas: 40");

// ── 4. O CSS gerado ──
eq(cssDasColunas(nada), "", "nada escondido: sem CSS");
const css19 = cssDasColunas(new Set([19]));
ok(css19.includes("tbody > tr > td:nth-child(19)") && css19.includes("th:nth-child(19)") && css19.includes("display: none"),
  "esconde a posição 19 no corpo e no cabeçalho");
ok(css19.includes("td:nth-child(20)") && css19.includes("--divisor-bloco"),
  "o IPI escondido passa a divisória forte para o ICMS (20), a primeira à vista");
const css20 = cssDasColunas(new Set([20]));
ok(!css20.includes("--divisor-bloco"), "esconder do meio do grupo não mexe na divisória (a primeira continua à vista)");

// ── 5. Marcar e desmarcar (um grupo inteiro de uma vez) ──
const sem = alternarColunas(nada, ["ipi", "icmsEnt"], false);
eq([...sem].sort(), ["icmsEnt", "ipi"], "desmarcar duas");
eq([...nada], [], "o conjunto anterior não muda (estado do React)");
eq([...alternarColunas(sem, ["ipi"], true)], ["icmsEnt"], "marcar de volta uma");

console.log(`sp32: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
