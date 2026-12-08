/**
 * dd10 — a lista de contas do Ponto de Equilíbrio para fora da tela (08/12/2026): a planilha
 * sai com o filtro e a ordem da tela, os valores como número e a conta numa segunda aba; a
 * página de impressão escapa o texto e diz o recorte. Gera pelo caminho de verdade
 * (`gerarPlanilha`, ExcelJS) e REABRE o arquivo.
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/plataforma/validacao/dd10_exportar_equilibrio.mjs
 */
import ExcelJS from "../../../client-new-kpi/node_modules/exceljs/excel.js";
import { gerarPlanilha } from "../../../client-new-kpi/lib/excel.ts";
import { htmlDaImpressao, planilhasDoEquilibrio } from "../../../client-new-kpi/lib/dashboardDre/exportarEquilibrio.ts";
import { filtrarContas } from "../../../client-new-kpi/lib/dashboardDre/equilibrio.ts";

let falhas = 0;
let n = 0;
function afirmar(ok, oque, detalhe = "") {
  n++;
  console.log(`  ${ok ? "ok   " : "FALHA"} ${oque}${detalhe ? "   " + detalhe : ""}`);
  if (!ok) falhas++;
}

console.log("\n══ dd10 — exportar as contas do Ponto de Equilíbrio ══\n");

const lado = (o = {}) => ({
  receitaLiquida: 100000, lucroBruto: 60000, cmv: 40000, despesasOperacionais: 20000,
  variaveis: 8000, fixas: 12000, conciliacao: 500, margemDeContribuicao: 52000,
  indiceDeContribuicao: 52, pontoDeEquilibrio: 23076.92, margemDeSeguranca: 76.92, ...o,
});
const contas = [
  { codConta: 3000086, conta: "Salario", classificacao: "fixa", semMarcacao: false, atual: 9000, base: 10000 },
  { codConta: 3000018, conta: "Comissao <vendas> & cia", classificacao: "variavel", semMarcacao: false, atual: 4000, base: 5000 },
  { codConta: 3000004, conta: "Agua", classificacao: "fixa", semMarcacao: true, atual: 2500, base: 0 },
];
const pe = { disponivel: true, motivo: null, atual: lado(), base: lado({ receitaLiquida: 130000 }), variacao: null, contas };
const periodo = { inicio: "2026-11-01", fim: "2026-11-30", baseInicio: "2026-10-01", baseFim: "2026-10-31" };

// ── Planilha, com o filtro das fixas e ordem por Conta ──
const fixas = filtrarContas(contas, "fixa").sort((a, b) => a.conta.localeCompare(b.conta));
const planilhas = planilhasDoEquilibrio({ pe, contas: fixas, periodo, filtro: "fixa", ordem: { rotulo: "Conta", direcao: "asc" } });
afirmar(planilhas.map((p) => p.aba).join() === "Contas,Cálculo", "duas abas: Contas e Cálculo");

const livro = new ExcelJS.Workbook();
await livro.xlsx.load(await (await gerarPlanilha(planilhas)).arrayBuffer());
const aba = livro.getWorksheet("Contas");
const linha = (r) => aba.getRow(r).values.slice(1);

afirmar(String(aba.getCell("A2").value).includes("01/11/2026 a 30/11/2026") && String(aba.getCell("A2").value).includes("Base: 01/10/2026"),
  "o período principal e a base no cabeçalho", aba.getCell("A2").value);
afirmar(String(aba.getCell("A3").value).includes("só as fixas") && String(aba.getCell("A3").value).includes("Conta, crescente"),
  "o recorte da tela (filtro e ordem) no cabeçalho", aba.getCell("A3").value);
afirmar(linha(6).join("|") === "Código|Conta|Considerada|Principal|Base", "cabeçalho das colunas", linha(6).join("|"));
afirmar(linha(7).join("|") === "3000004|Agua|Fixa · sem marcação|2500|0" && linha(8)[1] === "Salario",
  "as linhas na ordem da tela, a sem marcação dita", linha(7).join("|"));
afirmar(typeof aba.getCell("D7").value === "number" && aba.getCell("D7").numFmt === "#,##0.00;(#,##0.00)",
  "valor como número, com formato de moeda");
afirmar(linha(9)[1] === "Total das 2 contas listadas" && linha(9)[3] === 11500 && linha(9)[4] === 10000, "total", linha(9).join("|"));
afirmar(String(linha(10)[1]).startsWith("Diferença") && linha(10)[3] === 500, "a diferença para o DRE, que entra nas fixas");
afirmar(aba.views[0]?.state === "frozen" && aba.views[0]?.ySplit === 6, "cabeçalho congelado");

const calc = livro.getWorksheet("Cálculo");
const pePlan = calc.getRow(11).values.slice(1);
afirmar(pePlan[0] === "(=) Ponto de equilíbrio" && pePlan[1] === 23076.92, "a conta na aba Cálculo", pePlan.join("|"));

const variaveis = planilhasDoEquilibrio({ pe, contas: filtrarContas(contas, "variavel"), periodo, filtro: "variavel", ordem: null });
afirmar(!variaveis[0].matriz.some((l) => String(l[1]?.v ?? "").startsWith("Diferença")), "só variáveis: sem a linha de diferença");

const semBase = planilhasDoEquilibrio({ pe: { ...pe, base: null }, contas, periodo: { ...periodo, baseInicio: null, baseFim: null }, filtro: "todas", ordem: null });
afirmar(semBase[0].matriz[5].length === 4 && !String(semBase[0].matriz[1][0].v).includes("Base"), "sem base: sem a coluna e sem o período");

// ── Impressão ──
const html = htmlDaImpressao({ pe, contas, periodo, filtro: "todas", ordem: null });
afirmar(html.includes("Comissao &lt;vendas&gt; &amp; cia") && !html.includes("<vendas>"), "texto do cadastro escapado");
afirmar(html.includes("Mostrando todas as contas") && html.includes("maior valor no principal primeiro"), "o recorte na folha");
afirmar(html.includes("Total das 3 contas listadas") && html.includes("Diferença para as Despesas Operacionais"), "total e diferença na folha");
afirmar(html.includes("tfoot { display: table-row-group; }"), "o total não se repete em toda folha");

console.log(falhas === 0 ? `\n✓ dd10 passou — ${n} conferências\n` : `\n✗ ${falhas} falha(s) de ${n}\n`);
process.exit(falhas === 0 ? 0 : 1);
