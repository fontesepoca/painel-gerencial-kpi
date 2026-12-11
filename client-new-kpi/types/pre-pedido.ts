/**
 * O pré-pedido enviado à API e a resposta dela (spec docs/superpowers/specs/2026-12-11-simulador-gravar-pre-pedido-design.md,
 * 7.2). Espelha os DTOs de `PrePedidoDtos.cs`.
 */

/** Um item: o que o comprador decidiu e o que o carrinho calculou, para a API conferir (D12). */
export interface ItemDoPrePedido {
  codProd: number;
  codFilial: string;
  /** A quantidade comprada, inteira (D3). A bonificada não vai (D4). */
  qtd: number;
  /** O NET digitado; nulo = o custo é o da última compra. */
  netDigitado: number | null;
  /** O IPI % do carrinho, entrada do comprador (D13). */
  percIpi: number;
  /** O que o carrinho calculou: a API refaz com o banco de hoje e compara, com 6 casas. */
  esperado: { custo: number; net: number; stEntrada: number; vlIpi: number };
}

export interface PedidoDeGravacao {
  /** O id da base do carrinho: a API recusa se a sessão estiver em outra (trocada em outra aba). */
  base: string;
  codFornec: number;
  codPlPag: number;
  /** OBS1..OBS3, até 100 caracteres cada; vazia vira nula na API. */
  obs: string[];
  itens: ItemDoPrePedido[];
}

export interface DiferencaDoItem {
  codProd: number;
  codFilial: string;
  campo: "custo" | "net" | "stEntrada" | "vlIpi";
  carrinho: number;
  hoje: number;
}

export type RespostaDaGravacao =
  | { tipo: "gravado"; codPrePedido: number; posicao: string }
  | { tipo: "mudou"; diferencas: DiferencaDoItem[] }
  | { tipo: "repetido"; repetidos: { codProd: number; codFilial: string }[] };

export interface PlanoDePagamento {
  codigo: number;
  descricao: string;
}

export interface PlanosDePagamento {
  planos: PlanoDePagamento[];
  /** O `PCFORNEC.CODPARCELA` do fornecedor: o plano que o quadro já marca (D5). */
  codParcelaDoFornecedor: number | null;
}
