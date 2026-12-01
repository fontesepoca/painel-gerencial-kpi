/**
 * sp25: os valores em R$ da Saída na grade (Gabriel, 01/12/2026) — margem, ICMS, PIS e COFINS de
 * saída em reais, feitos por `valoresDaSaida` em `client-new-kpi/lib/simuladorPreco.ts`.
 *
 * Os tributos de saída são "por dentro": cada parcela é o preço futuro (o CMV, sem o ST) × a
 * alíquota ÷ 100, com 6 casas (01/12/2026). PIS e COFINS mantêm o sinal (o SQL não aplica ABS na saída).
 * Só exibição — não muda nenhuma coluna do SQL. Sem banco e sem rede:
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp25_valores_da_saida.mjs
 */
import { valoresDaSaida } from "@/lib/simuladorPreco.ts";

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

const pc = (margem, percIcmsSaid, perPis, perCofins) => ({
  percIpi: null, percIcmsEnt: null, percBaseRedEnt: null, perPis, perCofins,
  percFreteFob: null, percCbs: null, margem, percIcmsSaid,
});

eq(valoresDaSaida(100, pc(20, 18, 1.65, 7.6)), { margem: 20, icms: 18, pis: 1.65, cofins: 7.6 }, "CMV 100: cada parcela é a alíquota em reais");
eq(valoresDaSaida(123.457, pc(10, 12, 0, 0)), { margem: 12.3457, icms: 14.81484, pis: 0, cofins: 0 }, "6 casas (CASAS_DO_CALCULO): sem arredondar no meio");
eq(valoresDaSaida(50, pc(null, null, -1.65, null)), { margem: 0, icms: 0, pis: -0.825, cofins: 0 }, "nulo vale zero; PIS negativo mantém o sinal");
eq(valoresDaSaida(null, pc(20, 18, 1.65, 7.6)), { margem: null, icms: null, pis: null, cofins: null }, "sem preço futuro, sem valores");

console.log(`${conferencias - falhas}/${conferencias} conferências${falhas ? ` — ${falhas} FALHA(S)` : " OK"}`);
if (falhas) process.exit(1);
