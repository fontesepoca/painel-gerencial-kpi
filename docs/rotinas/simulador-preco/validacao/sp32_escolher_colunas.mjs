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

// ── 1. O catálogo: 62 colunas depois da do produto, posições 2–63 sem buraco ──
eq(COLUNAS_DA_GRADE.length, 62, "62 colunas depois da do produto (com o custo médio e o G. dia, 18/12/2026, a Qt unid. cx e os preços revista e oferta, 23/12/2026, e o Próx. venc., o palete e as Caixas negociadas e o Custo com IBS e verba, 28/12/2026)");
eq(COLUNAS_DA_GRADE.map((c) => c.posicao), Array.from({ length: 62 }, (_, i) => i + 2), "posições 2 a 63, em ordem");
eq(new Set(COLUNAS_DA_GRADE.map((c) => c.id)).size, 62, "ids sem repetição");
// O giro e as duas coberturas no fim das Vendas (spec 2026-12-17-simulador-giro-e-cobertura).
eq(COLUNAS_DA_GRADE.filter((c) => c.posicao >= 16 && c.posicao <= 19).map((c) => [c.posicao, c.id, c.rotulo]),
  [[16, "giroMes", "G. Mês"], [17, "giroDia", "G. dia"], [18, "cobertura", "Cobe 3 m fechados"], [19, "coberturaRitmo", "Cobe ritmo"]],
  "G. Mês (16), G. dia (17), Cobe 3 m fechados (18) e Cobe ritmo (19) fecham o grupo Vendas");
// A alíquota efetiva antes do valor de cada tributo (Gabriel, 14/12/2026).
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "reforma").map((c) => [c.id, c.rotulo]),
  [["situacaoRfb", "Situação RFB"], ["cbsPct", "CBS %"], ["cbsReforma", "CBS (R$)"], ["ibsPct", "IBS %"], ["ibs", "IBS (R$)"],
   ["net", "NET depois reforma"], ["gross", "GROSS depois reforma"], ["difValor", "Dif. (R$)"], ["difPct", "Dif. (%)"]],
  "Reforma: a CBS % antes da CBS (R$) e o IBS % antes do IBS (R$)");
eq(COLUNAS_DA_GRADE.find((c) => c.posicao === 34)?.id, "carrinho", "o 🛒 é a última da Compra (34), depois da verba (R$/un)");
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "compra").map((c) => [c.id, c.rotulo]),
  [["custoCompra", "Custo de compra"], ["custoMedio", "Custo médio"], ["custoNet", "NET (sem ST)"], ["stEntrada", "ST entrada"], ["qtUnitCx", "Qt unid. cx"],
   ["qtTotPal", "Cx por palete"], ["lastroPal", "Lastro"], ["alturaPal", "Altura"], ["caixasNegociadas", "Caixas negociadas"], ["qtdNegociada", "Qtd. negociada"],
   ["qtdBonificada", "Qtd. bonificada"], ["verbaPct", "Verba %"], ["baseVerba", "Base da verba"], ["verba", "Verba (R$/un)"], ["carrinho", "Carrinho (🛒)"]],
  "Compra: o custo médio logo depois do custo (18/12/2026); o NET (sem ST) e o ST entrada depois do custo (10/12/2026); a Qt unid. cx (23/12/2026) o palete e as Caixas (28/12/2026) antes da negociada; verba % e base entre a bonificada e a verba (R$/un); o 🛒 por último");
eq(GRUPOS_DA_GRADE.map((g) => [g.id, g.primeira, g.ultima]), [
  ["identificacao", 2, 6], ["estoque", 7, 11], ["vendas", 12, 19], ["compra", 20, 34], ["entrada", 35, 40],
  ["custo", 41, 44], ["saida", 45, 50], ["preco", 51, 54], ["reforma", 55, 63],
], "os grupos e as posições (as mesmas das faixas do globals.css)");
for (const c of COLUNAS_DA_GRADE) {
  const g = GRUPOS_DA_GRADE.find((x) => x.id === c.grupo);
  ok(g && c.posicao >= g.primeira && c.posicao <= g.ultima, `${c.id} cai dentro do grupo ${c.grupo}`);
}
eq(COLUNAS_DA_GRADE.find((c) => c.id === "curvaAbc")?.rotulo, "Curva ABC", "a coluna 2 é a Curva ABC (antes CL. giro est.)");

// ── 2. O que fica escondido: o painel e a setinha juntos ──
eq(ordenado(posicoesEscondidas(new Set(["cst"]), nada)), [5], "CST escondido: posição 5");
eq(ordenado(posicoesEscondidas(nada, new Set(["entrada"]))), [35, 36, 37, 38, 39], "Entrada encolhida: fica o Totalizador (40)");
eq(ordenado(posicoesEscondidas(nada, new Set(["vendas"]))), [12, 13, 14, 16, 17, 18, 19], "Vendas encolhida: fica o mês corrente (15); G. Mês, G. dia e as coberturas somem junto");
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "vendas").map((c) => c.id),
  ["vendasMes3", "vendasMes2", "vendasMes1", "vendasMes0", "giroMes", "giroDia", "cobertura", "coberturaRitmo"],
  "Vendas do mais antigo ao corrente (Gabriel, 03/12/2026), depois o G. Mês, o G. dia (18/12) e as duas coberturas (17/12/2026)");
eq(ordenado(posicoesEscondidas(nada, new Set(["identificacao"]))), [3, 4, 5, 6], "Identificação encolhida: fica a Curva ABC (2)");
eq(ordenado(posicoesEscondidas(nada, new Set(["estoque"]))), [7, 8, 9, 11], "Estoque encolhido: fica o Estoque disp. (10); o Próx. venc. some junto");
eq(ordenado(posicoesEscondidas(nada, new Set(["compra"]))), [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34], "Compra encolhida: fica o custo de compra (20); o custo médio, o NET, o ST entrada, a Qt unid. cx e o 🛒 somem junto");
eq(ordenado(posicoesEscondidas(nada, new Set(["reforma"]))), [55, 56, 57, 58, 59, 60, 62, 63], "Reforma encolhida: fica o GROSS depois reforma (61)");
eq(COLUNAS_DA_GRADE.find((c) => c.posicao === 61)?.id, "gross", "a posição 61 é o GROSS depois reforma");
ok(cssDasColunas(posicoesEscondidas(nada, new Set(["reforma"]))).includes("td:nth-child(61) { box-shadow"),
  "Reforma encolhida: a divisória do bloco vai para o GROSS");
ok(cssDasColunas(posicoesEscondidas(nada, new Set(["estoque"]))).includes("td:nth-child(10) { box-shadow"),
  "Estoque encolhido: a divisória do bloco vai para o Estoque disp.");
eq(ordenado(posicoesEscondidas(new Set(["totalEntrada"]), new Set(["entrada"]))), [35, 36, 37, 38, 39, 40],
  "Entrada encolhida E o Totalizador desmarcado: o grupo some");
eq(ordenado(posicoesEscondidas(new Set(["ipi", "cst"]), nada)), [5, 35], "duas de grupos diferentes");

// ── 3. Títulos dos grupos e o total à vista (o colSpan) ──
eq(colunasAVistaDoGrupo("identificacao", new Set([5])), 4, "Identificação sem o CST: 4");
eq(colunasAVistaDoGrupo("entrada", new Set([35, 36, 37, 38, 39, 40])), 0, "Entrada inteira escondida: 0 (o título some)");
eq(colunasAVistaDoGrupo("reforma", nada), 9, "Reforma inteira: 9");
eq(colunasAVistaDoGrupo("compra", nada), 15, "Compra inteira: 15 (com custo médio, NET, ST entrada, Qt unid. cx, o palete, as caixas, verba %, base e o 🛒)");
eq(colunasAVistaDoGrupo("vendas", nada), 8, "Vendas inteira: 8 (os 4 meses, G. Mês, G. dia e as duas Cobe)");
eq(totalAVista(nada), 63, "tudo à vista: 63 (com a do produto)");
eq(totalAVista(new Set([5, 35])), 61, "duas escondidas: 61");

// ── 4. O CSS gerado ──
eq(cssDasColunas(nada), "", "nada escondido: sem CSS");
const cssDoIpi = cssDasColunas(new Set([35]));
ok(cssDoIpi.includes("tbody > tr > td:nth-child(35)") && cssDoIpi.includes("th:nth-child(35)") && cssDoIpi.includes("display: none"),
  "esconde a posição 35 (o IPI) no corpo e no cabeçalho");
ok(cssDoIpi.includes("td:nth-child(36)") && cssDoIpi.includes("--divisor-bloco"),
  "o IPI escondido passa a divisória forte para o ICMS (36), a primeira à vista");
const cssDoIcms = cssDasColunas(new Set([36]));
ok(!cssDoIcms.includes("--divisor-bloco"), "esconder do meio do grupo não mexe na divisória (a primeira continua à vista)");

// ── 5. Marcar e desmarcar (um grupo inteiro de uma vez) ──
const sem = alternarColunas(nada, ["ipi", "icmsEnt"], false);
eq([...sem].sort(), ["icmsEnt", "ipi"], "desmarcar duas");
eq([...nada], [], "o conjunto anterior não muda (estado do React)");
eq([...alternarColunas(sem, ["ipi"], true)], ["icmsEnt"], "marcar de volta uma");

console.log(`sp32: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
