/**
 * dd4 — o foco que a Matriz e os Centros levam para a Investigação pela URL (07/12/2026).
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/plataforma/validacao/dd4_foco_da_investigacao.mjs
 */
import { paraFoco, lerFoco, caminhoDoCentro, chaveDoCaminho, manterFoco } from "../../../client-new-kpi/lib/dashboardDre/foco.ts";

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

// A tela de um centro (08/12/2026): o centro no PATH, os filtros e o foco na query.
const centro = { chave: "3.1/A", descricao: "TRANSPORTES MATRIZ", detalhe: { tipo: "lancamentos", bloco: "operacional", chave: "31", sobra: null } };
const url = caminhoDoCentro("filiais=7&inicio=2026-11-01&foco=%7B%22chave%22%3A%22velho%22%7D", centro);
const [caminho, qs] = url.split("?");
afirmar(caminho === "/dashboard-dre/centros/3.1%2FA", "a chave vai codificada no path — uma barra não abre outro segmento", caminho);
const p = new URLSearchParams(qs);
afirmar(p.get("filiais") === "7" && p.get("inicio") === "2026-11-01", "os filtros vão junto");
afirmar(p.getAll("foco").length === 1 && lerFoco(p.get("foco"))?.chave === "3.1/A", "o foco antigo é trocado pelo do centro, sem duplicar");
afirmar(chaveDoCaminho("3.1%2FA") === "3.1/A" && chaveDoCaminho("3.1/A") === "3.1/A", "chaveDoCaminho decodifica, e aceita o que já veio decodificado");
afirmar(chaveDoCaminho("%E0%A4%A") === "%E0%A4%A", "codificação inválida não lança: devolve como veio");

// O Apurar reescreve a URL com os filtros novos; o foco tem de sobreviver, ou a tela do centro
// perderia qual centro mostrar.
afirmar(manterFoco("filiais=8", new URLSearchParams(qs)) === `filiais=8&${paraFoco(centro)}`, "manterFoco leva o foco para a query nova");
afirmar(manterFoco("filiais=8", new URLSearchParams("filiais=7")) === "filiais=8", "sem foco, a query nova fica como está");

console.log(`\n${falhas === 0 ? "✓ dd4 passou" : "✗ dd4 falhou"} — ${n} conferências (${falhas} falha(s))\n`);
process.exit(falhas === 0 ? 0 : 1);
