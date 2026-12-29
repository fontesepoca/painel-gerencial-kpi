import type { Linhas } from "@/lib/rentabilidade/linhas";

/**
 * Os tipos da Rentabilidade (9815): espelham os DTOs de
 * `api-new-kpi/Application/Features/Rentabilidade/Dtos/RentabilidadeDtos.cs`. Se um mudar, o
 * outro muda junto.
 *
 * As datas chegam como texto ISO (`"2026-11-30"`); quem formata para a tela é a tarefa 21.
 */

export interface BaseDaSessao {
  id: string;
  rotulo: string;
}

/**
 * O período de comparação do pedido (`PeriodoDto`); as datas são `null` até a pessoa informar.
 *
 * `regra` é só da tela, e não vai à API: diz se o segundo período acompanha o primeiro (o atalho
 * relativo de onde ele veio) ou ficou onde a pessoa o pôs (`"fixo"`). Ver
 * `lib/rentabilidade/pedidoComparado.ts`.
 */
export interface ComparacaoDoPedido {
  inicio: string | null;
  fim: string | null;
  regra?: "mes-anterior" | "anterior" | "ano-anterior" | "fixo";
}

/** O pedido de apuração (`ApuracaoRentabilidadeDto`). Período `null` até a pessoa informar. */
export interface ApuracaoRentabilidade {
  filiais: string[];
  inicio: string | null;
  fim: string | null;
  /** `faturamento` | `venda` | `so-devolucao` | `resultado` */
  tipoAnalise: string;
  /** `[]` | `["faturado"]` | `["nao-faturado"]` | os dois */
  situacaoVenda: string[];
  /** `sim` | `nao` | `apenas` */
  clienteEspecial: string;
  fCont: boolean;
  deduzirDevolucao: boolean;
  ckt: boolean;
  /** `[]` | `["F"]` | `["J"]` | `["F","J"]` */
  tiposCliente: string[];
  /** 1 a 15; `[]` = todos. */
  tiposVenda: number[];
  /** Chaves do catálogo de dimensões. */
  agrupamentos: string[];
  /** Chave da dimensão → texto digitado ("197, 198"; no %ICMS, itens separados por `;`). */
  filtros: Record<string, string>;
  limiteGrafico: number;
  fornecedorExclusivo: boolean;
  /** O segundo período, na comparação; `null` na apuração de um período só. */
  comparacao: ComparacaoDoPedido | null;
  /** Os campos que as colunas calculadas da pessoa contam (`CODCLI`); ausente = nenhum. */
  contagens?: string[];
}

/**
 * `tipo` da coluna: `texto` (agrupamento), `valor`, `percentual`, `quantidade` ou `dias`. Dois são só da tela: `variacao` (a
 * comparação) e `calculada` (a conta da pessoa).
 */
export interface ColunaRentabilidade {
  chave: string;
  rotulo: string;
  tipo: string;
  casas: number;
  /** Só da tela: o que o `title` diz do título da coluna. */
  dica?: string;
  /** Só da tela: por que o total está vazio. */
  dicaDoTotal?: string;
}

/** Uma célula: número, texto (agrupamento e datas ISO) ou nulo. */
export type CelulaRentabilidade = string | number | null;

/**
 * O resultado de uma apuração. As `linhas` ficam guardadas por coluna, na ordem de `colunas`; `rodape` tem um valor por
 * coluna (`null` nas de agrupamento).
 */
export interface ResultadoRentabilidade {
  colunas: ColunaRentabilidade[];
  linhas: Linhas;
  rodape: CelulaRentabilidade[];
  /** Já arredondado a 3 casas; `null` sem o acesso 17. */
  percentualDespesas: number | null;
  /** Data ISO; `null` quando o estoque não entra. */
  estoqueApuradoEm: string | null;
  filtroAplicado: ApuracaoRentabilidade;
  base: BaseDaSessao;
  /** O segundo período; `null` na apuração de um período só. */
  comparacao: ComparacaoDoResultado | null;
}

/**
 * O segundo período do resultado: só as métricas, na ordem delas em `colunas`. A linha `i` é a mesma linha `i` de `linhas`, no
 * outro período.
 */
export interface ComparacaoDoResultado {
  linhas: Linhas;
  rodape: CelulaRentabilidade[];
  percentualDespesas: number | null;
  estoqueApuradoEm: string | null;
}

export interface FilialRentabilidade {
  codFilial: string;
  label: string;
  empresa: string;
  empresaCodigo: string;
  unidade: string;
  uf: string;
  ordem: number | null;
}

export interface TipoDeVenda {
  codigo: number;
  rotulo: string;
}

export type FiltroDaDimensao = "nenhum" | "codigos" | "decimal";

export interface DimensaoRentabilidade {
  chave: string;
  codigo: number;
  rotulo: string;
  posicao: number;
  /** Chave da dimensão-pai, quando é subopção. */
  pai: string | null;
  temLupa: boolean;
  filtro: FiltroDaDimensao;
}

export interface AcessosDaTela {
  veCusto: boolean;
  veDespesas: boolean;
  veEstoque: boolean;
  veCkt: boolean;
  /** Dimensão → códigos que a API impõe; a tela mostra preenchidos e travados. */
  filtrosTravados: Record<string, string>;
}

/** Os valores com que a 9815 abre a tela. */
export interface PadroesDaTela {
  tipoAnalise: string;
  clienteEspecial: string;
  deduzirDevolucao: boolean;
  tiposCliente: string[];
  tiposVenda: number[];
  limiteGrafico: number;
}

/** A resposta do `GET /api/rentabilidade/opcoes`. */
export interface OpcoesRentabilidade {
  filiais: FilialRentabilidade[];
  tiposVenda: TipoDeVenda[];
  dimensoes: DimensaoRentabilidade[];
  acessos: AcessosDaTela;
  padroes: PadroesDaTela;
}

/**
 * Uma parte da conta de uma coluna calculada (`ItemDaContaDto`). `valor`: a chave da coluna, o campo da contagem, o número com
 * ponto, o operador (`+ - * / ( ) ,`) ou a função (`NULLIF`, `DECODE`, `TRUNC`).
 */
export interface ItemDaConta {
  tipo: "coluna" | "contagem" | "numero" | "operador" | "funcao";
  valor: string;
}

/** Uma coluna calculada da pessoa (`ColunaCalculadaDto`). */
export interface ColunaCalculada {
  codigo: number;
  /** O nome gravado; vazio se não há. O que a tela mostra é `nomeDaColuna`. */
  nome: string;
  ativa: boolean;
  /** Tem contagem dentro de uma conta, ou usa a CBS ou o IBS: a 9815 não a executa. */
  soNaWeb: boolean;
  /** `null`: a web não lê a fórmula, e o `textoOriginal` a traz. */
  itens: ItemDaConta[] | null;
  textoOriginal: string | null;
}

/** A resposta do `GET /api/rentabilidade/colunas-calculadas` (`ColunasCalculadasDto`). */
export interface ColunasCalculadas {
  /** `false`: a base não guarda colunas calculadas, e a tela não mostra o botão. */
  disponivel: boolean;
  calculadas: ColunaCalculada[];
  /** As colunas da grade que uma conta pode usar. */
  colunas: { chave: string; rotulo: string; precisaDeCusto: boolean }[];
  /** Os campos que se pode contar sem repetir. */
  contagens: { campo: string; rotulo: string }[];
}

/** Uma linha da busca da lupa. `codigo` é texto: zero à esquerda não se perde. */
export interface ItemDeBusca {
  codigo: string;
  nome: string;
}

/** O pacote `cabecalho`: o que se sabe quando a primeira linha chega do banco. */
export interface CabecalhoDaApuracao extends Omit<ResultadoRentabilidade, "linhas" | "rodape" | "comparacao"> {
  /** Quantas linhas vão chegar; `null` quando a API não sabe. */
  total: number | null;
  comparacao: Pick<ComparacaoDoResultado, "percentualDespesas" | "estoqueApuradoEm"> | null;
}

/** O pacote `linhas`: arrays alinhados às colunas e, na comparação, as métricas do outro período. */
export interface LinhasDaApuracao {
  linhas: CelulaRentabilidade[][];
  comparado: CelulaRentabilidade[][] | null;
}

/** O pacote `fim`: os totais e quantas linhas a API mandou. */
export interface FimDaApuracao {
  quantidade: number;
  rodape: CelulaRentabilidade[];
  rodapeDoComparado: CelulaRentabilidade[] | null;
}

/**
 * Os pacotes do fluxo NDJSON da apuração, na ordem. Cancelado, o fluxo termina sem `fim` nem
 * `falha`.
 */
export type PacoteDaApuracao =
  | { tipo: "inicio"; dados: { base: BaseDaSessao; inicio: string } }
  | { tipo: "aguarde"; dados: { segundos: number } }
  | { tipo: "cabecalho"; dados: CabecalhoDaApuracao }
  | { tipo: "linhas"; dados: LinhasDaApuracao }
  | { tipo: "fim"; dados: FimDaApuracao }
  | { tipo: "falha"; dados: { mensagem: string } };
