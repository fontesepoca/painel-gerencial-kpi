/**
 * dd8 — a lista de contas do Ponto de Equilíbrio (08/12/2026): o filtro por classificação e o
 * resumo que abre o modal. "Sem marcação" é um SUBCONJUNTO das fixas (branco conta como fixa).
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/plataforma/validacao/dd8_contas_do_equilibrio.mjs
 */
import { colunasDasContas, filtrarContas, resumoDasContas, rotuloDaClassificacao } from "../../../client-new-kpi/lib/dashboardDre/equilibrio.ts";
import { ordenarLinhas, proximaOrdem } from "../../../client-new-kpi/lib/ordenacaoDoDetalhe.ts";

let falhas = 0;
let n = 0;
function afirmar(ok, oque, detalhe = "") {
  n++;
  console.log(`  ${ok ? "ok   " : "FALHA"} ${oque}${detalhe ? "   " + detalhe : ""}`);
  if (!ok) falhas++;
}

console.log("\n══ dd8 — contas do Ponto de Equilíbrio ══\n");

const contas = [
  { codConta: 3000086, conta: "Salario", classificacao: "fixa", semMarcacao: false, atual: 9000, base: 10000 },
  { codConta: 3000018, conta: "Comissao", classificacao: "variavel", semMarcacao: false, atual: 4000, base: 5000 },
  { codConta: 3000004, conta: "Agua", classificacao: "fixa", semMarcacao: true, atual: 2000, base: 0 },
  { codConta: 3000016, conta: "Combustivel", classificacao: "variavel", semMarcacao: false, atual: 4000, base: 5000 },
];

afirmar(filtrarContas(contas, "todas").length === 4, "todas: as quatro");
afirmar(filtrarContas(contas, "variavel").map((c) => c.codConta).join() === "3000018,3000016", "variáveis: só as V, na ordem recebida");
afirmar(filtrarContas(contas, "fixa").length === 2, "fixas: as marcadas F e as sem marcação");
afirmar(filtrarContas(contas, "sem-marcacao").map((c) => c.codConta).join() === "3000004", "sem marcação: só a em branco");

const r = resumoDasContas(contas);
afirmar(r.variavel.quantidade === 2 && r.variavel.atual === 8000 && r.variavel.base === 10000, "resumo das variáveis", JSON.stringify(r.variavel));
afirmar(r.fixa.quantidade === 2 && r.fixa.atual === 11000 && r.fixa.base === 10000, "resumo das fixas (inclui as sem marcação)", JSON.stringify(r.fixa));
afirmar(r.semMarcacao.quantidade === 1 && r.semMarcacao.atual === 2000, "resumo das sem marcação", JSON.stringify(r.semMarcacao));

const semBase = resumoDasContas(contas.map((c) => ({ ...c, base: null })));
afirmar(semBase.fixa.base === null && semBase.variavel.base === null, "sem período base: total da base nulo, nunca zero");

afirmar(rotuloDaClassificacao(contas[2]) === "Fixa · sem marcação" && rotuloDaClassificacao(contas[1]) === "Variável"
  && rotuloDaClassificacao(contas[0]) === "Fixa", "rótulos: a sem marcação diz que contou como fixa");

// Ordenação das colunas (08/12/2026), com a regra do detalhamento do DRE.
const cols = colunasDasContas(true);
const ordem = (o) => ordenarLinhas(contas, cols, o).map((c) => c.codConta).join();
afirmar(cols.map((c) => c.rotulo).join() === "Conta,Considerada,Principal,Base", "colunas com base");
afirmar(colunasDasContas(false).every((c) => c.rotulo !== "Base"), "sem período base, a Base não ordena");
const p1 = proximaOrdem(null, "Principal", "numero");
afirmar(p1.direcao === "desc" && ordem(p1) === "3000086,3000018,3000016,3000004", "Principal: primeiro clique, do maior", ordem(p1));
const p2 = proximaOrdem(p1, "Principal", "numero");
afirmar(p2.direcao === "asc" && ordem(p2).startsWith("3000004"), "segundo clique, do menor", ordem(p2));
afirmar(proximaOrdem(p2, "Principal", "numero") === null && ordem(null) === "3000086,3000018,3000004,3000016",
  "terceiro clique: a ordem que a API mandou");
afirmar(ordem(proximaOrdem(null, "Conta", "texto")) === "3000004,3000016,3000018,3000086", "Conta: de A a Z (Agua, Combustivel, Comissao, Salario)", ordem(proximaOrdem(null, "Conta", "texto")));
afirmar(ordem({ rotulo: "Considerada", direcao: "asc" }) === "3000086,3000004,3000018,3000016",
  "Considerada: Fixa, Fixa · sem marcação, Variável", ordem({ rotulo: "Considerada", direcao: "asc" }));
afirmar(ordem({ rotulo: "Base", direcao: "desc" }).startsWith("3000086"), "Base: do maior", ordem({ rotulo: "Base", direcao: "desc" }));
afirmar(contas[0].codConta === 3000086, "ordenar não mexe na lista original (cache do React Query)");

console.log(falhas === 0 ? `\n✓ dd8 passou — ${n} conferências\n` : `\n✗ ${falhas} falha(s) de ${n}\n`);
process.exit(falhas === 0 ? 0 : 1);
