import { chaveDaConsulta, type AjustesPorConsulta, type TotaisPorConsulta } from "@/lib/rascunhoSimulacao";
import type { SimulacaoGuardada } from "@/hooks/useSimulacaoGuardada";

/**
 * O MODO COMPRA do simulador (spec 2026-12-03-simulador-modo-compra-design; Gabriel, 03/12/2026).
 *
 * No modo Simulação a grade mostra a simulação salva e o "Salvar simulação" a grava. No modo Compra
 * a grade abre LIMPA (do SQL), as edições ficam só na memória da aba até o F5 (`EdicoesDaCompra`) e
 * nunca gravam por cima da simulação salva. O "Importar simulação" copia uma salva para elas.
 * Teste: sp37.
 */

export type ModoDoSimulador = "simulacao" | "compra";

/** As edições do modo Compra: o mesmo formato das da simulação, por consulta (filial + região). */
export interface EdicoesDaCompra {
  ajustes: AjustesPorConsulta;
  totais: TotaisPorConsulta;
}

export const COMPRA_VAZIA: EdicoesDaCompra = { ajustes: {}, totais: {} };

export interface SimulacaoParaImportar {
  consulta: string;
  codFilial: string;
  numRegiao: number;
  nomeRegiao: string | null;
  /** Produtos editados na simulação salva. */
  produtos: number;
  /** Tem totais da negociação salvos. */
  comTotais: boolean;
}

type Salvas = Pick<SimulacaoGuardada, "consultas" | "totais">;

/** As simulações salvas das filiais e regiões DA TELA que têm alguma coisa (edição ou totais). */
export function simulacoesParaImportar(
  naTela: readonly { codFilial: string; numRegiao: number; nome: string | null }[],
  salvas: Salvas,
): SimulacaoParaImportar[] {
  return naTela.flatMap((r) => {
    const consulta = chaveDaConsulta(r.codFilial, r.numRegiao);
    const produtos = Object.keys(salvas.consultas[consulta] ?? {}).length;
    const comTotais = Object.keys(salvas.totais?.[consulta] ?? {}).length > 0;
    if (produtos === 0 && !comTotais) return [];
    return [{ consulta, codFilial: r.codFilial, numRegiao: r.numRegiao, nomeRegiao: r.nome, produtos, comTotais }];
  });
}

/**
 * Copia a simulação salva de uma filial + região para as edições da compra, no lugar das que havia
 * ali. É CÓPIA: editar a compra depois não mexe na simulação salva.
 */
export function importarSimulacao(compra: EdicoesDaCompra, salvas: Salvas, consulta: string): EdicoesDaCompra {
  return {
    ajustes: { ...compra.ajustes, [consulta]: structuredClone(salvas.consultas[consulta] ?? {}) },
    totais: { ...compra.totais, [consulta]: structuredClone(salvas.totais?.[consulta] ?? {}) },
  };
}

/** Quantas edições a compra tem numa consulta: produtos editados + famílias com totais. */
export function edicoesNaCompra(compra: EdicoesDaCompra, consulta: string): number {
  return Object.keys(compra.ajustes[consulta] ?? {}).length + Object.keys(compra.totais[consulta] ?? {}).length;
}
