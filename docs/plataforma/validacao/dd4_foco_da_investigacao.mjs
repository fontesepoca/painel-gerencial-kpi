/**
 * dd4 — o foco que a Matriz e os Centros levam para a Investigação pela URL (07/12/2026).
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/plataforma/validacao/dd4_foco_da_investigacao.mjs
 */
import { paraFoco, lerFoco } from "../../../client-new-kpi/lib/dashboardDre/foco.ts";

let falhas = 0;
let n = 0;
function afirmar(ok, oque, detalhe = "") {
  n++;
  console.log(`  ${ok ? "ok   " : "FALHA"} ${oque}${detalhe ? "   " + detalhe : ""}`);
  if (!ok) falhas++;
}

console.log("\n══ dd4 — foco da Investigação ══\n");

const foco = {
  chave: "12",
  descricao: "MARKETING & PUBLICIDADE",
  detalhe: { tipo: "lancamentos", bloco: "0", chave: "7", sobra: ["90", "91"] },
};

const query = paraFoco(foco);
afirmar(query.startsWith("foco="), "vira um único parâmetro 'foco'", query);
afirmar(!/[ &#]/.test(query.slice(5)), "o valor não traz espaço, & nem # (não quebra a URL)");

const volta = lerFoco(new URLSearchParams(query).get("foco"));
afirmar(JSON.stringify(volta) === JSON.stringify(foco), "ida e volta preserva chave, descrição e detalhe", JSON.stringify(volta));
afirmar(volta?.detalhe?.sobra?.length === 2, "a lista 'sobra' do detalhe sobrevive");

afirmar(lerFoco(null) === null, "sem parâmetro: sem foco");
afirmar(lerFoco("não é json") === null, "JSON inválido: sem foco, sem exceção");
afirmar(lerFoco(JSON.stringify({ descricao: "x" })) === null, "sem chave: sem foco");
afirmar(lerFoco(JSON.stringify({ chave: "1", descricao: "A", detalhe: null }))?.detalhe === null,
  "linha sem detalhe (total) mantém detalhe nulo");
afirmar(lerFoco(JSON.stringify({ chave: "1", descricao: "A", detalhe: { tipo: "x" } }))?.detalhe === null,
  "detalhe malformado é descartado");

console.log(`\n${falhas === 0 ? "✓ dd4 passou" : "✗ dd4 falhou"} — ${n} conferências (${falhas} falha(s))\n`);
process.exit(falhas === 0 ? 0 : 1);
