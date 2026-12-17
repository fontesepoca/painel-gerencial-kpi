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

// ── 1. O catálogo: 51 colunas depois da do produto (48 até o GMês, a Cob. e a Cob. ritmo das Vendas, 17/12/2026), posições 2–52 sem buraco ──
eq(COLUNAS_DA_GRADE.length, 51, "51 colunas depois da do produto");
eq(COLUNAS_DA_GRADE.map((c) => c.posicao), Array.from({ length: 51 }, (_, i) => i + 2), "posições 2 a 52, em ordem");
eq(new Set(COLUNAS_DA_GRADE.map((c) => c.id)).size, 51, "ids sem repetição");
// O giro e as duas coberturas no fim das Vendas (spec 2026-12-17-simulador-giro-e-cobertura).
eq(COLUNAS_DA_GRADE.filter((c) => c.posicao >= 15 && c.posicao <= 17).map((c) => [c.posicao, c.id, c.rotulo]),
  [[15, "giroMes", "GMês"], [16, "cobertura", "Cob."], [17, "coberturaRitmo", "Cob. ritmo"]],
  "GMês (15), Cob. (16) e Cob. ritmo (17) fecham o grupo Vendas");
// A alíquota efetiva antes do valor de cada tributo (Gabriel, 14/12/2026).
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "reforma").map((c) => [c.id, c.rotulo]),
  [["situacaoRfb", "Situação RFB"], ["cbsPct", "CBS %"], ["cbsReforma", "CBS (R$)"], ["ibsPct", "IBS %"], ["ibs", "IBS (R$)"],
   ["net", "NET depois reforma"], ["gross", "GROSS depois reforma"], ["difValor", "Dif. (R$)"], ["difPct", "Dif. (%)"]],
  "Reforma: a CBS % antes da CBS (R$) e o IBS % antes do IBS (R$)");
eq(COLUNAS_DA_GRADE.find((c) => c.posicao === 26)?.id, "carrinho", "o 🛒 é a última da Compra (26), depois da verba (R$/un)");
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "compra").map((c) => [c.id, c.rotulo]),
  [["custoCompra", "Custo de compra"], ["custoNet", "NET (sem ST)"], ["stEntrada", "ST entrada"], ["qtdNegociada", "Qtd. negociada"],
   ["qtdBonificada", "Qtd. bonificada"], ["verbaPct", "Verba %"], ["baseVerba", "Base da verba"], ["verba", "Verba (R$/un)"], ["carrinho", "Carrinho (🛒)"]],
  "Compra: o NET (sem ST) e o ST entrada depois do custo (10/12/2026); verba % e base entre a bonificada e a verba (R$/un); o 🛒 por último");
eq(GRUPOS_DA_GRADE.map((g) => [g.id, g.primeira, g.ultima]), [
  ["identificacao", 2, 6], ["estoque", 7, 10], ["vendas", 11, 17], ["compra", 18, 26], ["entrada", 27, 32],
  ["custo", 33, 35], ["saida", 36, 41], ["preco", 42, 43], ["reforma", 44, 52],
], "os grupos e as posições (as mesmas das faixas do globals.css)");
for (const c of COLUNAS_DA_GRADE) {
  const g = GRUPOS_DA_GRADE.find((x) => x.id === c.grupo);
  ok(g && c.posicao >= g.primeira && c.posicao <= g.ultima, `${c.id} cai dentro do grupo ${c.grupo}`);
}
eq(COLUNAS_DA_GRADE.find((c) => c.id === "curvaAbc")?.rotulo, "Curva ABC", "a coluna 2 é a Curva ABC (antes CL. giro est.)");

// ── 2. O que fica escondido: o painel e a setinha juntos ──
eq(ordenado(posicoesEscondidas(new Set(["cst"]), nada)), [5], "CST escondido: posição 5");
eq(ordenado(posicoesEscondidas(nada, new Set(["entrada"]))), [27, 28, 29, 30, 31], "Entrada encolhida: fica o Totalizador (32)");
eq(ordenado(posicoesEscondidas(nada, new Set(["vendas"]))), [11, 12, 13, 15, 16, 17], "Vendas encolhida: fica o mês corrente (14); GMês e as coberturas somem junto");
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "vendas").map((c) => c.id),
  ["vendasMes3", "vendasMes2", "vendasMes1", "vendasMes0", "giroMes", "cobertura", "coberturaRitmo"],
  "Vendas do mais antigo ao corrente (Gabriel, 03/12/2026), depois o GMês e as duas coberturas (17/12/2026)");
eq(ordenado(posicoesEscondidas(nada, new Set(["identificacao"]))), [3, 4, 5, 6], "Identificação encolhida: fica a Curva ABC (2)");
eq(ordenado(posicoesEscondidas(nada, new Set(["estoque"]))), [7, 8, 9], "Estoque encolhido: fica o Estoque disp. (10)");
eq(ordenado(posicoesEscondidas(nada, new Set(["compra"]))), [19, 20, 21, 22, 23, 24, 25, 26], "Compra encolhida: fica o custo de compra (18); o NET, o ST entrada e o 🛒 somem junto");
eq(ordenado(posicoesEscondidas(nada, new Set(["reforma"]))), [44, 45, 46, 47, 48, 49, 51, 52], "Reforma encolhida: fica o GROSS depois reforma (50)");
eq(COLUNAS_DA_GRADE.find((c) => c.posicao === 50)?.id, "gross", "a posição 50 é o GROSS depois reforma");
ok(cssDasColunas(posicoesEscondidas(nada, new Set(["reforma"]))).includes("td:nth-child(50) { box-shadow"),
  "Reforma encolhida: a divisória do bloco vai para o GROSS");
ok(cssDasColunas(posicoesEscondidas(nada, new Set(["estoque"]))).includes("td:nth-child(10) { box-shadow"),
  "Estoque encolhido: a divisória do bloco vai para o Estoque disp.");
eq(ordenado(posicoesEscondidas(new Set(["totalEntrada"]), new Set(["entrada"]))), [27, 28, 29, 30, 31, 32],
  "Entrada encolhida E o Totalizador desmarcado: o grupo some");
eq(ordenado(posicoesEscondidas(new Set(["ipi", "cst"]), nada)), [5, 27], "duas de grupos diferentes");

// ── 3. Títulos dos grupos e o total à vista (o colSpan) ──
eq(colunasAVistaDoGrupo("identificacao", new Set([5])), 4, "Identificação sem o CST: 4");
eq(colunasAVistaDoGrupo("entrada", new Set([27, 28, 29, 30, 31, 32])), 0, "Entrada inteira escondida: 0 (o título some)");
eq(colunasAVistaDoGrupo("reforma", nada), 9, "Reforma inteira: 9");
eq(colunasAVistaDoGrupo("compra", nada), 9, "Compra inteira: 9 (com NET, ST entrada, verba %, base e o 🛒)");
eq(colunasAVistaDoGrupo("vendas", nada), 7, "Vendas inteira: 7 (os 4 meses, GMês, Cob. e Cob. ritmo)");
eq(totalAVista(nada), 52, "tudo à vista: 52 (com a do produto)");
eq(totalAVista(new Set([5, 27])), 50, "duas escondidas: 50");

// ── 4. O CSS gerado ──
eq(cssDasColunas(nada), "", "nada escondido: sem CSS");
const css27 = cssDasColunas(new Set([27]));
ok(css27.includes("tbody > tr > td:nth-child(27)") && css27.includes("th:nth-child(27)") && css27.includes("display: none"),
  "esconde a posição 27 (o IPI) no corpo e no cabeçalho");
ok(css27.includes("td:nth-child(28)") && css27.includes("--divisor-bloco"),
  "o IPI escondido passa a divisória forte para o ICMS (28), a primeira à vista");
const css28 = cssDasColunas(new Set([28]));
ok(!css28.includes("--divisor-bloco"), "esconder do meio do grupo não mexe na divisória (a primeira continua à vista)");

// ── 5. Marcar e desmarcar (um grupo inteiro de uma vez) ──
const sem = alternarColunas(nada, ["ipi", "icmsEnt"], false);
eq([...sem].sort(), ["icmsEnt", "ipi"], "desmarcar duas");
eq([...nada], [], "o conjunto anterior não muda (estado do React)");
eq([...alternarColunas(sem, ["ipi"], true)], ["icmsEnt"], "marcar de volta uma");

console.log(`sp32: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
