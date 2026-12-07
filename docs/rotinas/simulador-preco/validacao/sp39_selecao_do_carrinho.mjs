/**
 * sp39: a seleção da grade para o carrinho (spec 2026-12-04-carrinho-por-selecao-design) — genérica
 * desde 07/12/2026 (a mesma seleção serve à impressão: lib/linhaMarcada.ts e sp41) —
 * `client-new-kpi/lib/selecaoDoCarrinho.ts`. Sem banco e sem rede:
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp39_selecao_do_carrinho.mjs
 */
import { SELECAO_VAZIA, atualizarLinha, estadoDaPagina, marcarLinha, marcarPagina } from "@/lib/selecaoDoCarrinho.ts";

let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao) {
  conferencias++;
  if (!condicao) {
    falhas++;
    console.log(`FALHA  ${descricao}`);
  }
}

// Pedidos de mentira: a seleção só olha a chave e a identidade do objeto.
const a = { chave: "7|1@A" };
const a2 = { chave: "7|1@A" };
const b = { chave: "7|1@B" };
const c = { chave: "12|1@C" };

// ── 1. Marcar e desmarcar a linha ──
let s = marcarLinha(SELECAO_VAZIA, a.chave, a);
ok(s.size === 1 && s.get("7|1@A") === a, "marca a linha com o pedido dela");
ok(marcarLinha(s, a.chave, a) === s, "marcar de novo com o mesmo pedido: o mesmo mapa");
ok(marcarLinha(s, a.chave, null).size === 0, "desmarca");
ok(marcarLinha(SELECAO_VAZIA, "x", null) === SELECAO_VAZIA, "desmarcar o que não está: o mesmo mapa");
ok(SELECAO_VAZIA.size === 0, "a seleção vazia não é alterada");

// ── 2. A linha marcada que fez uma conta nova ──
ok(atualizarLinha(s, a.chave, a2).get("7|1@A") === a2, "conta nova: troca o pedido");
ok(atualizarLinha(s, a.chave, a) === s, "a mesma conta: o mesmo mapa (sem redesenhar a página)");
ok(atualizarLinha(s, a.chave, null).size === 0, "deixou de poder entrar: sai da seleção sozinha");
ok(atualizarLinha(s, b.chave, b) === s, "linha que não está marcada não entra pela atualização");

// ── 3. O "marcar todos" da página ──
s = marcarLinha(SELECAO_VAZIA, c.chave, c); // de outra página
const pagina = marcarPagina(s, [a, b], true);
ok(pagina.size === 3 && pagina.has("7|1@A") && pagina.has("7|1@B") && pagina.has("12|1@C"), "marca as da página e mantém as de outras páginas");
const desmarcada = marcarPagina(pagina, [a, b], false);
ok(desmarcada.size === 1 && desmarcada.has("12|1@C"), "desmarcar a página não mexe nas de outras páginas");
ok(marcarPagina(s, [], true) === s, "página sem linhas que podem entrar: o mesmo mapa");

ok(estadoDaPagina(s, ["7|1@A", "7|1@B"]) === "nenhuma", "nenhuma marcada na página");
ok(estadoDaPagina(marcarLinha(s, a.chave, a), ["7|1@A", "7|1@B"]) === "algumas", "meio marcado");
ok(estadoDaPagina(pagina, ["7|1@A", "7|1@B"]) === "todas", "todas da página");
ok(estadoDaPagina(pagina, []) === "nenhuma", "página sem linhas que podem entrar");

console.log(`sp39: ${conferencias - falhas}/${conferencias} conferências`);
if (falhas > 0) process.exit(1);
