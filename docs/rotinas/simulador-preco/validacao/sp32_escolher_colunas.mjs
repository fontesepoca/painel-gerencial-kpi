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

// ── 1. O catálogo: 46 colunas depois da do produto (44 até o NET e o ST entrada, 10/12/2026), posições 2–47 sem buraco ──
eq(COLUNAS_DA_GRADE.length, 46, "46 colunas depois da do produto");
eq(COLUNAS_DA_GRADE.map((c) => c.posicao), Array.from({ length: 46 }, (_, i) => i + 2), "posições 2 a 47, em ordem");
eq(new Set(COLUNAS_DA_GRADE.map((c) => c.id)).size, 46, "ids sem repetição");
eq(COLUNAS_DA_GRADE.find((c) => c.posicao === 23)?.id, "carrinho", "o 🛒 é a última da Compra (23), depois da verba (R$/un)");
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "compra").map((c) => [c.id, c.rotulo]),
  [["custoCompra", "Custo de compra"], ["custoNet", "NET (sem ST)"], ["stEntrada", "ST entrada"], ["qtdNegociada", "Qtd. negociada"],
   ["qtdBonificada", "Qtd. bonificada"], ["verbaPct", "Verba %"], ["baseVerba", "Base da verba"], ["verba", "Verba (R$/un)"], ["carrinho", "Carrinho (🛒)"]],
  "Compra: o NET (sem ST) e o ST entrada depois do custo (10/12/2026); verba % e base entre a bonificada e a verba (R$/un); o 🛒 por último");
eq(GRUPOS_DA_GRADE.map((g) => [g.id, g.primeira, g.ultima]), [
  ["identificacao", 2, 6], ["estoque", 7, 10], ["vendas", 11, 14], ["compra", 15, 23], ["entrada", 24, 29],
  ["custo", 30, 32], ["saida", 33, 38], ["preco", 39, 40], ["reforma", 41, 47],
], "os grupos e as posições (as mesmas das faixas do globals.css)");
for (const c of COLUNAS_DA_GRADE) {
  const g = GRUPOS_DA_GRADE.find((x) => x.id === c.grupo);
  ok(g && c.posicao >= g.primeira && c.posicao <= g.ultima, `${c.id} cai dentro do grupo ${c.grupo}`);
}
eq(COLUNAS_DA_GRADE.find((c) => c.id === "curvaAbc")?.rotulo, "Curva ABC", "a coluna 2 é a Curva ABC (antes CL. giro est.)");

// ── 2. O que fica escondido: o painel e a setinha juntos ──
eq(ordenado(posicoesEscondidas(new Set(["cst"]), nada)), [5], "CST escondido: posição 5");
eq(ordenado(posicoesEscondidas(nada, new Set(["entrada"]))), [24, 25, 26, 27, 28], "Entrada encolhida: fica o Totalizador (29)");
eq(ordenado(posicoesEscondidas(nada, new Set(["vendas"]))), [11, 12, 13], "Vendas encolhida: fica o mês corrente (14, o último desde 03/12/2026)");
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "vendas").map((c) => c.id), ["vendasMes3", "vendasMes2", "vendasMes1", "vendasMes0"],
  "Vendas do mais antigo ao corrente: Set, Out, Nov, Dez (Gabriel, 03/12/2026)");
eq(ordenado(posicoesEscondidas(nada, new Set(["identificacao"]))), [3, 4, 5, 6], "Identificação encolhida: fica a Curva ABC (2)");
eq(ordenado(posicoesEscondidas(nada, new Set(["estoque"]))), [7, 8, 9], "Estoque encolhido: fica o Estoque disp. (10)");
eq(ordenado(posicoesEscondidas(nada, new Set(["compra"]))), [16, 17, 18, 19, 20, 21, 22, 23], "Compra encolhida: fica o custo de compra (15); o NET, o ST entrada e o 🛒 somem junto");
eq(ordenado(posicoesEscondidas(nada, new Set(["reforma"]))), [41, 42, 43, 44, 46, 47], "Reforma encolhida: fica o GROSS depois reforma (45)");
eq(COLUNAS_DA_GRADE.find((c) => c.posicao === 45)?.id, "gross", "a posição 45 é o GROSS depois reforma");
ok(cssDasColunas(posicoesEscondidas(nada, new Set(["reforma"]))).includes("td:nth-child(45) { box-shadow"),
  "Reforma encolhida: a divisória do bloco vai para o GROSS");
ok(cssDasColunas(posicoesEscondidas(nada, new Set(["estoque"]))).includes("td:nth-child(10) { box-shadow"),
  "Estoque encolhido: a divisória do bloco vai para o Estoque disp.");
eq(ordenado(posicoesEscondidas(new Set(["totalEntrada"]), new Set(["entrada"]))), [24, 25, 26, 27, 28, 29],
  "Entrada encolhida E o Totalizador desmarcado: o grupo some");
eq(ordenado(posicoesEscondidas(new Set(["ipi", "cst"]), nada)), [5, 24], "duas de grupos diferentes");

// ── 3. Títulos dos grupos e o total à vista (o colSpan) ──
eq(colunasAVistaDoGrupo("identificacao", new Set([5])), 4, "Identificação sem o CST: 4");
eq(colunasAVistaDoGrupo("entrada", new Set([24, 25, 26, 27, 28, 29])), 0, "Entrada inteira escondida: 0 (o título some)");
eq(colunasAVistaDoGrupo("reforma", nada), 7, "Reforma inteira: 7");
eq(colunasAVistaDoGrupo("compra", nada), 9, "Compra inteira: 9 (com NET, ST entrada, verba %, base e o 🛒)");
eq(totalAVista(nada), 47, "tudo à vista: 47 (com a do produto)");
eq(totalAVista(new Set([5, 24])), 45, "duas escondidas: 45");

// ── 4. O CSS gerado ──
eq(cssDasColunas(nada), "", "nada escondido: sem CSS");
const css24 = cssDasColunas(new Set([24]));
ok(css24.includes("tbody > tr > td:nth-child(24)") && css24.includes("th:nth-child(24)") && css24.includes("display: none"),
  "esconde a posição 24 (o IPI) no corpo e no cabeçalho");
ok(css24.includes("td:nth-child(25)") && css24.includes("--divisor-bloco"),
  "o IPI escondido passa a divisória forte para o ICMS (25), a primeira à vista");
const css25 = cssDasColunas(new Set([25]));
ok(!css25.includes("--divisor-bloco"), "esconder do meio do grupo não mexe na divisória (a primeira continua à vista)");

// ── 5. Marcar e desmarcar (um grupo inteiro de uma vez) ──
const sem = alternarColunas(nada, ["ipi", "icmsEnt"], false);
eq([...sem].sort(), ["icmsEnt", "ipi"], "desmarcar duas");
eq([...nada], [], "o conjunto anterior não muda (estado do React)");
eq([...alternarColunas(sem, ["ipi"], true)], ["icmsEnt"], "marcar de volta uma");

console.log(`sp32: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
