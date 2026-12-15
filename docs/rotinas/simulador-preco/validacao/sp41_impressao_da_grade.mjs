/**
 * sp41: a linha marcada na grade (spec 2026-12-07-simulador-impressao-da-grade-design) —
 * `client-new-kpi/lib/linhaMarcada.ts`. A linha marcada guarda o que precisa para se desenhar de
 * novo; o carrinho lê só o pedido dela. A impressão das marcadas saiu em 15/12/2026 (Relatório
 * Pré-Compra, sp67). Sem banco e sem rede:
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp41_impressao_da_grade.mjs
 */
import {
  linhaMarcada,
  ordemDaLinha,
  pedidosDaSelecao,
  atualizarMarcada,
} from "@/lib/linhaMarcada.ts";

let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao) {
  conferencias++;
  if (!condicao) {
    falhas++;
    console.log(`FALHA  ${descricao}`);
  }
}

// ── 1. A ordem na folha: novos antes, depois a consulta pela página e pela linha ──
ok(ordemDaLinha(1, 0, true) < ordemDaLinha(1, 0, false), "produto novo vem antes da consulta");
ok(ordemDaLinha(1, 5, true) < ordemDaLinha(1, 0, false), "qualquer novo vem antes da 1ª linha da consulta");
ok(ordemDaLinha(1, 99, false) < ordemDaLinha(2, 0, false), "página 1 antes da 2");
ok(ordemDaLinha(1, 250, false) < ordemDaLinha(2, 0, false), "página com mais de 100 linhas (várias filiais) não invade a seguinte");
ok(ordemDaLinha(3, 5, false) < ordemDaLinha(3, 6, false), "na mesma página, pela linha");

// ── 2. O que entra em cada uso ──
// Produto, ajuste e contexto de mentira: a seleção só os guarda. O pedido vem de uma conta injetada.
const contexto = { cenario: "2026", porChave: new Map() };
const base = { chave: "7|1@A", ordem: ordemDaLinha(1, 0, false), novo: false, produto: { codProd: 1 }, ajuste: undefined, campos: undefined, contexto, travas: undefined };
const pedidoFalso = { chave: "7|1@A", produto: base.produto };
const comPedido = () => pedidoFalso;
const semPedido = () => null;

const imp = linhaMarcada(base, "impressao", semPedido);
ok(imp !== null && imp.pedido === null, "na impressão, linha sem qtd. negociada também entra, sem pedido");
ok(imp !== null && imp.contexto === contexto, "guarda o contexto da Reforma (as alíquotas da página onde foi vista)");
ok(linhaMarcada(base, "impressao", comPedido)?.pedido === null, "na impressão, nem calcula o pedido");
ok(linhaMarcada({ ...base, novo: true }, "impressao", semPedido) !== null, "na impressão, produto novo também entra");

ok(linhaMarcada(base, "carrinho", semPedido) === null, "no carrinho, linha sem pedido não entra");
const car = linhaMarcada(base, "carrinho", comPedido);
ok(car !== null && car.pedido === pedidoFalso, "no carrinho, leva o pedido");
ok(linhaMarcada({ ...base, novo: true }, "carrinho", comPedido) === null, "no carrinho, produto novo nunca entra");

// ── 3. (saiu em 15/12/2026) A folha das marcadas: o Relatório Pré-Compra imprime a consulta inteira (sp67). ──

// ── 4. O carrinho lê só os pedidos ──
const ped = pedidosDaSelecao(new Map([["a", imp], ["b", { ...car, chave: "b" }]]));
ok(ped.length === 1 && ped[0] === pedidoFalso, "pedidos: só os não nulos");

// ── 5. (saiu em 15/12/2026) O texto "Imprime as N linhas marcadas": o menu abre o quadro do relatório (sp67). ──

// ── 6. Revisão final (07/12/2026) ──
// A linha marcada na página 1 que reaparece com outro número de página (a página 2 ainda carregando
// mostra os dados da 1): a conta nova entra, a POSIÇÃO NA FOLHA não muda.
const naPag1 = { ...base, chave: "p1", ordem: ordemDaLinha(1, 5, false), pedido: null };
const selP1 = new Map([["p1", naPag1]]);
const comoPag2 = { ...naPag1, ordem: ordemDaLinha(2, 5, false), ajuste: { preco: "9" } };
const depois = atualizarMarcada(selP1, "p1", comoPag2);
ok(depois.get("p1").ordem === naPag1.ordem, "a atualização mantém a ordem de quando foi marcada");
ok(depois.get("p1").ajuste === comoPag2.ajuste, "e leva a conta nova");
ok(atualizarMarcada(selP1, "p1", naPag1) === selP1, "o mesmo objeto: o mesmo mapa (sem redesenhar)");
ok(atualizarMarcada(selP1, "p1", null).size === 0, "nula: sai da seleção (o carrinho)");
ok(atualizarMarcada(selP1, "outra", comoPag2) === selP1, "linha não marcada não entra pela atualização");

// (saiu em 15/12/2026) O cenário da folha das marcadas — contextoNaFolha — saiu com ela.

console.log(`sp41: ${conferencias} conferências, ${falhas} falha(s)`);
if (falhas > 0) process.exit(1);
