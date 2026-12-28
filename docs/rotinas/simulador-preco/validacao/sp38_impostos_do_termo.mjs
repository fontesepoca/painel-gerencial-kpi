/**
 * sp38: os impostos de cada termo do carrinho, decompostos (Gabriel, 04/12/2026) —
 * `impostosDaNota` e `impostosDoTermo` em `client-new-kpi/lib/carrinho.ts`.
 *
 * Decisões do Gabriel: entram TODOS os impostos da NF-e (ST e IPI, que somam ao preço; ICMS, PIS,
 * COFINS, CBS e IBS, que já estão nele) e só as unidades COMPRADAS. Sem banco e sem rede:
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp38_impostos_do_termo.mjs
 */
import { impostosDaNota, impostosDoTermo, percentualDe } from "@/lib/carrinho.ts";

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

// ── 1. Do crédito da Reforma ao imposto da nota, por unidade COMPRADA ──
// O crédito vem multiplicado pelo fator da bonificação (comprada ÷ total, quando a bonificada não
// gera crédito): 1.000 compradas e 250 bonificadas → fator 0,8. Desfazer o fator devolve o valor da nota.
eq(
  impostosDaNota({ creditoIcms: 1.6, creditoPisCofins: 0.6, vlPisEnt: 0.1, vlCofinsEnt: 0.5, qtdComprada: 1000, qtdBonificada: 250, bonifGeraCredito: false }),
  { icmsUnit: 2, pisUnit: 0.125, cofinsUnit: 0.625 },
  "bonificada sem crédito: desfaz o fator 0,8",
);
eq(
  impostosDaNota({ creditoIcms: 1.6, creditoPisCofins: 0.6, vlPisEnt: 0.1, vlCofinsEnt: 0.5, qtdComprada: 1000, qtdBonificada: 250, bonifGeraCredito: true }),
  { icmsUnit: 1.6, pisUnit: 0.1, cofinsUnit: 0.5 },
  "bonificada com crédito: fator 1",
);
eq(
  impostosDaNota({ creditoIcms: 1.6, creditoPisCofins: 0, vlPisEnt: 0.1, vlCofinsEnt: 0.5, qtdComprada: 1000, qtdBonificada: 0, bonifGeraCredito: false }),
  { icmsUnit: 1.6, pisUnit: 0, cofinsUnit: 0 },
  "cenário sem PIS/COFINS: zero",
);
eq(
  impostosDaNota({ creditoIcms: 0, creditoPisCofins: 0.3, vlPisEnt: 0, vlCofinsEnt: 0, qtdComprada: 10, qtdBonificada: 0, bonifGeraCredito: false }),
  { icmsUnit: 0, pisUnit: 0, cofinsUnit: 0.3 },
  "sem PIS e COFINS de hoje para repartir: tudo no COFINS, nada se perde",
);

// ── 2. Os impostos do termo ──
const base = {
  qtdComprada: 1000, qtdBonificada: 50, custoCompra: 10, percIpi: 5, percFreteFob: 0, vlIpi: 0.5, vlSt: 1.2,
  efetivaCbs: 0.9, efetivaIbsUf: 0.1, efetivaIbsMun: 0,
};
const novo = { ...base, icmsUnit: 1.8, pisUnit: 0.165, cofinsUnit: 0.76 };
const t1 = impostosDoTermo([novo]);
eq(t1.st, 1200, "ST: compradas × ST/un (as bonificadas não entram)");
eq(t1.ipi, 500, "IPI");
eq(t1.icms, 1800, "ICMS");
eq(t1.pis, 165, "PIS");
eq(t1.cofins, 760, "COFINS");
// Sem `baseCreditoUnit` (item que entrou até 28/12/2026), a base é a de quando entrou, com o IPI:
// 10 × (1 + 5%) − 1,8 − 0,165 − 0,76 = 7,775.
eq(t1.cbs, 69.975, "CBS: base × 0,9% × compradas");
eq(t1.ibsUf, 7.775, "IBS UF");
eq(t1.ibsMun, 0, "IBS Mun.");
eq(t1.total, 4502.75, "total em impostos");
eq(t1.semDecomposicao, 0, "nenhum item antigo");

// O item de hoje traz a base da nota (sp108): 10 − 1,8 − 0,165 − 0,76 = 7,275, sem o IPI.
const t1b = impostosDoTermo([{ ...novo, baseCreditoUnit: 7.275 }]);
eq([t1b.cbs, t1b.ibsUf, t1b.total], [65.475, 7.275, 4497.75], "com a base da nota: CBS e IBS sobre ela, sem o IPI");
eq([t1b.st, t1b.ipi, t1b.icms, t1b.pis, t1b.cofins], [t1.st, t1.ipi, t1.icms, t1.pis, t1.cofins], "e os outros impostos não mudam");

// Um item que entrou antes desta conta (sem ICMS/PIS/COFINS guardados): só o ST e o IPI dele contam.
const antigo = { ...base, qtdComprada: 100, vlSt: 1, vlIpi: 0 };
const t2 = impostosDoTermo([novo, antigo]);
eq(t2.st, 1300, "item antigo: o ST dele entra");
eq(t2.icms, 1800, "item antigo: sem ICMS");
eq(t2.cbs, 69.975, "item antigo: sem CBS");
eq(t2.total, 4602.75, "total com o item antigo");
eq(t2.semDecomposicao, 1, "um item sem a decomposição");

eq(impostosDoTermo([]).total, 0, "termo vazio");

// O % ao lado dos totais do carrinho (Gabriel, 04/12/2026): a parte sobre a base, em %.
eq(percentualDe(1500, 20000), 7.5, "ST de R$ 1.500 num bruto de R$ 20.000 = 7,5%");
eq(percentualDe(6908, 22000), 6908 / 22000 * 100, "carga total sobre o total a pagar");
eq(percentualDe(0, 22000), 0, "imposto zero = 0%");
eq(percentualDe(100, 0), null, "base zero: sem %");
eq(percentualDe(100, -5), null, "base negativa: sem %");

console.log(`sp38: ${conferencias - falhas}/${conferencias} conferências`);
if (falhas > 0) process.exit(1);
