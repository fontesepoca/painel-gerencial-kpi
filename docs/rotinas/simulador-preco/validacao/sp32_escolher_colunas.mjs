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

// ── 1. O catálogo: 44 colunas depois da do produto (43 até o 🛒 da linha, 03/12/2026), posições 2–45 sem buraco ──
eq(COLUNAS_DA_GRADE.length, 44, "44 colunas depois da do produto");
eq(COLUNAS_DA_GRADE.map((c) => c.posicao), Array.from({ length: 44 }, (_, i) => i + 2), "posições 2 a 45, em ordem");
eq(new Set(COLUNAS_DA_GRADE.map((c) => c.id)).size, 44, "ids sem repetição");
eq(COLUNAS_DA_GRADE.find((c) => c.posicao === 21)?.id, "carrinho", "o 🛒 é a última da Compra (21), depois da verba (R$/un)");
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "compra").map((c) => c.id),
  ["custoCompra", "qtdNegociada", "qtdBonificada", "verbaPct", "baseVerba", "verba", "carrinho"],
  "Compra: verba % e base entre a bonificada e a verba (R$/un); o 🛒 por último");
eq(GRUPOS_DA_GRADE.map((g) => [g.id, g.primeira, g.ultima]), [
  ["identificacao", 2, 6], ["estoque", 7, 10], ["vendas", 11, 14], ["compra", 15, 21], ["entrada", 22, 27],
  ["custo", 28, 30], ["saida", 31, 36], ["preco", 37, 38], ["reforma", 39, 45],
], "os grupos e as posições (as mesmas das faixas do globals.css)");
for (const c of COLUNAS_DA_GRADE) {
  const g = GRUPOS_DA_GRADE.find((x) => x.id === c.grupo);
  ok(g && c.posicao >= g.primeira && c.posicao <= g.ultima, `${c.id} cai dentro do grupo ${c.grupo}`);
}
eq(COLUNAS_DA_GRADE.find((c) => c.id === "curvaAbc")?.rotulo, "Curva ABC", "a coluna 2 é a Curva ABC (antes CL. giro est.)");

// ── 2. O que fica escondido: o painel e a setinha juntos ──
eq(ordenado(posicoesEscondidas(new Set(["cst"]), nada)), [5], "CST escondido: posição 5");
eq(ordenado(posicoesEscondidas(nada, new Set(["entrada"]))), [22, 23, 24, 25, 26], "Entrada encolhida: fica o Totalizador (27)");
eq(ordenado(posicoesEscondidas(nada, new Set(["vendas"]))), [11, 12, 13], "Vendas encolhida: fica o mês corrente (14, o último desde 03/12/2026)");
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "vendas").map((c) => c.id), ["vendasMes3", "vendasMes2", "vendasMes1", "vendasMes0"],
  "Vendas do mais antigo ao corrente: Set, Out, Nov, Dez (Gabriel, 03/12/2026)");
eq(ordenado(posicoesEscondidas(nada, new Set(["identificacao"]))), [3, 4, 5, 6], "Identificação encolhida: fica a Curva ABC (2)");
eq(ordenado(posicoesEscondidas(nada, new Set(["estoque"]))), [7, 8, 9], "Estoque encolhido: fica o Estoque disp. (10)");
eq(ordenado(posicoesEscondidas(nada, new Set(["compra"]))), [16, 17, 18, 19, 20, 21], "Compra encolhida: fica o custo de compra (15); o 🛒 some junto");
eq(ordenado(posicoesEscondidas(nada, new Set(["reforma"]))), [39, 40, 41, 42, 44, 45], "Reforma encolhida: fica o GROSS depois reforma (43)");
eq(COLUNAS_DA_GRADE.find((c) => c.posicao === 43)?.id, "gross", "a posição 43 é o GROSS depois reforma");
ok(cssDasColunas(posicoesEscondidas(nada, new Set(["reforma"]))).includes("td:nth-child(43) { box-shadow"),
  "Reforma encolhida: a divisória do bloco vai para o GROSS");
ok(cssDasColunas(posicoesEscondidas(nada, new Set(["estoque"]))).includes("td:nth-child(10) { box-shadow"),
  "Estoque encolhido: a divisória do bloco vai para o Estoque disp.");
eq(ordenado(posicoesEscondidas(new Set(["totalEntrada"]), new Set(["entrada"]))), [22, 23, 24, 25, 26, 27],
  "Entrada encolhida E o Totalizador desmarcado: o grupo some");
eq(ordenado(posicoesEscondidas(new Set(["ipi", "cst"]), nada)), [5, 22], "duas de grupos diferentes");

// ── 3. Títulos dos grupos e o total à vista (o colSpan) ──
eq(colunasAVistaDoGrupo("identificacao", new Set([5])), 4, "Identificação sem o CST: 4");
eq(colunasAVistaDoGrupo("entrada", new Set([22, 23, 24, 25, 26, 27])), 0, "Entrada inteira escondida: 0 (o título some)");
eq(colunasAVistaDoGrupo("reforma", nada), 7, "Reforma inteira: 7");
eq(colunasAVistaDoGrupo("compra", nada), 7, "Compra inteira: 7 (com verba %, base e o 🛒)");
eq(totalAVista(nada), 45, "tudo à vista: 45 (com a do produto)");
eq(totalAVista(new Set([5, 22])), 43, "duas escondidas: 43");

// ── 4. O CSS gerado ──
eq(cssDasColunas(nada), "", "nada escondido: sem CSS");
const css22 = cssDasColunas(new Set([22]));
ok(css22.includes("tbody > tr > td:nth-child(22)") && css22.includes("th:nth-child(22)") && css22.includes("display: none"),
  "esconde a posição 22 (o IPI) no corpo e no cabeçalho");
ok(css22.includes("td:nth-child(23)") && css22.includes("--divisor-bloco"),
  "o IPI escondido passa a divisória forte para o ICMS (23), a primeira à vista");
const css23 = cssDasColunas(new Set([23]));
ok(!css23.includes("--divisor-bloco"), "esconder do meio do grupo não mexe na divisória (a primeira continua à vista)");

// ── 5. Marcar e desmarcar (um grupo inteiro de uma vez) ──
const sem = alternarColunas(nada, ["ipi", "icmsEnt"], false);
eq([...sem].sort(), ["icmsEnt", "ipi"], "desmarcar duas");
eq([...nada], [], "o conjunto anterior não muda (estado do React)");
eq([...alternarColunas(sem, ["ipi"], true)], ["icmsEnt"], "marcar de volta uma");

console.log(`sp32: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
