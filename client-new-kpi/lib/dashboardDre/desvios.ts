/** Quantas vezes a média da conta um lançamento precisa valer para ser sinalizado. */
export const FATOR_DE_DESVIO = 3;

export function mediaDaConta(valores: readonly number[]): number {
  if (valores.length === 0) return 0;
  return valores.reduce((s, v) => s + Math.abs(v), 0) / valores.length;
}

export interface Desvio {
  /** Quantas vezes a média. Nulo quando a média é zero: não existe razão sobre zero. */
  vezes: number | null;
  relevante: boolean;
}

/**
 * O desvio de um lançamento contra a média da conta **no recorte carregado**. É só destaque para o
 * analista: nenhum lançamento sai de soma nenhuma por causa disto — decidir o que é atípico é
 * dele, e remover do total faria a tela divergir da 9815.
 */
export function desvioDoLancamento(valor: number, media: number, fator = FATOR_DE_DESVIO): Desvio {
  if (media === 0) return { vezes: null, relevante: false };
  const vezes = Math.round((Math.abs(valor) / media) * 100) / 100;
  return { vezes, relevante: vezes >= fator };
}

export interface FatiaDeFornecedor {
  fornecedor: string;
  valor: number;
  percentual: number;
}

const SEM_FORNECEDOR = "(sem fornecedor)";

/** Os `topN` fornecedores que mais pesam no recorte e o resto agrupado — a concentração. */
export function concentracao(
  lancamentos: readonly { fornecedor: string | null; valor: number }[],
  topN: number,
): { top: FatiaDeFornecedor[]; demais: FatiaDeFornecedor } {
  const porFornecedor = new Map<string, number>();
  for (const l of lancamentos) {
    const nome = l.fornecedor?.trim() || SEM_FORNECEDOR;
    porFornecedor.set(nome, (porFornecedor.get(nome) ?? 0) + Math.abs(l.valor));
  }

  const total = [...porFornecedor.values()].reduce((s, v) => s + v, 0);
  const ordenados = [...porFornecedor.entries()].sort((a, b) => b[1] - a[1]);
  const pct = (v: number) => (total === 0 ? 0 : Math.round((v / total) * 10000) / 100);

  const top = ordenados
    .slice(0, topN)
    .map(([fornecedor, valor]) => ({ fornecedor, valor, percentual: pct(valor) }));
  const resto = ordenados.slice(topN).reduce((s, [, v]) => s + v, 0);
  const somaTop = top.reduce((s, x) => s + x.percentual, 0);

  return {
    top,
    demais: {
      fornecedor: "Demais",
      valor: resto,
      percentual: total === 0 ? 0 : Math.round((100 - somaTop) * 100) / 100,
    },
  };
}
