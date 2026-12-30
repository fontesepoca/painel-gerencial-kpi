import type { TermoDoPedido } from "@/types/termo";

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
  /** A margem (%) usada, para a trava da margem (22/12/2026); não é gravada. Nula = item de antes da trava. */
  margem: number | null;
  /** A região do preço do item: é nela que a API lê a margem da tabela. */
  numRegiao: number | null;
}

/** O plano de pagamento de uma filial (prazo por filial, spec 2026-12-16). Espelha `PrazoDaFilialDto`. */
export interface PrazoDaFilial {
  codFilial: string;
  codPlPag: number;
}

/** O plano de uma filial, lido da TAB_PRE_PEDIDO_PRAZO. `descricao` como a `prazo` da lista ("… dias"); "" fora da PCPARCELASC. */
export interface PrazoDaFilialLido extends PrazoDaFilial {
  descricao: string;
}

export interface PedidoDeGravacao {
  /** O id da base do carrinho: a API recusa se a sessão estiver em outra (trocada em outra aba). */
  base: string;
  codFornec: number;
  /** Um plano por filial dos itens (16/12/2026); a API põe no cabeçalho o da menor filial (P3). */
  prazos: PrazoDaFilial[];
  /** OBS1..OBS3, até 100 caracteres cada; vazia vira nula na API. */
  obs: string[];
  itens: ItemDoPrePedido[];
  /** Os termos de negociação (spec 2026-12-29): cada item em um, e só um. A API recusa sem eles. */
  termos: TermoDoPedido[];
  /** Etapa 4: o pré-pedido Liberado que esta gravação substitui (vira 'D' na mesma transação). */
  substitui?: number | null;
}

export interface DiferencaDoItem {
  codProd: number;
  codFilial: string;
  campo: "custo" | "net" | "stEntrada" | "vlIpi";
  carrinho: number;
  hoje: number;
}

export type RespostaDaGravacao =
  | { tipo: "gravado"; codPrePedido: number; posicao: string; /** Etapa 4: o substituído. */ substituido?: number }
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

// ── Etapa 3: a lista de pré-pedidos e a exportação (spec docs/superpowers/specs/2026-12-11-simulador-exportar-pre-pedido-design.md) ──

/** Quem e quando: lançou, exportou, cancelou ou liberou. `data` em ISO (`2026-12-11T10:32:00`). */
export interface FuncionarioEData {
  matricula: number | null;
  nome: string | null;
  data: string;
}

/**
 * Uma linha da lista: as colunas da consulta da 9815, na ordem dela (spec 6, D10). Espelha
 * `LinhaDaListaDto`. A posição vem crua (L, E, C, D, A); o nome é de `nomeDaPosicao` (D9).
 */
export interface LinhaDaLista {
  codPrePedido: number;
  posicao: string;
  motivo: string | null;
  codComprador: number;
  comprador: string;
  codFornec: number;
  fornecedor: string;
  codPlPag: number;
  /** A descrição do plano + " dias", como a 9815. */
  prazo: string;
  /** Σ QTPEDIDA × PRFINAL de todos os itens, de todas as filiais (D15). */
  total: number;
  lancado: FuncionarioEData;
  exportado: FuncionarioEData | null;
  cancelado: FuncionarioEData | null;
  liberado: FuncionarioEData | null;
  obs: string[];
  /** Os planos por filial; vazio no pré-pedido sem linhas na TAB_PRE_PEDIDO_PRAZO: vale o `codPlPag` (P5). */
  prazos: PrazoDaFilialLido[];
}

/** A página da lista, como o `PagedResult` da API. */
export interface PaginaDaLista {
  itens: LinhaDaLista[];
  pagina: number;
  tamanhoPagina: number;
  totalItens: number;
  totalPaginas: number;
}

/** Um item do pré-pedido, com as colunas da grade que o pré-pedido grava (D19). */
export interface ItemDaLista {
  codFilial: string;
  codProd: number;
  /** Nula quando o produto não está na PCPRODUT. */
  descricao: string | null;
  prCompra: number;
  prNet: number;
  vlSt: number;
  percIva: number;
  percAliqInt: number;
  percAliqExt: number;
  qtPedida: number;
  vlIpi: number;
  prFinal: number;
}

export interface Sugestao {
  codFilial: string;
  numSugestao: number;
}

export type RespostaDaExportacao =
  | { tipo: "exportado"; sugestoes: Sugestao[] }
  | { tipo: "naoLiberado"; posicao: string }
  | { tipo: "jaTemSugestao"; sugestoes: Sugestao[] };

/** Os filtros da página, todos na URL (D14). Datas `AAAA-MM-DD`. */
export interface FiltrosDaLista {
  de: string;
  ate: string;
  numero: number | null;
  pagina: number;
}

/** Um pré-pedido pelo número (etapa 4, spec 7.1): cabeçalho, itens e por que não dá para alterar. */
export interface PrePedidoCompleto {
  codPrePedido: number;
  posicao: string;
  codFornec: number;
  fornecedor: string;
  codPlPag: number;
  /** OBS1..OBS3. */
  obs: string[];
  itens: ItemDaLista[];
  /** D6, D17, D18, calculados pela API; vazio = pode alterar. */
  impedimentosDeAlterar: string[];
  /** Os planos por filial; vazio = todas no `codPlPag` (P5). */
  prazos: PrazoDaFilialLido[];
  /** A negociação gravada (spec 2026-12-29); vazia no pré-pedido da 9815 e no de antes dela. */
  termos: TermoDoPedido[];
}

/** A resposta do cancelamento (etapa 4, spec 7.2). */
export interface RespostaDoCancelamento {
  codPrePedido: number;
  posicao: "C";
}

// ── A impressão do pré-pedido (spec 2026-12-17-simulador-imprimir-pre-pedido). Espelham os DTOs da rota
// `GET /api/simulador-preco/pre-pedidos/{n}/impressao`. ──

/** Um item da folha. `pesoBruto` e `volume` já multiplicados pela quantidade, como no tracer da 9815. */
export interface ItemDaImpressao {
  nroItem: number;
  codProd: number;
  descricao: string | null;
  codFilial: string;
  razaoFilial: string | null;
  cnpjFilial: string | null;
  codFornec: number | null;
  fornecedor: string | null;
  qtPedida: number;
  prNet: number;
  prCompra: number;
  pesoBruto: number;
  volume: number;
  bnfDin: number;
  bnfMerc: number;
  prFinal: number;
  /** As unidades por caixa do cadastro (`PCPRODUT.QTUNITCX`). Só a planilha usa; nula sem cadastro. */
  qtUnitCx: number | null;
  /** O código do produto no fornecedor (`PCPRODUT.CODFAB`), para a planilha. */
  codFab: string | null;
  /** `PCPRODUT.CODAUXILIAR`, como está no cadastro: nem sempre é um código de barras. */
  codBarras: number | null;
}

/** Uma linha do quadro de agendamento: Fil, Contato, Email Agendamento e Email XML. */
export interface ContatoDaFilial {
  codFilial: string;
  fantasia: string | null;
  contato: string | null;
  emailAgendamento: string | null;
  emailXml: string | null;
}

/** Tudo o que a folha precisa. `comprador`, `prazo` e `fornecedorDoCabecalho` já vêm prontos para mostrar. */
export interface ImpressaoDoPrePedido {
  codPrePedido: number;
  posicao: string;
  dtLanc: string | null;
  comprador: string;
  fornecedorDoCabecalho: string;
  prazo: string;
  obs: string[];
  prazos: PrazoDaFilialLido[];
  itens: ItemDaImpressao[];
  contatos: ContatoDaFilial[];
}
