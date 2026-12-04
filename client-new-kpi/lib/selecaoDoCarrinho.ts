import type { PedidoDaLinha } from "@/lib/carrinhoDaTela";

/**
 * A SELEÇÃO DA GRADE PARA O CARRINHO (spec 2026-12-04-carrinho-por-selecao-design): o comprador marca
 * as linhas e adiciona todas de uma vez. Cada linha marcada guarda o pedido dela (a conta que a linha
 * mostra), pela chave da linha na tela. Vale entre páginas, até o F5 ou a troca de modo (sp39).
 *
 * Toda função devolve O MESMO mapa quando nada muda: a linha avisa a página a cada conta nova, e um
 * mapa novo sem mudança redesenharia a página à toa (e avisaria de novo).
 */
export type SelecaoDoCarrinho = ReadonlyMap<string, PedidoDaLinha>;

export const SELECAO_VAZIA: SelecaoDoCarrinho = new Map();

/** O clique no checkbox da linha: com o pedido, marca; sem ele (nulo), desmarca. */
export function marcarLinha(sel: SelecaoDoCarrinho, chave: string, pedido: PedidoDaLinha | null): SelecaoDoCarrinho {
  if (pedido === null) {
    if (!sel.has(chave)) return sel;
    const nova = new Map(sel);
    nova.delete(chave);
    return nova;
  }
  if (sel.get(chave) === pedido) return sel;
  return new Map(sel).set(chave, pedido);
}

/**
 * A linha marcada que fez uma conta nova: o pedido dela é trocado pelo novo. Se ela deixou de poder
 * entrar (nulo), sai da seleção sozinha. Linha que não está marcada não entra por aqui.
 */
export function atualizarLinha(sel: SelecaoDoCarrinho, chave: string, pedido: PedidoDaLinha | null): SelecaoDoCarrinho {
  if (!sel.has(chave)) return sel;
  return marcarLinha(sel, chave, pedido);
}

/** O "marcar todos" do título: marca (ou desmarca) as linhas DESTA página que podem entrar. */
export function marcarPagina(sel: SelecaoDoCarrinho, pedidos: readonly PedidoDaLinha[], marcar: boolean): SelecaoDoCarrinho {
  if (pedidos.length === 0) return sel;
  const nova = new Map(sel);
  for (const p of pedidos) {
    if (marcar) nova.set(p.chave, p);
    else nova.delete(p.chave);
  }
  return nova;
}

/** O estado do "marcar todos": nenhuma, algumas (meio marcado) ou todas as que podem entrar na página. */
export function estadoDaPagina(sel: { has: (chave: string) => boolean }, chavesQuePodem: readonly string[]): "nenhuma" | "algumas" | "todas" {
  const marcadas = chavesQuePodem.filter((c) => sel.has(c)).length;
  if (marcadas === 0) return "nenhuma";
  return marcadas === chavesQuePodem.length ? "todas" : "algumas";
}
