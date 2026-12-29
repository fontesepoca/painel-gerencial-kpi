import type { CelulaRentabilidade, ColunaRentabilidade } from "@/types/rentabilidade";

/**
 * A ordenação local da grade da Rentabilidade (ESPECIFICACAO §6.3): a ordem padrão é a da 9815 —
 * receita líquida decrescente, o `ORDER BY` dela —, e clicar num cabeçalho reordena na tela, sem
 * nova consulta. O Rank é a posição na ordem atual. Puro, para o `rt21` provar sem navegador.
 */

export type Direcao = "asc" | "desc";

/**
 * A ordem escolhida, **pela chave da coluna** e não pelo índice: numa nova apuração as colunas
 * podem ser outras (outro agrupamento, outro acesso), e a mesma chave acha a mesma coluna.
 */
export interface Ordem {
  chave: string;
  direcao: Direcao;
}

/** A coluna da ordem da 9815. */
const CHAVE_PADRAO = "RECEITA_LIQUIDA";

/** Uma instância só: `localeCompare` cria um colador a cada chamada, e são milhares. */
const COLADOR = new Intl.Collator("pt-BR", { numeric: true });

export const vazio = (v: CelulaRentabilidade | undefined): boolean => v === null || v === undefined || v === "";

export function comparar(a: string | number, b: string | number): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  // Texto em pt-BR, com os números dentro dele comparados como número: `Á` fica junto de `A`, e
  // as datas ISO ("2026-11-05" < "2026-11-30") e os códigos que vierem como texto ordenam certo.
  return COLADOR.compare(String(a), String(b));
}

/**
 * As linhas na ordem da coluna `indice`, sem alterar a entrada (devolve outra lista, com as
 * mesmas linhas).
 *
 * - **Estável:** empate mantém a ordem em que as linhas estavam — a da 9815. Sem isso, ordenar
 *   pela própria RL embaralharia os empates, e a grade discordaria da 9815 sem razão.
 * - **Vazio (`null` ou `""`) sempre no fim**, nas duas direções: ausência não é menor nem maior, e
 *   no topo de uma ordem crescente ela só esconderia os valores.
 * - Número compara como número; texto, em pt-BR.
 */
export function ordenar<L extends readonly CelulaRentabilidade[]>(
  linhas: readonly L[],
  indice: number,
  direcao: Direcao,
): L[] {
  const sinal = direcao === "asc" ? 1 : -1;
  const posicoes = linhas.map((_, i) => i);
  posicoes.sort((i, j) => {
    const a = linhas[i]?.[indice];
    const b = linhas[j]?.[indice];
    const aVazio = vazio(a);
    const bVazio = vazio(b);
    if (aVazio || bVazio) return aVazio === bVazio ? i - j : aVazio ? 1 : -1;
    const c = comparar(a as string | number, b as string | number);
    return c !== 0 ? sinal * c : i - j;
  });
  return posicoes.map((i) => linhas[i] as L);
}

/** A ordem com que a grade abre: RL decrescente. Sem a coluna (não acontece hoje), a da API. */
export function ordemPadrao(colunas: readonly ColunaRentabilidade[]): Ordem | null {
  return colunas.some((c) => c.chave === CHAVE_PADRAO) ? { chave: CHAVE_PADRAO, direcao: "desc" } : null;
}

/**
 * A ordem que vale nas colunas de agora, com o índice: a escolhida, se a coluna dela ainda existe;
 * senão a padrão. `null` = a ordem em que a API mandou.
 */
export function resolverOrdem(
  ordem: Ordem | null,
  colunas: readonly ColunaRentabilidade[],
): { indice: number; direcao: Direcao } | null {
  const escolhida = ordem === null ? -1 : colunas.findIndex((c) => c.chave === ordem.chave);
  if (ordem !== null && escolhida >= 0) return { indice: escolhida, direcao: ordem.direcao };
  const padrao = ordemPadrao(colunas);
  return padrao === null ? null : { indice: colunas.findIndex((c) => c.chave === padrao.chave), direcao: padrao.direcao };
}

/**
 * O clique num cabeçalho. Na coluna da ordem atual, **alterna a direção**. Noutra, começa pelo que
 * se procura nela: número decrescente (quem clica em Lucro Bruto procura o maior), texto crescente
 * (nome se procura de A a Z). Dois estados, e não três como no detalhamento da DRE: a "ordem
 * original" aqui é a própria RL decrescente, a um clique dela.
 */
export function proximaOrdem(atual: Ordem | null, coluna: ColunaRentabilidade): Ordem {
  if (atual !== null && atual.chave === coluna.chave) {
    return { chave: coluna.chave, direcao: atual.direcao === "asc" ? "desc" : "asc" };
  }
  return { chave: coluna.chave, direcao: coluna.tipo === "texto" ? "asc" : "desc" };
}
