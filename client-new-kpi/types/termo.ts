import type { CondicoesDoTermo } from "@/lib/carrinho";
import type { ParametrosDoCenario, PercentualTrocavel } from "@/types/simulador-preco";

/**
 * As partes do Termo de Negociação, como a API as devolve (`GET /api/simulador-preco/partes`,
 * `PartesDoTermoDto`). Campo nulo = sem cadastro: o termo imprime `[ ]` para preencher à mão.
 */
export interface ParteDoTermo {
  codigo: string;
  razaoSocial: string | null;
  cnpj: string | null;
  ie: string | null;
  endereco: string | null;
  numero: string | null;
  bairro: string | null;
  cep: string | null;
  cidade: string | null;
  uf: string | null;
  /** Só do fornecedor: os dias do cadastro (PRAZO1..PRAZO6), "30/60/90". Nulo = sem cadastro. */
  prazoPagamento: string | null;
}

export interface PartesDoTermo {
  filiais: ParteDoTermo[];
  fornecedores: ParteDoTermo[];
}

// ── O termo gravado com o pré-pedido (spec 2026-12-29-simulador-alterar-com-as-escolhas-e-termo-gravado). Espelham
// `TermoGravadoDtos.cs`; a sp113 confere os nomes dos campos dos dois lados. ──

export interface CenarioDoTermoGravado {
  id: string;
  rotulo: string;
  icmsSobreCbs: boolean;
  /** Os parâmetros usados na conta. Nulos no 2026 (vêm da calculadora) e no item de carrinho de antes desta função. */
  parametros: ParametrosDoCenario | null;
  creditoSimples: number | null;
}

/** O que o comprador DIGITOU no item (T2): o que não está aqui veio do sistema. */
export interface EscolhasGravadas {
  netDigitado: boolean;
  /** Só os trocados no quadro; nulo (ou campo nulo) = vale o do cadastro. */
  percentuais: { [campo in PercentualTrocavel]?: number | null } | null;
  /** O ST de saída trocado, em R$. */
  stSaida: number | null;
}

/** Um item como o papel o mostra. Os quatro últimos são nulos no item de antes de o termo decompor os impostos. */
export interface ItemDoTermo {
  codProd: number;
  descricao: string | null;
  regimeSimples: boolean;
  qtdComprada: number;
  qtdBonificada: number;
  bonifGeraCredito: boolean;
  custoCompra: number;
  custoSemSt: number;
  vlStEntrada: number;
  percFreteFob: number;
  verbaPct: number;
  /** O sell in e o sell out em % (30/12/2026); zero nos termos gravados antes. A Verba total % não se grava: é a soma. */
  sellInPct: number;
  sellOutPct: number;
  baseVerba: "NET" | "GROSS" | null;
  verbaFixa: number;
  verbaUnit: number;
  ncm: string | null;
  cst: string | null;
  cClassTrib: string | null;
  situacaoRfb: string | null;
  percIpi: number;
  vlIpi: number;
  percIcmsEnt: number;
  percBaseRedEnt: number;
  vlSt: number;
  perPis: number;
  perCofins: number;
  percIva: number;
  percAliqInt: number;
  percAliqExt: number;
  efetivaCbs: number;
  efetivaIbsUf: number;
  efetivaIbsMun: number;
  custoNet: number;
  creditoUnit: number;
  icmsUnit: number | null;
  pisUnit: number | null;
  cofinsUnit: number | null;
  baseCreditoUnit: number | null;
}

/** O item com o que a alteração precisa e o papel não mostra. */
export interface ItemNegociado extends ItemDoTermo {
  /** Nulas no item que entrou no carrinho antes desta função: não dá para saber o que foi digitado. */
  escolhas: EscolhasGravadas | null;
  /** Só no item calculado com parâmetros diferentes dos do termo. */
  parametros?: ParametrosDoCenario | null;
  creditoSimples?: number | null;
}

interface CabecalhoDoTermo {
  codFilial: string;
  regiao: { numero: number | null; nome: string | null };
  condicoes: CondicoesDoTermo;
}

/** Um termo do pré-pedido: vai na gravação e volta na alteração. */
export interface TermoDoPedido extends CabecalhoDoTermo {
  cenario: CenarioDoTermoGravado;
  itens: ItemNegociado[];
}

/** Um termo para o papel: sem margem, sem o que foi digitado e sem parâmetros (T12). */
export interface TermoImpresso extends CabecalhoDoTermo {
  cenario: { id: string; rotulo: string; icmsSobreCbs: boolean };
  /** Como estavam no cadastro na hora de gravar (T8). */
  partes: { comprador: ParteDoTermo | null; fornecedor: ParteDoTermo | null; nome: string | null };
  itens: ItemDoTermo[];
}

/** Os termos de um pré-pedido (`GET /api/simulador-preco/pre-pedidos/{n}/termo`). Com `motivo`, não há o que imprimir. */
export interface TermosDoPrePedido {
  codPrePedido: number;
  posicao: string;
  dtLanc: string | null;
  motivo: string | null;
  termos: TermoImpresso[];
}
