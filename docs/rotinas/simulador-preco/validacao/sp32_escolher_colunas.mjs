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

// ── 1. O catálogo: 56 colunas depois da do produto, posições 2–57 sem buraco ──
eq(COLUNAS_DA_GRADE.length, 56, "56 colunas depois da do produto (com o custo médio e o G. dia, 18/12/2026, a Qt unid. cx e os preços revista e oferta, 23/12/2026)");
eq(COLUNAS_DA_GRADE.map((c) => c.posicao), Array.from({ length: 56 }, (_, i) => i + 2), "posições 2 a 57, em ordem");
eq(new Set(COLUNAS_DA_GRADE.map((c) => c.id)).size, 56, "ids sem repetição");
// O giro e as duas coberturas no fim das Vendas (spec 2026-12-17-simulador-giro-e-cobertura).
eq(COLUNAS_DA_GRADE.filter((c) => c.posicao >= 15 && c.posicao <= 18).map((c) => [c.posicao, c.id, c.rotulo]),
  [[15, "giroMes", "G. Mês"], [16, "giroDia", "G. dia"], [17, "cobertura", "Cobe 3 m fechados"], [18, "coberturaRitmo", "Cobe ritmo"]],
  "G. Mês (15), G. dia (16), Cobe 3 m fechados (17) e Cobe ritmo (18) fecham o grupo Vendas");
// A alíquota efetiva antes do valor de cada tributo (Gabriel, 14/12/2026).
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "reforma").map((c) => [c.id, c.rotulo]),
  [["situacaoRfb", "Situação RFB"], ["cbsPct", "CBS %"], ["cbsReforma", "CBS (R$)"], ["ibsPct", "IBS %"], ["ibs", "IBS (R$)"],
   ["net", "NET depois reforma"], ["gross", "GROSS depois reforma"], ["difValor", "Dif. (R$)"], ["difPct", "Dif. (%)"]],
  "Reforma: a CBS % antes da CBS (R$) e o IBS % antes do IBS (R$)");
eq(COLUNAS_DA_GRADE.find((c) => c.posicao === 29)?.id, "carrinho", "o 🛒 é a última da Compra (29), depois da verba (R$/un)");
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "compra").map((c) => [c.id, c.rotulo]),
  [["custoCompra", "Custo de compra"], ["custoMedio", "Custo médio"], ["custoNet", "NET (sem ST)"], ["stEntrada", "ST entrada"], ["qtUnitCx", "Qt unid. cx"], ["qtdNegociada", "Qtd. negociada"],
   ["qtdBonificada", "Qtd. bonificada"], ["verbaPct", "Verba %"], ["baseVerba", "Base da verba"], ["verba", "Verba (R$/un)"], ["carrinho", "Carrinho (🛒)"]],
  "Compra: o custo médio logo depois do custo (18/12/2026); o NET (sem ST) e o ST entrada depois do custo (10/12/2026); a Qt unid. cx antes da negociada (23/12/2026); verba % e base entre a bonificada e a verba (R$/un); o 🛒 por último");
eq(GRUPOS_DA_GRADE.map((g) => [g.id, g.primeira, g.ultima]), [
  ["identificacao", 2, 6], ["estoque", 7, 10], ["vendas", 11, 18], ["compra", 19, 29], ["entrada", 30, 35],
  ["custo", 36, 38], ["saida", 39, 44], ["preco", 45, 48], ["reforma", 49, 57],
], "os grupos e as posições (as mesmas das faixas do globals.css)");
for (const c of COLUNAS_DA_GRADE) {
  const g = GRUPOS_DA_GRADE.find((x) => x.id === c.grupo);
  ok(g && c.posicao >= g.primeira && c.posicao <= g.ultima, `${c.id} cai dentro do grupo ${c.grupo}`);
}
eq(COLUNAS_DA_GRADE.find((c) => c.id === "curvaAbc")?.rotulo, "Curva ABC", "a coluna 2 é a Curva ABC (antes CL. giro est.)");

// ── 2. O que fica escondido: o painel e a setinha juntos ──
eq(ordenado(posicoesEscondidas(new Set(["cst"]), nada)), [5], "CST escondido: posição 5");
eq(ordenado(posicoesEscondidas(nada, new Set(["entrada"]))), [30, 31, 32, 33, 34], "Entrada encolhida: fica o Totalizador (35)");
eq(ordenado(posicoesEscondidas(nada, new Set(["vendas"]))), [11, 12, 13, 15, 16, 17, 18], "Vendas encolhida: fica o mês corrente (14); G. Mês, G. dia e as coberturas somem junto");
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "vendas").map((c) => c.id),
  ["vendasMes3", "vendasMes2", "vendasMes1", "vendasMes0", "giroMes", "giroDia", "cobertura", "coberturaRitmo"],
  "Vendas do mais antigo ao corrente (Gabriel, 03/12/2026), depois o G. Mês, o G. dia (18/12) e as duas coberturas (17/12/2026)");
eq(ordenado(posicoesEscondidas(nada, new Set(["identificacao"]))), [3, 4, 5, 6], "Identificação encolhida: fica a Curva ABC (2)");
eq(ordenado(posicoesEscondidas(nada, new Set(["estoque"]))), [7, 8, 9], "Estoque encolhido: fica o Estoque disp. (10)");
eq(ordenado(posicoesEscondidas(nada, new Set(["compra"]))), [20, 21, 22, 23, 24, 25, 26, 27, 28, 29], "Compra encolhida: fica o custo de compra (19); o custo médio, o NET, o ST entrada, a Qt unid. cx e o 🛒 somem junto");
eq(ordenado(posicoesEscondidas(nada, new Set(["reforma"]))), [49, 50, 51, 52, 53, 54, 56, 57], "Reforma encolhida: fica o GROSS depois reforma (55)");
eq(COLUNAS_DA_GRADE.find((c) => c.posicao === 55)?.id, "gross", "a posição 55 é o GROSS depois reforma");
ok(cssDasColunas(posicoesEscondidas(nada, new Set(["reforma"]))).includes("td:nth-child(55) { box-shadow"),
  "Reforma encolhida: a divisória do bloco vai para o GROSS");
ok(cssDasColunas(posicoesEscondidas(nada, new Set(["estoque"]))).includes("td:nth-child(10) { box-shadow"),
  "Estoque encolhido: a divisória do bloco vai para o Estoque disp.");
eq(ordenado(posicoesEscondidas(new Set(["totalEntrada"]), new Set(["entrada"]))), [30, 31, 32, 33, 34, 35],
  "Entrada encolhida E o Totalizador desmarcado: o grupo some");
eq(ordenado(posicoesEscondidas(new Set(["ipi", "cst"]), nada)), [5, 30], "duas de grupos diferentes");

// ── 3. Títulos dos grupos e o total à vista (o colSpan) ──
eq(colunasAVistaDoGrupo("identificacao", new Set([5])), 4, "Identificação sem o CST: 4");
eq(colunasAVistaDoGrupo("entrada", new Set([30, 31, 32, 33, 34, 35])), 0, "Entrada inteira escondida: 0 (o título some)");
eq(colunasAVistaDoGrupo("reforma", nada), 9, "Reforma inteira: 9");
eq(colunasAVistaDoGrupo("compra", nada), 11, "Compra inteira: 11 (com custo médio, NET, ST entrada, Qt unid. cx, verba %, base e o 🛒)");
eq(colunasAVistaDoGrupo("vendas", nada), 8, "Vendas inteira: 8 (os 4 meses, G. Mês, G. dia e as duas Cobe)");
eq(totalAVista(nada), 57, "tudo à vista: 57 (com a do produto)");
eq(totalAVista(new Set([5, 30])), 55, "duas escondidas: 55");

// ── 4. O CSS gerado ──
eq(cssDasColunas(nada), "", "nada escondido: sem CSS");
const cssDoIpi = cssDasColunas(new Set([30]));
ok(cssDoIpi.includes("tbody > tr > td:nth-child(30)") && cssDoIpi.includes("th:nth-child(30)") && cssDoIpi.includes("display: none"),
  "esconde a posição 30 (o IPI) no corpo e no cabeçalho");
ok(cssDoIpi.includes("td:nth-child(31)") && cssDoIpi.includes("--divisor-bloco"),
  "o IPI escondido passa a divisória forte para o ICMS (31), a primeira à vista");
const cssDoIcms = cssDasColunas(new Set([31]));
ok(!cssDoIcms.includes("--divisor-bloco"), "esconder do meio do grupo não mexe na divisória (a primeira continua à vista)");

// ── 5. Marcar e desmarcar (um grupo inteiro de uma vez) ──
const sem = alternarColunas(nada, ["ipi", "icmsEnt"], false);
eq([...sem].sort(), ["icmsEnt", "ipi"], "desmarcar duas");
eq([...nada], [], "o conjunto anterior não muda (estado do React)");
eq([...alternarColunas(sem, ["ipi"], true)], ["icmsEnt"], "marcar de volta uma");

console.log(`sp32: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
