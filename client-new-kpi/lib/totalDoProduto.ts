/**
 * A LINHA "TOTAL" DO PRODUTO nas várias filiais (spec 2026-12-03-simulador-total-por-produto;
 * Gabriel, 03/12/2026: "F7 estoque 100, F27 estoque 150 → total 250"). Soma o Estoque, as Vendas e
 * as Qtd. negociada e bonificada; o resto da linha fica vazio na tela (custos e preços são de cada
 * filial). Teste: sp33.
 */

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

/**
 * A soma de cada campo. Nulo (filial sem PCEST, nada digitado) conta como zero; se TODAS as filiais
 * forem nulas naquele campo, o total fica nulo — em branco na tela, como as células das filiais.
 */
export function somarFiliais(filiais: readonly ValoresDaFilial[]): ValoresDaFilial {
  const total = {} as ValoresDaFilial;
  for (const campo of CAMPOS_DO_TOTAL) {
    let soma: number | null = null;
    for (const f of filiais) {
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
