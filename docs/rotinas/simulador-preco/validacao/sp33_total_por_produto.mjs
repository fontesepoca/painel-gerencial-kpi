/**
 * sp33: a linha "Total" do produto nas várias filiais (spec 2026-12-03-simulador-total-por-produto) —
 * `client-new-kpi/lib/totalDoProduto.ts`.
 *
 * Soma o Estoque, as Vendas e as Qtd. negociada e bonificada das filiais de um produto. Nulo conta
 * como zero, mas a coluna toda nula fica nula. As quantidades da compra valem o que está NA TELA: o
 * valor travado pelos totais da negociação, ou o digitado. Sem banco e sem rede:
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp33_total_por_produto.mjs
 */
import { CAMPOS_DO_TOTAL, quantidadeNaTela, somarFiliais } from "@/lib/totalDoProduto.ts";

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

const vazia = Object.fromEntries(CAMPOS_DO_TOTAL.map((c) => [c, null]));
const filial = (valores) => ({ ...vazia, ...valores });

// ── 1. Os campos que somam (Gabriel, 03/12/2026): estoque, vendas e as duas quantidades ──
eq(CAMPOS_DO_TOTAL, [
  "qtEstGer", "qtReserv", "qtBloqueada", "estoqueDisponivel",
  "qtVendMes3", "qtVendMes2", "qtVendMes1", "qtVendMes",
  "qtdComprada", "qtdBonificada",
], "estoque (4), vendas (4, do mais antigo ao corrente) e Qtd. negociada e bonificada, na ordem da grade");

// ── 2. O exemplo do Gabriel: F7 estoque 100 + F27 estoque 150 = 250 ──
const t = somarFiliais([
  filial({ qtEstGer: 100, estoqueDisponivel: 90, qtVendMes: 456, qtdComprada: 100, qtdBonificada: 10 }),
  filial({ qtEstGer: 150, estoqueDisponivel: 150, qtVendMes: 120, qtdComprada: 50, qtdBonificada: 5 }),
]);
eq(t.qtEstGer, 250, "estoque gerencial: 100 + 150");
eq(t.estoqueDisponivel, 240, "estoque disponível: 90 + 150");
eq(t.qtVendMes, 576, "vendas do mês corrente: 456 + 120");
eq(t.qtdComprada, 150, "Qtd. negociada: 100 + 50");
eq(t.qtdBonificada, 15, "Qtd. bonificada: 10 + 5");

// ── 3. Nulos: um nulo conta zero; a coluna toda nula fica nula (em branco na tela) ──
const n = somarFiliais([filial({ qtEstGer: 30 }), filial({ qtEstGer: null })]);
eq(n.qtEstGer, 30, "filial sem PCEST conta como zero");
eq(n.qtReserv, null, "todas nulas: o total fica nulo");
eq(n.qtdBonificada, null, "nada digitado em nenhuma filial: em branco");
eq(somarFiliais([filial({ estoqueDisponivel: -5 }), filial({ estoqueDisponivel: 3 })]).estoqueDisponivel, -2,
  "disponível negativo soma como número (a tela pinta de vermelho)");
eq(somarFiliais([filial({ qtdComprada: 0 }), filial({})]).qtdComprada, 0, "zero digitado é zero, não branco");

// ── 3b. Linha "#2" (mesma filial, outra tributação; revisão final de 17/12/2026) ──
// O estoque e as vendas são da FILIAL: contam uma vez. A compra é da LINHA: soma todas.
const d2 = somarFiliais([
  { ...filial({ qtEstGer: 100, estoqueDisponivel: 90, qtVendMes1: 30, qtdComprada: 10 }), codFilial: "7" },
  { ...filial({ qtEstGer: 100, estoqueDisponivel: 90, qtVendMes1: 30, qtdComprada: 5 }), codFilial: "7" },
  { ...filial({ qtEstGer: 150, estoqueDisponivel: 150, qtVendMes1: 20, qtdComprada: 1 }), codFilial: "27" },
]);
eq(d2.qtEstGer, 250, "#2: o estoque da filial 7 conta uma vez");
eq(d2.estoqueDisponivel, 240, "#2: o disponível da filial 7 conta uma vez");
eq(d2.qtVendMes1, 50, "#2: a venda da filial 7 conta uma vez");
eq(d2.qtdComprada, 16, "#2: a compra soma as três linhas");

// ── 4. A quantidade NA TELA: a travada pelos totais vence a digitada ──
eq(quantidadeNaTela(12, undefined), 12, "sem trava: a digitada");
eq(quantidadeNaTela(12, { valor: 40, dica: "" }), 40, "com trava: o valor travado (o que a célula mostra)");
eq(quantidadeNaTela(null, { valor: 7, dica: "" }), 7, "travada sem nada digitado: o travado");
eq(quantidadeNaTela(null, undefined), null, "sem nada: nulo");

// ── 5. O resultado é novo: as linhas não mudam ──
const entrada = [filial({ qtEstGer: 1 }), filial({ qtEstGer: 2 })];
somarFiliais(entrada);
eq(entrada[0].qtEstGer, 1, "as filiais de entrada não mudam");

// ── O G. Mês e as duas coberturas no TOTAL (spec 2026-12-17-simulador-giro-e-cobertura) ──
// Cada FILIAL conta uma vez: a linha "#2" (mesma filial, outra tributação) repete o estoque e as vendas.
const ok = (c, d, x = "") => eq(Boolean(c), true, d + (x ? ` (${x})` : ""));
const tot = await import("@/lib/totalDoProduto.ts");
ok(typeof tot.coberturaDoProduto === "function", "totalDoProduto exporta coberturaDoProduto");
if (typeof tot.coberturaDoProduto === "function") {
  const f7 = { codFilial: "7", disp: 11355, m1: 2988, m2: 1392, m3: 876, vendaAteOntem: 1524, diasPassados: 12, diasDoMes: 21 };
  const f7b = { ...f7 }; // a #2 da filial 7
  const f27 = { codFilial: "27", disp: 30, m1: 1, m2: 1, m3: 1, vendaAteOntem: 0, diasPassados: 2, diasDoMes: 21 };
  const c = tot.coberturaDoProduto([f7, f7b, f27]);
  eq(c.giroMes, 1753, "G. Mês do total = 1.752 + 1 (a #2 não conta de novo)");
  ok(Math.abs(c.cobertura - 11385 / 1753) < 1e-9, "Cob do total = Σ Disp ÷ Σ G. Mês, a #2 uma vez", String(c.cobertura));
  ok(Math.abs(c.coberturaRitmo - 11355 / (1524 / 12 * 21)) < 1e-9,
    "Cob ritmo do total: só a filial 7 tem ritmo (a 27 está cedo), contada uma vez", String(c.coberturaRitmo));
  const so27 = tot.coberturaDoProduto([f27]);
  eq(so27.coberturaRitmo, null, "nenhuma filial com ritmo: sem cobertura no ritmo");
}

console.log(`sp33: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
