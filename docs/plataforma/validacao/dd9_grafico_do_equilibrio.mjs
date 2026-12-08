/**
 * dd9 — a geometria do gráfico do Ponto de Equilíbrio (08/12/2026): as retas se cruzam no PE, as
 * faixas de prejuízo e lucro cortam no cruzamento, e a distância na receita do período é
 * Lucro Bruto + Sub-Total. Mesma fixture do dc117.
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/plataforma/validacao/dd9_grafico_do_equilibrio.mjs
 */
import { geometriaDoEquilibrio } from "../../../client-new-kpi/lib/dashboardDre/graficoDoEquilibrio.ts";

let falhas = 0;
let n = 0;
function afirmar(ok, oque, detalhe = "") {
  n++;
  console.log(`  ${ok ? "ok   " : "FALHA"} ${oque}${detalhe ? "   " + detalhe : ""}`);
  if (!ok) falhas++;
}
const perto = (a, b) => Math.abs(a - b) < 0.01;

console.log("\n══ dd9 — gráfico do Ponto de Equilíbrio ══\n");

// dc117: RL 100k, LB 60k, V 8k, F 12k → MC 52k, índice 52%, PE 23.076,92, RO 40k.
const lado = (o = {}) => ({
  receitaLiquida: 100000, lucroBruto: 60000, cmv: 40000, despesasOperacionais: 20000,
  variaveis: 8000, fixas: 12000, conciliacao: 0, margemDeContribuicao: 52000,
  indiceDeContribuicao: 52, pontoDeEquilibrio: 23076.92, margemDeSeguranca: 76.92, ...o,
});

const g = geometriaDoEquilibrio(lado(), null);
afirmar(g !== null, "com receita, há gráfico");
afirmar(perto(g.custo(0), 12000), "a reta de custo começa nas fixas", String(g.custo(0)));
afirmar(perto(g.custo(23076.92), 23076.92), "as retas se cruzam no PE", String(g.custo(23076.92)));
afirmar(perto(100000 - g.custo(100000), 40000) && perto(g.resultadoNaReceita, 40000),
  "na receita do período, a distância é LB + Sub-Total", String(g.resultadoNaReceita));
afirmar(g.xMax === 150000, "o eixo vai além da receita, numa marca redonda", String(g.xMax));
afirmar(g.trechos.length === 2 && g.trechos[0].tipo === "prejuizo" && g.trechos[1].tipo === "lucro"
  && perto(g.trechos[0].ate, 23076.92) && g.trechos[1].ate === 150000,
  "prejuízo até o PE, lucro depois", JSON.stringify(g.trechos));
afirmar(g.yMin === 0 && perto(g.yMax, 150000), "o eixo vertical cobre as duas retas", `${g.yMin}..${g.yMax}`);

const comBase = geometriaDoEquilibrio(lado(), lado({ receitaLiquida: 130000, pontoDeEquilibrio: 26666.67 }));
afirmar(comBase.xMax >= 130000 * 1.25, "a receita da base também cabe no eixo", String(comBase.xMax));

const semMargem = geometriaDoEquilibrio(lado({ lucroBruto: 5000, margemDeContribuicao: -3000, pontoDeEquilibrio: null }), null);
afirmar(semMargem.trechos.length === 1 && semMargem.trechos[0].tipo === "prejuizo",
  "margem de contribuição negativa: as retas não se cruzam, tudo é prejuízo", JSON.stringify(semMargem.trechos));
afirmar(semMargem.resultadoNaReceita === -15000, "e o resultado na receita é o prejuízo", String(semMargem.resultadoNaReceita));

const fixasNegativas = geometriaDoEquilibrio(lado({ fixas: -1000, pontoDeEquilibrio: 0 }), null);
afirmar(fixasNegativas.trechos.length === 1 && fixasNegativas.trechos[0].tipo === "lucro"
  && fixasNegativas.yMin === -1000, "fixas negativas: lucro desde o zero, e o eixo desce até elas");

afirmar(geometriaDoEquilibrio(lado({ receitaLiquida: 0 }), null) === null, "sem receita, sem gráfico");

console.log(falhas === 0 ? `\n✓ dd9 passou — ${n} conferências\n` : `\n✗ ${falhas} falha(s) de ${n}\n`);
process.exit(falhas === 0 ? 0 : 1);
