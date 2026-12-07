import { pedidoDaLinha, type PedidoDaLinha } from "@/lib/carrinhoDaTela";
import type { TravasDaCompra } from "@/lib/edicaoDaCompra";
import { atualizarLinha } from "@/lib/selecaoDoCarrinho";
import type { ContextoReforma } from "@/lib/reformaDaLinha";
import type { AjusteDaLinha, CamposDaReforma, ProdutoSimulado } from "@/types/simulador-preco";

/**
 * A LINHA MARCADA NA GRADE (spec 2026-12-07-simulador-impressao-da-grade-design). Uma seleção só
 * para os dois usos do checkbox:
 *
 * - no modo Compra, o CARRINHO: lê só o `pedido` (a conta congelável da linha);
 * - no modo Simulação, a IMPRESSÃO: lê o resto, para desenhar a linha de novo na folha.
 *
 * A linha guarda tudo o que a `Linha` da grade precisa — o produto, as edições, os campos da
 * Reforma, as travas e o CONTEXTO da Reforma (as alíquotas da página onde ela foi vista). Por isso
 * uma linha marcada na página 1 sai com a Reforma certa quando a impressão acontece na página 3,
 * onde as alíquotas da página 1 já não estão carregadas. Os números são os da última vez que a
 * linha foi vista, como no carrinho. Vive no estado da página: nada no navegador. Teste: sp41.
 */
export type ParaQue = "carrinho" | "impressao";

export interface LinhaMarcada {
  chave: string;
  /** A posição na folha: ver `ordemDaLinha`. */
  ordem: number;
  /** Produto novo simulado (só no modo Simulação; nunca entra no carrinho). */
  novo: boolean;
  produto: ProdutoSimulado;
  ajuste: AjusteDaLinha | undefined;
  campos: CamposDaReforma | undefined;
  contexto: ContextoReforma;
  travas: TravasDaCompra | undefined;
  /** O pedido para o carrinho. Na impressão, sempre nulo (não é calculado). */
  pedido: PedidoDaLinha | null;
}

/**
 * A ordem da linha na folha: os produtos novos primeiro (estão no topo da grade), depois a consulta
 * pela página e pela linha. A página conta PRODUTOS (01/12/2026): com várias filiais ela passa de
 * 100 linhas, daí o passo de 100.000 por página.
 */
export function ordemDaLinha(pagina: number, indice: number, novo: boolean): number {
  return novo ? indice : 1_000_000 + pagina * 100_000 + indice;
}

/**
 * A linha marcada, ou nula se ela não pode ser marcada para este uso. No carrinho, só a linha com
 * pedido (qtd. negociada e preço novo — a regra do quadro) e nunca um produto novo; na impressão,
 * toda linha. `calcularPedido` existe para o teste: o padrão é a conta real.
 */
export function linhaMarcada(
  e: Omit<LinhaMarcada, "pedido">,
  paraQue: ParaQue,
  calcularPedido: typeof pedidoDaLinha = pedidoDaLinha,
): LinhaMarcada | null {
  if (paraQue === "impressao") return { ...e, pedido: null };
  if (e.novo) return null;
  const pedido = calcularPedido({ chave: e.chave, produto: e.produto, ajuste: e.ajuste, campos: e.campos, contexto: e.contexto });
  return pedido === null ? null : { ...e, pedido };
}

/**
 * A linha marcada com uma conta nova (o efeito da `Linha`). A conta nova entra, mas a POSIÇÃO NA
 * FOLHA (`ordem`) é a de quando foi marcada (revisão final, 07/12/2026): ao trocar de página, a grade
 * mostra a página anterior enquanto a nova carrega, e as linhas dela reaparecem com o número da página
 * nova. Nula: sai da seleção (a linha deixou de poder entrar no carrinho).
 */
export function atualizarMarcada(
  sel: ReadonlyMap<string, LinhaMarcada>,
  chave: string,
  nova: LinhaMarcada | null,
): ReadonlyMap<string, LinhaMarcada> {
  const atual = sel.get(chave);
  if (atual === undefined) return sel;
  const valor = nova === null || nova.ordem === atual.ordem ? nova : { ...nova, ordem: atual.ordem };
  return atualizarLinha(sel, chave, valor);
}

/**
 * O contexto da Reforma de uma linha marcada, na hora de imprimir (revisão final, 07/12/2026): o
 * CENÁRIO, os parâmetros e o crédito do Simples são os de agora — os do cabeçalho da folha —; da
 * linha guardada vêm só as alíquotas da página onde ela foi vista (que já não estão carregadas).
 */
export function contextoNaFolha(
  guardado: ContextoReforma,
  agora: Pick<ContextoReforma, "cenario" | "mudancas" | "creditoSimples">,
): ContextoReforma {
  return { ...guardado, cenario: agora.cenario, mudancas: agora.mudancas, creditoSimples: agora.creditoSimples };
}

/** As marcadas na ordem da folha, com os produtos novos à parte (eles têm o grupo deles na grade). */
export function linhasParaImprimir(sel: ReadonlyMap<string, LinhaMarcada>): { novos: LinhaMarcada[]; consulta: LinhaMarcada[] } {
  const todas = [...sel.values()].sort((a, b) => a.ordem - b.ordem);
  return { novos: todas.filter((l) => l.novo), consulta: todas.filter((l) => !l.novo) };
}

/** Os pedidos das marcadas: é o que o carrinho e o rodapé dele somam. */
export function pedidosDaSelecao(sel: ReadonlyMap<string, LinhaMarcada>): PedidoDaLinha[] {
  return [...sel.values()].flatMap((l) => (l.pedido === null ? [] : [l.pedido]));
}

/** O texto de apoio do Imprimir: o que vai sair, antes de imprimir (spec). */
export function textoDoQueImprime(marcadas: number, linhasNaPagina: number): string {
  if (marcadas === 1) return "Imprime a linha marcada";
  if (marcadas > 1) return `Imprime as ${marcadas} linhas marcadas`;
  return `Imprime esta página (${linhasNaPagina === 1 ? "1 linha" : `${linhasNaPagina} linhas`})`;
}
