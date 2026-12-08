/** Contratos de /api/dashboard-dre — espelham `DashboardDreDtos.cs`. */

import type { DetalheDisponivel } from "@/types/dre-gerencial";

/** De onde veio a base: duas regras sobre o período principal, ou datas livres. */
export type Comparacao = "anterior" | "ano-anterior" | "personalizado";

export interface Variacao {
  base: number;
  absoluta: number;
  /** Em pontos (25 = +25%), com o mesmo sinal da absoluta. Nulo quando a base é zero. */
  percentual: number | null;
}

export interface Kpi {
  codigo: string;
  rotulo: string;
  maiorEMelhor: boolean;
  pendente: boolean;
  valor: number | null;
  margemPercentual: number | null;
  variacao: Variacao | null;
}

export interface PontoDeSerie {
  rotulo: string;
  inicio: string;
  receitaLiquida: number;
  resultadoOperacional: number;
  lucroLiquido: number;
  margemBruta: number | null;
  margemOperacional: number | null;
  margemLiquida: number | null;
}

export interface LinhaDaMatriz {
  chaveOrdem: string;
  descricao: string;
  papel: string | null;
  calculada: boolean;
  naoSoma: boolean;
  atual: number;
  base: number | null;
  variacaoAbsoluta: number | null;
  variacaoPercentual: number | null;
  percentualAv: number | null;
  detalhe: DetalheDisponivel | null;
}

export interface FatiaDeCusto {
  descricao: string;
  valor: number;
  percentualDoTotal: number;
}

interface BaseDaResposta {
  id: string;
  rotulo: string;
}

export interface RespostaExecutiva {
  comparacao: Comparacao;
  inicio: string;
  fim: string;
  baseInicio: string | null;
  baseFim: string | null;
  kpis: Kpi[];
  serie: PontoDeSerie[];
  matriz: LinhaDaMatriz[];
  composicao: FatiaDeCusto[];
  avisos: string[];
  apuradoEm: string;
  duracaoMs: number;
  base: BaseDaResposta | null;
}

export interface Centro {
  chaveOrdem: string;
  descricao: string;
  atual: number;
  base: number | null;
  variacaoAbsoluta: number | null;
  variacaoPercentual: number | null;
  percentualDoTotal: number;
  detalhe: DetalheDisponivel | null;
}

export interface RespostaCentros {
  comparacao: Comparacao;
  inicio: string;
  fim: string;
  baseInicio: string | null;
  baseFim: string | null;
  totalAtual: number;
  totalBase: number | null;
  centros: Centro[];
  avisos: string[];
  apuradoEm: string;
  duracaoMs: number;
  base: BaseDaResposta | null;
}

export interface BarraDePonte {
  rotulo: string;
  chaveOrdem: string | null;
  delta: number;
  detalhe: DetalheDisponivel | null;
}

export interface Ponte {
  totalizador: string;
  valorBase: number;
  valorAtual: number;
  barras: BarraDePonte[];
}

export interface Oscilacao {
  chaveOrdem: string;
  descricao: string;
  atual: number;
  base: number;
  delta: number;
  deltaPercentual: number | null;
  nova: boolean;
  recorrente: boolean;
  detalhe: DetalheDisponivel | null;
}

export interface RespostaInvestigacao {
  comparacao: Comparacao;
  analise: string;
  inicio: string;
  fim: string;
  baseInicio: string | null;
  baseFim: string | null;
  /** A ponte do Lucro Líquido e a do Resultado Operacional; vazio sem período base. */
  pontes: Ponte[];
  oscilacoes: Oscilacao[];
  pisoAbsoluto: number;
  pisoPercentual: number;
  avisos: string[];
  apuradoEm: string;
  duracaoMs: number;
  base: BaseDaResposta | null;
}

/** As três telas de uma só apuração — `POST /api/dashboard-dre/painel` (08/12/2026). */
export interface RespostaPainel {
  executiva: RespostaExecutiva;
  centros: RespostaCentros;
  investigacao: RespostaInvestigacao;
}
