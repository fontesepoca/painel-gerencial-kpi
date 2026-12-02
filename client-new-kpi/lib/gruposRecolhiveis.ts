import type { Classe } from "@/types/simulador-preco";

/**
 * Os grupos da grade do simulador que encolhem e expandem (spec 2026-12-02-simulador-grupos-
 * recolhiveis; Gabriel, 02/12/2026: "sanfonar"). Encolhido, o grupo fica só com a coluna-resumo — a
 * ÚLTIMA dele: o Totalizador (Entrada, Custo, Saída) ou o Preço final (Preço).
 *
 * As células escondidas CONTINUAM na página (`display:none` pela classe `recolhe-<grupo>` da
 * tabela, no globals.css): assim o `nth-child` das faixas de cor não muda. `primeira` é a posição
 * (nth-child) da primeira coluna do grupo — as mesmas do globals.css; coluna nova antes delas muda
 * os dois juntos. Teste: sp31.
 */

export type GrupoRecolhivel = "vendas" | "entrada" | "custo" | "saida" | "preco";

/**
 * `fica`: a coluna que sobra com o grupo encolhido. As Vendas (02/12/2026) ficam com a PRIMEIRA, o
 * mês corrente; os outros, com a ÚLTIMA (o Totalizador, ou o Preço final). Desde 02/12/2026 as
 * Vendas (11–14) entram antes da Compra (15–18), e tudo depois andou 4 posições.
 */
export const GRUPOS_RECOLHIVEIS: ReadonlyArray<{
  id: GrupoRecolhivel;
  primeira: number;
  colunas: number;
  fica: "primeira" | "ultima";
}> = [
  { id: "vendas", primeira: 11, colunas: 4, fica: "primeira" },
  { id: "entrada", primeira: 19, colunas: 6, fica: "ultima" },
  { id: "custo", primeira: 25, colunas: 3, fica: "ultima" },
  { id: "saida", primeira: 28, colunas: 6, fica: "ultima" },
  { id: "preco", primeira: 34, colunas: 2, fica: "ultima" },
];

const POR_ID = Object.fromEntries(GRUPOS_RECOLHIVEIS.map((g) => [g.id, g])) as Record<
  GrupoRecolhivel,
  (typeof GRUPOS_RECOLHIVEIS)[number]
>;

/** O `colSpan` do título do grupo: todas as colunas aberto, só a coluna-resumo encolhido. */
export function colunasDoGrupo(grupo: GrupoRecolhivel, recolhidos: ReadonlySet<GrupoRecolhivel>): number {
  return recolhidos.has(grupo) ? 1 : POR_ID[grupo].colunas;
}

/** Quantas colunas somem — a desconto do `colSpan` das linhas que cruzam a tabela inteira. */
export function colunasEscondidas(
  recolhidos: ReadonlySet<GrupoRecolhivel>,
  ocultas: ReadonlySet<ColunaOpcional> = new Set(),
): number {
  const dosGrupos = GRUPOS_RECOLHIVEIS.reduce((soma, g) => soma + (recolhidos.has(g.id) ? g.colunas - 1 : 0), 0);
  return dosGrupos + COLUNAS_OPCIONAIS.filter((c) => ocultas.has(c.id)).length;
}

/** Um conjunto NOVO com o grupo trocado (estado do React: o anterior não muda). */
export function alternarGrupo(
  recolhidos: ReadonlySet<GrupoRecolhivel>,
  grupo: GrupoRecolhivel,
): ReadonlySet<GrupoRecolhivel> {
  const novo = new Set(recolhidos);
  if (novo.has(grupo)) novo.delete(grupo);
  else novo.add(grupo);
  return novo;
}

/** As classes da tabela que escondem as colunas (globals.css), na ordem da grade. */
export function classesDosRecolhidos(recolhidos: ReadonlySet<GrupoRecolhivel>): string {
  return GRUPOS_RECOLHIVEIS.filter((g) => recolhidos.has(g.id))
    .map((g) => `recolhe-${g.id}`)
    .join(" ");
}

/**
 * AS COLUNAS OPCIONAIS (menu "Filtros", spec 2026-12-02-simulador-menu-de-filtros; Gabriel,
 * 02/12/2026): Classe Trib, CST e NCM · Tributação, que se escondem pelo menu. Mesmo jeito dos
 * grupos: a classe `oculta-<id>` na tabela esconde a coluna da posição (nth-child), no globals.css.
 */
export type ColunaOpcional = "classeTrib" | "cst" | "ncm";

export const COLUNAS_OPCIONAIS: ReadonlyArray<{ id: ColunaOpcional; posicao: number; rotulo: string }> = [
  { id: "classeTrib", posicao: 4, rotulo: "Classe Trib" },
  { id: "cst", posicao: 5, rotulo: "CST" },
  { id: "ncm", posicao: 6, rotulo: "NCM" },
];

/** O `colSpan` do título vazio sobre as duas classes, Classe Trib, CST e NCM (5 com tudo à vista). */
export function colunasAntesDoEstoque(ocultas: ReadonlySet<ColunaOpcional>): number {
  return 2 + COLUNAS_OPCIONAIS.filter((c) => !ocultas.has(c.id)).length;
}

/** As classes da tabela que escondem as colunas opcionais, na ordem da grade. */
export function classesDasOcultas(ocultas: ReadonlySet<ColunaOpcional>): string {
  return COLUNAS_OPCIONAIS.filter((c) => ocultas.has(c.id))
    .map((c) => `oculta-${c.id}`)
    .join(" ");
}

/**
 * O aviso do botão "Filtros": quantas opções estão fora do padrão — o Giro sem todas as classes, o
 * fora de linha ligado e cada coluna escondida. Com o menu fechado, é o que lembra o comprador.
 */
export function foraDoPadrao(classes: readonly Classe[], foraDeLinha: boolean, ocultas: ReadonlySet<ColunaOpcional>): number {
  const giro = new Set(classes).size < 3 ? 1 : 0;
  return giro + (foraDeLinha ? 1 : 0) + COLUNAS_OPCIONAIS.filter((c) => ocultas.has(c.id)).length;
}

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

/**
 * Os títulos das colunas de Vendas (spec 2026-12-02-simulador-vendas-por-mes; opção A do Gabriel):
 * o mês corrente e os três anteriores PELO CALENDÁRIO — `QTVENDMES`, `QTVENDMES1`, `2` e `3` da
 * PCEST. Ex.: 02/12/2026 → Dez/26, Nov/26, Out/26, Set/26.
 */
export function rotulosDasVendas(hoje: Date): [string, string, string, string] {
  const rotulo = (atras: number) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - atras, 1);
    return `${MESES[d.getMonth()]}/${String(d.getFullYear() % 100).padStart(2, "0")}`;
  };
  return [rotulo(0), rotulo(1), rotulo(2), rotulo(3)];
}
