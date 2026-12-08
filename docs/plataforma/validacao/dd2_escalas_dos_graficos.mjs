/**
 * dd2 — escalas e formatação dos gráficos do dashboard (07/12/2026).
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/plataforma/validacao/dd2_escalas_dos_graficos.mjs
 */
import { escalaLinear } from "../../../client-new-kpi/lib/dashboardDre/escalas.ts";
import { formatarCompacto, formatarPercentual, formatarMoeda, formatarVariacao } from "../../../client-new-kpi/lib/dashboardDre/formatar.ts";

let falhas = 0;
let n = 0;
function afirmar(ok, oque, detalhe = "") {
  n++;
  console.log(`  ${ok ? "ok   " : "FALHA"} ${oque}${detalhe ? "   " + detalhe : ""}`);
  if (!ok) falhas++;
}
const sp = (s) => s.replace(/\s/g, " ");

console.log("\n══ dd2 — escalas e formatação ══\n");

const e = escalaLinear(0, 100, 200);
afirmar(e.para(e.dom[0]) === 200 && e.para(e.dom[1]) === 0, "o menor valor do domínio fica embaixo, o maior em cima", `${e.para(e.dom[0])}/${e.para(e.dom[1])}`);

const neg = escalaLinear(-50, 150, 200);
afirmar(neg.dom[0] <= -50 && neg.dom[1] >= 150, "o domínio cobre os dados", neg.dom.join(".."));
afirmar(neg.para(0) > neg.para(neg.dom[1]) && neg.para(0) < neg.para(neg.dom[0]), "o zero cai entre o mínimo e o máximo");

const igual = escalaLinear(10, 10, 100);
afirmar(Number.isFinite(igual.para(10)), "série constante não divide por zero");

const marcas = escalaLinear(0, 970, 200).marcas(4);
afirmar(marcas.length >= 3 && marcas[0] === 0 && marcas.every((m, i) => i === 0 || m > marcas[i - 1]),
  "as marcas sobem e começam no zero", marcas.join(", "));

const soNegativos = escalaLinear(-300, -100, 200);
afirmar(soNegativos.dom[1] >= 0, "só negativos: o domínio ainda inclui o zero", soNegativos.dom.join(".."));

afirmar(sp(formatarCompacto(1250000)) === "1,25 mi", "compacto: milhões", formatarCompacto(1250000));
afirmar(sp(formatarCompacto(-43200)) === "-43,2 mil", "compacto: negativo em milhares", formatarCompacto(-43200));
afirmar(formatarCompacto(850) === "850", "compacto: abaixo de mil não abrevia");
afirmar(formatarPercentual(null) === "—", "percentual nulo vira travessão");
afirmar(formatarPercentual(12.345) === "12,3%", "percentual com uma casa", formatarPercentual(12.345));
afirmar(sp(formatarMoeda(1234.5)) === "R$ 1.234,50", "moeda em reais", formatarMoeda(1234.5));
afirmar(formatarVariacao(null, null) === "—", "variação ausente vira travessão");
afirmar(sp(formatarVariacao(5000, null)) === "+5 mil (—)", "variação com base zero: percentual vira travessão", formatarVariacao(5000, null));

console.log(falhas === 0 ? `\n✓ dd2 passou — ${n} conferências\n` : `\n✗ ${falhas} falha(s) de ${n}\n`);
process.exit(falhas === 0 ? 0 : 1);
