import type { ApuracaoChegando } from "@/lib/rentabilidade/fluxo";
import type { Ordem } from "@/lib/rentabilidade/ordenacao";
import type { ColunaRentabilidade, ResultadoRentabilidade } from "@/types/rentabilidade";

/**
 * O que a tela mostra enquanto as linhas chegam (ESPECIFICACAO_MUITAS_LINHAS §4.4): as primeiras linhas na grade e quantas já
 * vieram. Puro, para o `rt38` provar sem navegador.
 */
export interface Carga {
  /** Quantas linhas já chegaram. */
  linhas: number;
  /** Quantas vão chegar; `null` quando a API não sabe. */
  total: number | null;
  /** O primeiro bloco, com o total vazio. É o mesmo objeto do começo ao fim da carga. */
  previa: ResultadoRentabilidade;
}

/** De quanto em quanto tempo a contagem anda na tela, em ms. */
const PASSO_MS = 250;
/** Antes disso nada aparece: numa carga curta, a prévia só piscaria antes do resultado. */
const PASSOS_DE_ESPERA = 2;

/**
 * Avisa como vai a carga, do primeiro bloco em diante, até alguém chamar a função devolvida. Pelo relógio, e não a cada bloco: a
 * contagem anda no mesmo ritmo com a rede rápida ou lenta, e a página não se redesenha centenas de vezes.
 */
export function acompanhar(chegando: ApuracaoChegando, aoMudar: (carga: Carga) => void): () => void {
  const previa = chegando.previa();
  let passos = 0;
  const relogio = setInterval(() => {
    if (++passos >= PASSOS_DE_ESPERA) aoMudar({ linhas: chegando.quantas, total: chegando.cabecalho.total, previa });
  }, PASSO_MS);
  return () => clearInterval(relogio);
}

/**
 * As primeiras linhas a chegar são as primeiras da grade? O banco manda pela Receita Líquida, da maior para a menor, que é a ordem em
 * que a grade abre. Com outra ordem escolhida, ou no agrupamento por Data (o banco manda pela data), mostrá-las seria mostrar as
 * linhas erradas.
 */
export function temPrevia(colunas: readonly ColunaRentabilidade[], ordem: Ordem | null): boolean {
  if (colunas.some((c) => c.chave === "DATA")) return false;
  return ordem === null || (ordem.chave === "RECEITA_LIQUIDA" && ordem.direcao === "desc");
}

/** "120.000 linhas carregadas" ou, com o total conhecido, "120.000 de 480.000 linhas (25%)". */
export function textoDaCarga({ linhas, total }: Pick<Carga, "linhas" | "total">): string {
  const n = (v: number) => v.toLocaleString("pt-BR");
  if (total === null || linhas > total) return `${n(linhas)} linhas carregadas`;
  return `${n(linhas)} de ${n(total)} linhas (${Math.floor((100 * linhas) / total)}%)`;
}
