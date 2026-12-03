import type { Classe } from "@/types/simulador-preco";

/**
 * Os grupos da grade do simulador que encolhem e expandem (spec 2026-12-02-simulador-grupos-
 * recolhiveis; Gabriel, 02/12/2026: "sanfonar"). Encolhido, o grupo fica só com UMA coluna (`fica`).
 *
 * Desde 03/12/2026 (spec 2026-12-03-simulador-escolher-colunas) o que esconder é decidido em
 * `lib/colunasDaGrade.ts`, que junta a setinha com o painel de colunas e gera o CSS. Aqui ficam só
 * os grupos que encolhem, os títulos dos meses das vendas e o aviso do menu Filtros. Teste: sp31.
 */

export type GrupoRecolhivel = "vendas" | "entrada" | "custo" | "saida" | "preco";

/**
 * `fica`: a coluna que sobra com o grupo encolhido — hoje sempre a ÚLTIMA: o Totalizador/CMV, o Preço
 * antes reforma e, nas Vendas, o mês corrente (desde 03/12/2026 os meses vão do mais antigo ao
 * corrente; antes o corrente era o primeiro). `primeira` é a posição
 * (nth-child) — as mesmas de `GRUPOS_DA_GRADE` e das faixas do globals.css.
 */
export const GRUPOS_RECOLHIVEIS: ReadonlyArray<{
  id: GrupoRecolhivel;
  primeira: number;
  colunas: number;
  fica: "primeira" | "ultima";
}> = [
  { id: "vendas", primeira: 11, colunas: 4, fica: "ultima" },
  { id: "entrada", primeira: 19, colunas: 6, fica: "ultima" },
  { id: "custo", primeira: 25, colunas: 3, fica: "ultima" },
  { id: "saida", primeira: 28, colunas: 6, fica: "ultima" },
  { id: "preco", primeira: 34, colunas: 2, fica: "ultima" },
];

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

/**
 * O aviso do botão "Filtros": quantas opções estão fora do padrão — a Curva ABC sem todas as
 * classes e o fora de linha ligado. Com o menu fechado, é o que lembra o comprador. (As colunas
 * escondidas saíram do Filtros em 03/12/2026: têm o aviso do botão do canto da grade.)
 */
export function foraDoPadrao(classes: readonly Classe[], foraDeLinha: boolean): number {
  const curva = new Set(classes).size < 3 ? 1 : 0;
  return curva + (foraDeLinha ? 1 : 0);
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
