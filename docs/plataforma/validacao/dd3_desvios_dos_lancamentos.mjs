/**
 * dd3 — desvio dos lançamentos e concentração por fornecedor (07/12/2026).
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/plataforma/validacao/dd3_desvios_dos_lancamentos.mjs
 */
import { mediaDaConta, desvioDoLancamento, concentracao, FATOR_DE_DESVIO } from "../../../client-new-kpi/lib/dashboardDre/desvios.ts";

let falhas = 0;
let n = 0;
function afirmar(ok, oque, detalhe = "") {
  n++;
  console.log(`  ${ok ? "ok   " : "FALHA"} ${oque}${detalhe ? "   " + detalhe : ""}`);
  if (!ok) falhas++;
}

console.log("\n══ dd3 — desvios e concentração ══\n");

afirmar(mediaDaConta([100, 200, 300]) === 200, "média em módulo");
afirmar(mediaDaConta([-100, -200, -300]) === 200, "despesa negativa: a média é do módulo");
afirmar(mediaDaConta([]) === 0, "lista vazia: média zero, sem NaN");

const media = 200;
const d = desvioDoLancamento(1000, media);
afirmar(d.vezes === 5 && d.relevante, "1.000 sobre média 200: 5 vezes, relevante", JSON.stringify(d));
afirmar(!desvioDoLancamento(300, media).relevante, "300 sobre média 200: 1,5 vez, não relevante");
afirmar(desvioDoLancamento(-1000, media).relevante, "o sinal não importa: −1.000 também");
afirmar(desvioDoLancamento(500, 0).vezes === null && !desvioDoLancamento(500, 0).relevante,
  "média zero: sem razão, sem alarme");
afirmar(FATOR_DE_DESVIO === 3, "o fator padrão é 3 vezes a média");

const lanc = [
  { fornecedor: "A", valor: -600 }, { fornecedor: "A", valor: -200 },
  { fornecedor: "B", valor: -100 }, { fornecedor: "C", valor: -50 }, { fornecedor: null, valor: -50 },
];
const c = concentracao(lanc, 2);
afirmar(c.top[0].fornecedor === "A" && c.top[0].valor === 800 && c.top[0].percentual === 80, "A concentra 80%", JSON.stringify(c.top[0]));
afirmar(c.top.length === 2 && c.demais.valor === 100, "os 2 maiores e o resto agrupado", JSON.stringify(c.demais));
afirmar(Math.round((c.top.reduce((s, x) => s + x.percentual, 0) + c.demais.percentual) * 100) / 100 === 100, "os percentuais fecham em 100");
afirmar(concentracao([], 3).top.length === 0, "sem lançamentos, sem concentração");
afirmar(concentracao(lanc, 5).top.some((x) => x.fornecedor === "(sem fornecedor)"), "lançamento sem fornecedor tem rótulo próprio");

console.log(falhas === 0 ? `\n✓ dd3 passou — ${n} conferências\n` : `\n✗ ${falhas} falha(s) de ${n}\n`);
process.exit(falhas === 0 ? 0 : 1);
