/**
 * rt27_autoteste — a comparação do rt27 pega o que tem de pegar. Sem API e sem banco: o resultado da web é montado com a própria
 * exportação do R51, e depois estragado célula a célula.
 *
 *   node docs/rotinas/9815-rentabilidade/validacao/rt27_autoteste.mjs
 */
import assert from "node:assert/strict";
import path from "node:path";
import { METRICAS_DA_9815, contraABanda, contraALinear, lados, lerBanda } from "./_rt27_comparar.mjs";

const REF = path.resolve(import.meta.dirname, "../referencia-oficial");
let n = 0;
const eq = (a, b, oque) => { n++; assert.deepEqual(a, b, oque); };

const novembro = lerBanda(`${REF}/R51/R51_export.xlsx`, "Novembro/2026");
const outubro = lerBanda(`${REF}/R51/R51_export.xlsx`, "Outubro/2026");
const terceiro = lerBanda(`${REF}/R53/R53_export.xlsx`, "3º Trimestre/2026");
const soma = (banda, chave) => [...banda.values()].reduce((s, l) => s + l[chave], 0).toFixed(2);
eq([novembro.size, outubro.size, terceiro.size], [286, 286, 326], "RCAs do R51 e do R53");
eq([soma(novembro, "RECEITA_BRUTA"), soma(novembro, "RECEITA_LIQUIDA")], ["38903669.88", "31396556.40"], "novembro do R51, como no MEDICOES");
eq([soma(outubro, "RECEITA_BRUTA"), soma(outubro, "RECEITA_LIQUIDA")], ["44166501.58", "35369823.35"], "outubro do R51");
eq([soma(terceiro, "RECEITA_BRUTA"), soma(terceiro, "RECEITA_LIQUIDA")], ["114810739.57", "92414074.19"], "3º trimestre do R53");
assert.throws(() => lerBanda(`${REF}/R51/R51_export.xlsx`, "Dezembro/2026"), /Sem a banda/); n++;

// O comparativo como a API o devolveria, com os números do R51.
const chaves = Object.values(METRICAS_DA_9815);
const colunas = [
  { chave: "CODRCA", rotulo: "CODRCA", tipo: "texto", casas: 0 }, { chave: "RCA", rotulo: "RCA", tipo: "texto", casas: 0 },
  ...chaves.map((c) => ({ chave: c, rotulo: c, tipo: "valor", casas: 2 })),
];
const montar = () => ({
  colunas,
  linhas: [...novembro].map(([rca, l]) => [Number(rca), `RCA ${rca}`, ...chaves.map((c) => l[c])]),
  rodape: [null, null, ...chaves.map((c) => Number(soma(novembro, c)))],
  percentualDespesas: 33.516, estoqueApuradoEm: null,
  comparacao: {
    linhas: [...novembro.keys()].map((rca) => chaves.map((c) => outubro.get(rca)[c])),
    rodape: chaves.map((c) => Number(soma(outubro, c))), percentualDespesas: 31.2, estoqueApuradoEm: null,
  },
});
const linearDe = (r) => ({ ...r, linhas: r.linhas.filter((l) => l.slice(2).some((v) => v !== 0)), comparacao: null });

const bom = montar();
eq(contraABanda(lados(bom).principal, colunas, novembro), { difs: [], linhas: 286, celulas: 286 * 14 }, "novembro bate com o R51");
eq(contraABanda(lados(bom).comparado, colunas, outubro).difs, [], "outubro bate com o R51");
eq(contraALinear(lados(bom).principal, linearDe(bom)).difs, [], "bate com a linear, que não traz os RCAs zerados");

const estragar = (como) => { const r = montar(); como(r); return r; };
const pega = (como, padrao, oque) => {
  const { principal, comparado } = lados(estragar(como));
  const difs = [...contraABanda(principal, colunas, novembro).difs, ...contraABanda(comparado, colunas, outubro).difs, ...contraALinear(principal, linearDe(bom)).difs];
  n++;
  assert.ok(difs.some((d) => padrao.test(d)), `${oque}: não pegou (${difs.slice(0, 3).join(" | ")})`);
};
pega((r) => { r.linhas[0][2] += 0.01; }, /RECEITA_BRUTA/, "um centavo no principal");
pega((r) => { r.comparacao.linhas[3][7] -= 0.01; }, /RECEITA_LIQUIDA/, "um centavo no comparado");
pega((r) => { r.comparacao.linhas.reverse(); }, /RCA/, "comparado fora de ordem com o principal");
pega((r) => { r.linhas.splice(0, 1); r.comparacao.linhas.splice(0, 1); }, /falta/, "linha perdida");
pega((r) => { r.linhas.push([99999, "NOVO", ...chaves.map(() => 1)]); r.comparacao.linhas.push(chaves.map(() => 0)); }, /99999.*não está/, "linha a mais");
pega((r) => { r.rodape[5] += 1; }, /rodapé/, "rodapé do principal");
pega((r) => { r.percentualDespesas = 31.2; }, /%Despesas/, "%Despesas trocado entre os períodos");
pega((r) => { r.estoqueApuradoEm = "2026-10-31"; }, /estoque/, "data do estoque");
pega((r) => { r.linhas[0][2] = null; }, /RECEITA_BRUTA/, "célula vazia onde há número");

console.log(`✓ rt27_autoteste passou — ${n} conferências`);
