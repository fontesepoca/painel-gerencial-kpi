import type { FiltrosDoDashboard } from "./filtros";
import type { FiltroDetalhe } from "@/types/dre-gerencial";

/**
 * O filtro do detalhamento a partir dos filtros do dashboard, na análise de C. Custo Principal
 * (a mesma que o painel apura). `periodo` escolhe as datas: a Investigação pede o principal; a
 * comparação dos Centros pede os dois (08/12/2026). O `bloco` do detalhe é estrutural
 * (operacional, pós-operacional) e não depende do período — o mesmo `detalhe` da linha serve
 * para a base trocando só as datas.
 */
export function filtroDoDetalhe(
  f: FiltrosDoDashboard,
  periodo: "principal" | "base" = "principal",
): Omit<FiltroDetalhe, "tipo" | "bloco" | "chave"> {
  return {
    filiais: f.filiais,
    dataInicio: periodo === "principal" ? f.inicio : f.baseInicio,
    dataFim: periodo === "principal" ? f.fim : f.baseFim,
    regime: f.regime,
    analise: "ccusto-principal",
    modo: "meses",
    anos: [],
    fornecedores: [],
  };
}
