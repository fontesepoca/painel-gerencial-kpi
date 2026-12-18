/**
 * A LINHA "TOTAL" DO PRODUTO nas várias filiais (spec 2026-12-03-simulador-total-por-produto;
 * Gabriel, 03/12/2026: "F7 estoque 100, F27 estoque 150 → total 250"). Soma o Estoque, as Vendas e
 * as Qtd. negociada e bonificada; o resto da linha fica vazio na tela (custos e preços são de cada
 * filial). Teste: sp33.
 */

import { coberturaDoTotal, coberturaNoRitmoDoTotal, giroDiario, giroDoMes, ritmoDoMes } from "@/lib/coberturaDoEstoque";

/** Os campos que somam, na ordem das colunas da grade (vendas do mais antigo ao corrente). */
export const CAMPOS_DO_TOTAL = [
  "qtEstGer",
  "qtReserv",
  "qtBloqueada",
  "estoqueDisponivel",
  "qtVendMes3",
  "qtVendMes2",
  "qtVendMes1",
  "qtVendMes",
  "qtdComprada",
  "qtdBonificada",
] as const;

export type CampoDoTotal = (typeof CAMPOS_DO_TOTAL)[number];
export type ValoresDaFilial = Record<CampoDoTotal, number | null>;

/** A compra é da LINHA; o resto (estoque e vendas) é da FILIAL. */
const CAMPOS_DA_LINHA: ReadonlySet<CampoDoTotal> = new Set(["qtdComprada", "qtdBonificada"]);

/**
 * A soma de cada campo. Nulo (filial sem PCEST, nada digitado) conta como zero; se TODAS as filiais
 * forem nulas naquele campo, o total fica nulo — em branco na tela, como as células das filiais.
 * Com `codFilial`, a linha "#2" (mesma filial, outra tributação) não soma de novo o estoque e as
 * vendas da filial, que são os mesmos; a compra de cada linha soma (revisão de 17/12/2026, sp33).
 */
export function somarFiliais(filiais: readonly (ValoresDaFilial & { codFilial?: string | null })[]): ValoresDaFilial {
  const total = {} as ValoresDaFilial;
  const primeiraDaFilial = filiais.map((f, i) => f.codFilial == null || filiais.findIndex((g) => g.codFilial === f.codFilial) === i);
  for (const campo of CAMPOS_DO_TOTAL) {
    let soma: number | null = null;
    for (const [i, f] of filiais.entries()) {
      if (!CAMPOS_DA_LINHA.has(campo) && !primeiraDaFilial[i]) continue;
      const v = f[campo];
      if (v !== null) soma = (soma ?? 0) + v;
    }
    total[campo] = soma;
  }
  return total;
}

/**
 * A quantidade da compra que a célula MOSTRA: a travada pelos totais da negociação vence a digitada
 * (é o que `CelulaDaCompra` exibe). O total soma o que o comprador está vendo.
 */
export function quantidadeNaTela(gravado: number | null, trava: { valor: number } | null | undefined): number | null {
  return trava ? trava.valor : gravado;
}

/** O que cada filial traz para o G. Mês e as coberturas do TOTAL. */
export interface FilialDaCobertura {
  codFilial: string | null;
  disp: number | null;
  m1: number | null;
  m2: number | null;
  m3: number | null;
  vendaAteOntem: number | null;
  diasPassados: number | null;
  diasDoMes: number | null;
  /** Os dias úteis do giro diário (18/12/2026). Ausente (o papel) = sem G. dia. */
  diasGiro?: number | null;
}

/**
 * O G. Mês e as duas coberturas do TOTAL do produto (spec 2026-12-17-simulador-giro-e-cobertura):
 * soma antes de dividir, e cada FILIAL entra uma vez (a linha "#2" é a mesma filial com outra
 * tributação e repete o estoque e as vendas). As contas são as de `lib/coberturaDoEstoque.ts`.
 */
export function coberturaDoProduto(filiais: readonly FilialDaCobertura[]): {
  giroMes: number;
  /** G. dia do TOTAL: a soma dos G. dia das filiais, cada uma uma vez (18/12/2026). */
  giroDiario: number;
  cobertura: number | null;
  coberturaRitmo: number | null;
} {
  const umaPorFilial = [...new Map(filiais.map((f) => [f.codFilial, f])).values()];
  const giros = umaPorFilial.map((f) => ({ disp: f.disp ?? 0, giro: giroDoMes(f.m1, f.m2, f.m3) }));
  const ritmos = umaPorFilial.map((f) => ({
    disp: f.disp ?? 0,
    ritmo: ritmoDoMes(f.vendaAteOntem, f.diasPassados ?? 0, f.diasDoMes ?? 0),
  }));
  return {
    giroMes: Math.round(giros.reduce((s, g) => s + g.giro, 0) * 100) / 100,
    giroDiario:
      Math.round(
        umaPorFilial.reduce((s, f) => s + giroDiario({ m0: f.vendaAteOntem, m1: f.m1, m2: f.m2, m3: f.m3, dias: f.diasGiro }), 0) * 100,
      ) / 100,
    cobertura: coberturaDoTotal(giros),
    coberturaRitmo: coberturaNoRitmoDoTotal(ritmos),
  };
}
