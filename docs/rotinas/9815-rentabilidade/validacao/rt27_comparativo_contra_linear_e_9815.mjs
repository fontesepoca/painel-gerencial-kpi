/**
 * rt27 — os números da comparação de períodos (ESPECIFICACAO_COMPARATIVO §7): cada período igual à apuração linear dele, e contra
 * as exportações da comparativa da 9815 (R51 e R53).
 *
 *   $env:KPI_LOGIN = "<login>"; $env:KPI_SENHA = "<senha>"
 *   node docs/rotinas/9815-rentabilidade/validacao/rt27_comparativo_contra_linear_e_9815.mjs
 *   node docs/rotinas/9815-rentabilidade/validacao/rt27_comparativo_contra_linear_e_9815.mjs --so "rca,produto"
 *
 * ESTE SCRIPT FALA COM A API REAL, e a API fala com o Oracle da base escolhida. Quem o roda é o Gabriel.
 *
 *   rca        novembro × outubro/2026, filial 7, por RCA: contra as duas lineares e contra o R51
 *   produto    os mesmos meses, por Produto: contra as duas lineares, com o estoque dos dois períodos
 *   trimestre  3º × 2º trimestre/2026, por RCA: o 3º contra o R53 (o 4º de lá não serve: dezembro estava aberto)
 *
 * Uma apuração por vez, para não pesar no banco. Saída: 0 só se nada divergir.
 */
import path from "node:path";
import { PEDIDO_BASE, apurar, entrar, s1 } from "./_apurar.mjs";
import { descontoQueA9815NaoFaz } from "./_rt14_comparar.mjs";
import { contraABanda, contraALinear, lados, lerBanda } from "./_rt27_comparar.mjs";

const REF = path.resolve(import.meta.dirname, "../referencia-oficial");
const NOVEMBRO = { inicio: "2026-11-01", fim: "2026-11-30" }, OUTUBRO = { inicio: "2026-10-01", fim: "2026-10-31" };
const CASOS = {
  rca: { por: "rca", principal: NOVEMBRO, comparado: OUTUBRO, linear: true, bandas: { principal: ["R51", "Novembro/2026"], comparado: ["R51", "Outubro/2026"] } },
  produto: { por: "produto", principal: NOVEMBRO, comparado: OUTUBRO, linear: true, bandas: {} },
  trimestre: {
    por: "rca", principal: { inicio: "2026-07-01", fim: "2026-09-30" }, comparado: { inicio: "2026-04-01", fim: "2026-06-30" },
    linear: false, bandas: { principal: ["R53", "3º Trimestre/2026"] },
  },
};

const pedidos = process.argv.includes("--so") ? process.argv[process.argv.indexOf("--so") + 1].split(",").map((s) => s.trim()) : Object.keys(CASOS);
const estranhos = pedidos.filter((c) => !CASOS[c]);
if (estranhos.length) { console.error(`Caso desconhecido: ${estranhos.join(", ")}. Há: ${Object.keys(CASOS).join(", ")}.`); process.exit(2); }

let falhas = 0;
function relatar(titulo, { difs, linhas, celulas }) {
  console.log(`  ${difs.length ? "✗" : "✓"} ${titulo}: ${linhas} linhas, ${celulas} células, ${difs.length ? `${difs.length} diferença(s)` : "tudo igual"}`);
  difs.slice(0, 10).forEach((d) => console.log(`      ${d}`));
  if (difs.length > 10) console.log(`      … e mais ${difs.length - 10}`);
  falhas += difs.length;
}

await entrar();
for (const nome of pedidos) {
  const caso = CASOS[nome];
  const pedido = { ...PEDIDO_BASE, agrupamentos: [caso.por], ...caso.principal };
  console.log(`\n${nome}: ${caso.principal.inicio} a ${caso.principal.fim} contra ${caso.comparado.inicio} a ${caso.comparado.fim}, por ${caso.por}`);
  try {
    const { resultado, segundos } = await apurar({ ...pedido, comparacao: caso.comparado });
    if (!resultado.comparacao) throw new Error("a API não devolveu a comparação: ela já tem o código do comparativo?");
    console.log(`  comparativo em ${s1(segundos)} s, ${resultado.linhas.length} linhas`);
    // As lineares descontam igual; só a exportação da 9815 não se compara.
    const desconto = descontoQueA9815NaoFaz(resultado.colunas);
    if (desconto && Object.keys(caso.bandas).length) { falhas++; console.log(`  ✗ sem comparar com a 9815. ${desconto.replaceAll("\n", "\n    ")}`); }
    const lado = lados(resultado);
    for (const qual of ["principal", "comparado"]) {
      if (caso.linear) {
        const linear = await apurar({ ...pedido, ...caso[qual] });
        relatar(`${qual} contra a linear dele (${s1(linear.segundos)} s)`, contraALinear(lado[qual], linear.resultado));
      }
      const banda = caso.bandas[qual];
      if (banda && !desconto) relatar(`${qual} contra a 9815 (${banda[0]}, ${banda[1]})`, contraABanda(lado[qual], resultado.colunas, lerBanda(`${REF}/${banda[0]}/${banda[0]}_export.xlsx`, banda[1])));
    }
  } catch (e) {
    falhas++;
    console.log(`  ✗ ${e.message}`);
  }
}
console.log(falhas ? `\n✗ rt27: ${falhas} diferença(s) ou erro(s)` : "\n✓ rt27: tudo igual");
process.exit(falhas ? 1 : 0);
