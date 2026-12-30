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

// ── 1. O catálogo: 68 colunas depois da do produto, posições 2–69 sem buraco ──
eq(COLUNAS_DA_GRADE.length, 68, "68 colunas depois da do produto (com o Sell in, o Sell out e a Verba total, 30/12/2026; com a Alíquota efetiva, 29/12/2026; com o custo médio e o G. dia, 18/12/2026, a Qt unid. cx e os preços revista e oferta, 23/12/2026, e o Próx. venc., o palete, as Caixas, as Camadas e os Paletes negociados e o Custo com IBS e verba, 28/12/2026)");
eq(COLUNAS_DA_GRADE.map((c) => c.posicao), Array.from({ length: 68 }, (_, i) => i + 2), "posições 2 a 69, em ordem");
eq(new Set(COLUNAS_DA_GRADE.map((c) => c.id)).size, 68, "ids sem repetição");
// O giro e as duas coberturas no fim das Vendas (spec 2026-12-17-simulador-giro-e-cobertura).
eq(COLUNAS_DA_GRADE.filter((c) => c.posicao >= 16 && c.posicao <= 19).map((c) => [c.posicao, c.id, c.rotulo]),
  [[16, "giroMes", "G. Mês"], [17, "giroDia", "G. dia"], [18, "cobertura", "Meses de estoque pela média de 3 meses"], [19, "coberturaRitmo", "Meses de estoque pela venda deste mês"]],
  "G. Mês (16), G. dia (17), Meses de estoque pela média de 3 meses (18) e pela venda deste mês (19) fecham o grupo Vendas");
// A alíquota efetiva antes do valor de cada tributo (Gabriel, 14/12/2026).
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "reforma").map((c) => [c.id, c.rotulo]),
  [["situacaoRfb", "Situação RFB"], ["cbsPct", "CBS %"], ["cbsReforma", "CBS (R$)"], ["ibsPct", "IBS %"], ["ibs", "IBS (R$)"],
   ["aliquotaEfetiva", "Alíquota efetiva"], ["net", "NET depois reforma"], ["difValor", "Dif. (R$)"], ["difPct", "Dif. (%)"]],
  "Reforma: a CBS % antes da CBS (R$), o IBS % antes do IBS (R$) e a soma das duas depois (29/12/2026)");
eq(COLUNAS_DA_GRADE.find((c) => c.posicao === 39)?.id, "carrinho", "o 🛒 é a última da Compra (39), depois da verba (R$/un)");
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "compra").map((c) => [c.id, c.rotulo]),
  [["custoMedio", "Custo médio"], ["custoCompra", "Custo de compra"], ["custoNet", "NET (sem ST)"], ["stEntrada", "ST entrada"], ["qtUnitCx", "Qt unid. cx"],
   ["qtTotPal", "Cx por palete"], ["lastroPal", "Lastro"], ["alturaPal", "Altura"], ["caixasNegociadas", "Caixas negociadas"],
   ["camadasNegociadas", "Camadas negociadas"], ["paletesNegociados", "Paletes negociados"], ["qtdNegociada", "Qtd. negociada"],
   ["qtdBonificada", "Un. bonificadas"], ["verbaPct", "Verba %"], ["sellInPct", "Sell in %"], ["sellOutPct", "Sell out %"], ["verbaTotalPct", "Verba total %"], ["baseVerba", "Base da verba"], ["verba", "Verba (R$/un)"], ["carrinho", "Carrinho (🛒)"]],
  "Compra: o custo médio primeiro, e o custo com ST, o NET (sem ST) e o ST entrada logo depois dele (30/12/2026); a Qt unid. cx (23/12/2026) o palete, as Caixas, as Camadas e os Paletes (28/12/2026) antes da negociada; verba %, sell in, sell out, verba total e base (30/12/2026) entre a bonificada e a verba (R$/un); o 🛒 por último");
eq(GRUPOS_DA_GRADE.map((g) => [g.id, g.primeira, g.ultima]), [
  ["identificacao", 2, 6], ["estoque", 7, 11], ["vendas", 12, 19], ["compra", 20, 39], ["entrada", 40, 45],
  ["custo", 46, 49], ["saida", 50, 55], ["reforma", 56, 64], ["preco", 65, 69],
], "os grupos e as posições (as mesmas das faixas do globals.css)");
for (const c of COLUNAS_DA_GRADE) {
  const g = GRUPOS_DA_GRADE.find((x) => x.id === c.grupo);
  ok(g && c.posicao >= g.primeira && c.posicao <= g.ultima, `${c.id} cai dentro do grupo ${c.grupo}`);
}
eq(COLUNAS_DA_GRADE.find((c) => c.id === "curvaAbc")?.rotulo, "Curva ABC", "a coluna 2 é a Curva ABC (antes CL. giro est.)");

// ── 2. O que fica escondido: o painel e a setinha juntos ──
eq(ordenado(posicoesEscondidas(new Set(["cst"]), nada)), [5], "CST escondido: posição 5");
eq(ordenado(posicoesEscondidas(nada, new Set(["entrada"]))), [40, 41, 42, 43, 44], "Entrada encolhida: fica o Totalizador (45)");
eq(ordenado(posicoesEscondidas(nada, new Set(["vendas"]))), [12, 13, 14, 16, 17, 18, 19], "Vendas encolhida: fica o mês corrente (15); G. Mês, G. dia e as coberturas somem junto");
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "vendas").map((c) => c.id),
  ["vendasMes3", "vendasMes2", "vendasMes1", "vendasMes0", "giroMes", "giroDia", "cobertura", "coberturaRitmo"],
  "Vendas do mais antigo ao corrente (Gabriel, 03/12/2026), depois o G. Mês, o G. dia (18/12) e as duas coberturas (17/12/2026)");
eq(ordenado(posicoesEscondidas(nada, new Set(["identificacao"]))), [3, 4, 5, 6], "Identificação encolhida: fica a Curva ABC (2)");
eq(ordenado(posicoesEscondidas(nada, new Set(["estoque"]))), [7, 8, 9, 11], "Estoque encolhido: fica o Estoque disp. (10); o Próx. venc. some junto");
eq(ordenado(posicoesEscondidas(nada, new Set(["compra"]))), [20, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39], "Compra encolhida: fica o custo de compra (21); o custo médio, o NET, o ST entrada, a Qt unid. cx e o 🛒 somem junto");
eq(ordenado(posicoesEscondidas(nada, new Set(["reforma"]))), [56, 57, 58, 59, 60, 62, 63, 64], "Reforma encolhida: fica a Alíquota efetiva (61)");
eq(COLUNAS_DA_GRADE.find((c) => c.posicao === 61)?.id, "aliquotaEfetiva", "a posição 61 é a Alíquota efetiva");
ok(cssDasColunas(posicoesEscondidas(nada, new Set(["reforma"]))).includes("td:nth-child(61) { box-shadow"),
  "Reforma encolhida: a divisória do bloco vai para a Alíquota efetiva");
ok(cssDasColunas(posicoesEscondidas(nada, new Set(["estoque"]))).includes("td:nth-child(10) { box-shadow"),
  "Estoque encolhido: a divisória do bloco vai para o Estoque disp.");
eq(ordenado(posicoesEscondidas(new Set(["totalEntrada"]), new Set(["entrada"]))), [40, 41, 42, 43, 44, 45],
  "Entrada encolhida E o Totalizador desmarcado: o grupo some");
eq(ordenado(posicoesEscondidas(new Set(["ipi", "cst"]), nada)), [5, 40], "duas de grupos diferentes");

// ── 3. Títulos dos grupos e o total à vista (o colSpan) ──
eq(colunasAVistaDoGrupo("identificacao", new Set([5])), 4, "Identificação sem o CST: 4");
eq(colunasAVistaDoGrupo("entrada", new Set([40, 41, 42, 43, 44, 45])), 0, "Entrada inteira escondida: 0 (o título some)");
eq(colunasAVistaDoGrupo("reforma", nada), 9, "Reforma inteira: 9");
eq(colunasAVistaDoGrupo("compra", nada), 20, "Compra inteira: 20 (com sell in, sell out e verba total, custo médio, NET, ST entrada, Qt unid. cx, o palete, as caixas, camadas e paletes, verba %, base e o 🛒)");
eq(colunasAVistaDoGrupo("vendas", nada), 8, "Vendas inteira: 8 (os 4 meses, G. Mês, G. dia e as duas coberturas)");
eq(totalAVista(nada), 69, "tudo à vista: 69 (com a do produto)");
eq(totalAVista(new Set([5, 40])), 67, "duas escondidas: 67");

// ── 4. O CSS gerado ──
eq(cssDasColunas(nada), "", "nada escondido: sem CSS");
const cssDoIpi = cssDasColunas(new Set([40]));
ok(cssDoIpi.includes("tbody > tr > td:nth-child(40)") && cssDoIpi.includes("th:nth-child(40)") && cssDoIpi.includes("display: none"),
  "esconde a posição 40 (o IPI) no corpo e no cabeçalho");
ok(cssDoIpi.includes("td:nth-child(41)") && cssDoIpi.includes("--divisor-bloco"),
  "o IPI escondido passa a divisória forte para o ICMS (41), a primeira à vista");
const cssDoIcms = cssDasColunas(new Set([41]));
ok(!cssDoIcms.includes("--divisor-bloco"), "esconder do meio do grupo não mexe na divisória (a primeira continua à vista)");

// A coluna que sobra de um grupo encolhido tem a MESMA linha embaixo do título que as outras (Gabriel, 29/12/2026:
// "ficou apagada"): a regra montada aqui repete a do globals.css, porque box-shadow não soma entre regras.
const { readFileSync } = await import("node:fs");
const globais = readFileSync("client-new-kpi/app/globals.css", "utf8");
const sombraDoTitulo = /\.tabela-rolagem \.tabela-simulador thead tr:last-child > th\.col-bloco \{\s*box-shadow: ([^;]+);/.exec(globais)?.[1];
ok(sombraDoTitulo?.includes("inset 0 -2px 0 var(--text-muted)"), "no globals.css, a linha do título é de 2px na cor dos textos de apoio");
for (const [grupo, posicao] of [["estoque", 10], ["entrada", 45], ["custo", 49], ["saida", 55], ["reforma", 61], ["preco", 69]]) {
  const css = cssDasColunas(posicoesEscondidas(nada, new Set([grupo])));
  eq(new RegExp(`th:nth-child\\(${posicao}\\) \\{ box-shadow: ([^;]+);`).exec(css)?.[1], sombraDoTitulo, `${grupo} encolhido: a mesma linha embaixo do título`);
}

// No painel, o nome comprido quebra em duas linhas em vez de sair cortado (29/12/2026: "Cobertura 3 m fech…", com a
// leitura ampliada). No grupo em duas colunas, a linha de baixo não pode ir parar na coluna do lado.
const painelDeColunas = readFileSync("client-new-kpi/components/simulador-preco/SeletorDeColunas.tsx", "utf8");
ok(/<span className="min-w-0 break-words">\{rotulo\}<\/span>/.test(painelDeColunas), "o nome da coluna no painel quebra, não corta");
ok(/"flex break-inside-avoid items-center gap-2/.test(painelDeColunas), "o item não se parte entre as duas colunas da Compra");

// ── 5. Marcar e desmarcar (um grupo inteiro de uma vez) ──
const sem = alternarColunas(nada, ["ipi", "icmsEnt"], false);
eq([...sem].sort(), ["icmsEnt", "ipi"], "desmarcar duas");
eq([...nada], [], "o conjunto anterior não muda (estado do React)");
eq([...alternarColunas(sem, ["ipi"], true)], ["icmsEnt"], "marcar de volta uma");

console.log(`sp32: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
