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

// ── 4. A quantidade NA TELA: a travada pelos totais vence a digitada ──
eq(quantidadeNaTela(12, undefined), 12, "sem trava: a digitada");
eq(quantidadeNaTela(12, { valor: 40, dica: "" }), 40, "com trava: o valor travado (o que a célula mostra)");
eq(quantidadeNaTela(null, { valor: 7, dica: "" }), 7, "travada sem nada digitado: o travado");
eq(quantidadeNaTela(null, undefined), null, "sem nada: nulo");

// ── 5. O resultado é novo: as linhas não mudam ──
const entrada = [filial({ qtEstGer: 1 }), filial({ qtEstGer: 2 })];
somarFiliais(entrada);
eq(entrada[0].qtEstGer, 1, "as filiais de entrada não mudam");

console.log(`sp33: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
