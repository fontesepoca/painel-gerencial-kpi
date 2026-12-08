import { escalaLinear } from "@/lib/dashboardDre/escalas";
import type { LadoDoEquilibrio } from "@/types/dashboard-dre";

/**
 * A geometria do gráfico do Ponto de Equilíbrio (08/12/2026). Eixo horizontal: receita líquida
 * (o DRE não conta unidades). Duas retas:
 *
 *   receita(x) = x
 *   custo(x)   = fixas + x × (1 − MC ÷ RL)     — o CMV e as variáveis crescem com a receita
 *
 * Elas se cruzam no ponto de equilíbrio. Na receita do período, a distância entre as duas é
 * `MC − fixas` = Lucro Bruto + Sub-Total. NÃO é o Resultado Operacional do DRE, que parte do
 * SUBTOTAL POSITIVO (o Lucro Bruto mais as linhas de receita entre ele e o Sub-Total).
 *
 * Premissa (a do próprio ponto de equilíbrio): custo variável proporcional à receita e o mesmo
 * mix de vendas em qualquer volume.
 */
export type TipoDoTrecho = "lucro" | "prejuizo";

export interface TrechoDoGrafico {
  de: number;
  ate: number;
  tipo: TipoDoTrecho;
}

export interface GeometriaDoEquilibrio {
  /** Fim do eixo horizontal, arredondado para uma marca "bonita". */
  xMax: number;
  yMin: number;
  yMax: number;
  custo: (receita: number) => number;
  /** Faixas entre as retas, já cortadas no cruzamento: prejuízo (custo acima) e lucro. */
  trechos: TrechoDoGrafico[];
  /** Receita − custo total na receita do período: Lucro Bruto + Sub-Total. */
  resultadoNaReceita: number;
}

/** Nulo sem receita: sem ela não há proporção variável, e não há reta de custo para desenhar. */
export function geometriaDoEquilibrio(
  l: LadoDoEquilibrio,
  base: LadoDoEquilibrio | null,
): GeometriaDoEquilibrio | null {
  if (!(l.receitaLiquida > 0)) return null;

  const proporcaoDeContribuicao = l.margemDeContribuicao / l.receitaLiquida;
  const custo = (x: number) => l.fixas + x * (1 - proporcaoDeContribuicao);
  const folga = (x: number) => custo(x) - x; // > 0: prejuízo

  const alvo =
    1.25 *
    Math.max(
      l.receitaLiquida,
      l.pontoDeEquilibrio ?? 0,
      base?.receitaLiquida ?? 0,
      base?.pontoDeEquilibrio ?? 0,
    );
  const xMax = escalaLinear(0, alvo, 1).dom[1];

  const cortes = [0, xMax];
  if (proporcaoDeContribuicao !== 0) {
    const cruzamento = l.fixas / proporcaoDeContribuicao;
    if (cruzamento > 0 && cruzamento < xMax) cortes.splice(1, 0, cruzamento);
  }

  const trechos: TrechoDoGrafico[] = [];
  for (let i = 0; i < cortes.length - 1; i++) {
    const de = cortes[i]!;
    const ate = cortes[i + 1]!;
    const f = folga((de + ate) / 2);
    if (f !== 0) trechos.push({ de, ate, tipo: f > 0 ? "prejuizo" : "lucro" });
  }

  const extremos = [0, xMax, custo(0), custo(xMax)];
  return {
    xMax,
    yMin: Math.min(...extremos),
    yMax: Math.max(...extremos),
    custo,
    trechos,
    resultadoNaReceita: l.margemDeContribuicao - l.fixas,
  };
}
