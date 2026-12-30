import type { Classe } from "@/types/simulador-preco";

/**
 * Os grupos da grade do simulador que encolhem e expandem (spec 2026-12-02-simulador-grupos-
 * recolhiveis; Gabriel, 02/12/2026: "sanfonar"). Encolhido, o grupo fica só com UMA coluna (`fica`).
 *
 * Desde 03/12/2026 (spec 2026-12-03-simulador-escolher-colunas) o que esconder é decidido em
 * `lib/colunasDaGrade.ts`, que junta a setinha com o painel de colunas e gera o CSS. Aqui ficam só
 * os grupos que encolhem, os títulos dos meses das vendas e o aviso do menu Filtros. Teste: sp31.
 */

export type GrupoRecolhivel = "identificacao" | "estoque" | "vendas" | "compra" | "entrada" | "custo" | "saida" | "reforma" | "preco";

/**
 * `fica`: a coluna que sobra com o grupo encolhido — a PRIMEIRA na Identificação (a Curva ABC); na Entrada, no
 * Custo, na Saída e no Preço, a ÚLTIMA (o Totalizador, o CMV e o Preço sugerido sistema); nos outros, a POSIÇÃO: o
 * Estoque disp., o mês corrente das Vendas, o custo de compra e a Alíquota efetiva da Reforma.
 * `primeira` é a posição (nth-child) — as mesmas de `GRUPOS_DA_GRADE` e das faixas do globals.css.
 */
export const GRUPOS_RECOLHIVEIS: ReadonlyArray<{
  id: GrupoRecolhivel;
  primeira: number;
  colunas: number;
  /** Ou a POSIÇÃO exata, quando a que fica está no meio do grupo (a Reforma: a Alíquota efetiva, 58). */
  fica: "primeira" | "ultima" | number;
}> = [
  // Identificação e Estoque desde 03/12/2026 (Gabriel: o grupo da Curva ABC "não tem a setinha… nem
  // nome"). A Identificação fica com a Curva ABC, a PRIMEIRA; o Estoque, com o disponível.
  { id: "identificacao", primeira: 2, colunas: 5, fica: "primeira" },
  // 5 desde 28/12/2026 (o Próx. venc. no fim): encolhido, continua no disponível (10), que não é mais a
  // última. Tudo depois andou mais 1.
  { id: "estoque", primeira: 7, colunas: 5, fica: 10 },
  // Vendas com 7 desde 17/12/2026 (spec 2026-12-17-simulador-giro-e-cobertura): os 4 meses, o G. Mês e
  // as duas coberturas. Encolhido continua só com o mês corrente, agora no meio do grupo. Tudo
  // depois andou 3 posições.
  // 8 desde 18/12/2026 (o G. dia depois do G. Mês); encolhido continua no mês corrente (15).
  { id: "vendas", primeira: 12, colunas: 8, fica: 15 },
  // A Compra também (Gabriel, 03/12/2026, e de novo em 10/12/2026): fica o custo de compra; somem as quantidades e
  // a verba. Ele é a segunda (21) desde 30/12/2026, quando o custo médio passou para a frente dele.
  // 6 colunas desde 03/12/2026: a verba % e a base entraram entre a bonificada e a verba (R$/un).
  // 7 desde o 🛒 da linha (03/12/2026), a última da Compra: tudo depois andou 1 posição.
  // 9 desde 10/12/2026: o NET (sem ST) e o ST entrada depois do custo. Tudo depois andou mais 2.
  // 10 desde 18/12/2026: o custo médio. Tudo depois andou mais 1.
  // 11 desde 23/12/2026: a Qt unid. cx, antes da Qtd. negociada. Tudo depois andou mais 1.
  // 14 desde 28/12/2026: o palete (caixas, lastro e altura), depois da Qt unid. cx. Tudo depois andou mais 3.
  // 15 no mesmo dia: as Caixas negociadas, antes da Qtd. negociada. Tudo depois andou mais 1.
  // 17 no mesmo dia: as Camadas e os Paletes negociados, depois das Caixas. Tudo depois andou mais 2.
  // 20 desde 30/12/2026: o Sell in, o Sell out e a Verba total, depois da Verba %. Tudo depois andou mais 3.
  { id: "compra", primeira: 20, colunas: 20, fica: 21 },
  { id: "entrada", primeira: 40, colunas: 6, fica: "ultima" },
  // 4 desde 28/12/2026: a Base CBS saiu, o IBS e a verba entraram. Tudo depois andou mais 1.
  { id: "custo", primeira: 46, colunas: 4, fica: "ultima" },
  { id: "saida", primeira: 50, colunas: 6, fica: "ultima" },
  // A Reforma antes do Preço desde 29/12/2026 (Gabriel). Encolhida, fica a Alíquota efetiva (CBS % + IBS %), no
  // meio do grupo: Situação RFB, CBS %, CBS, IBS %, IBS, Alíquota efetiva, NET, Dif. R$ e Dif. %. Antes ficava o
  // GROSS depois reforma, que hoje é o Preço sugerido sistema, na aba Preço.
  { id: "reforma", primeira: 56, colunas: 9, fica: 61 },
  // 5 desde 29/12/2026: ST, Preço antes reforma, Preço oferta, Preço revista e Preço sugerido sistema. Encolhido, fica
  // o sugerido, a última (Gabriel, 29/12/2026; antes era o Preço antes reforma).
  { id: "preco", primeira: 65, colunas: 5, fica: "ultima" },
];

/**
 * Os grupos que já vêm encolhidos quando a grade abre (Gabriel, 29/12/2026; antes, abria tudo). Ficam
 * abertos as Vendas, a Compra e o Preço.
 */
export const RECOLHIDOS_NO_INICIO: readonly GrupoRecolhivel[] = ["identificacao", "estoque", "entrada", "custo", "saida", "reforma"];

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
 * O "+/−" de TODOS, ao lado do botão de colunas (Gabriel, 03/12/2026: "expandir todos ou reduzir
 * todos de uma vez"): com tudo aberto, encolhe todos; com qualquer um encolhido, abre todos.
 */
export function alternarTodos(recolhidos: ReadonlySet<GrupoRecolhivel>): ReadonlySet<GrupoRecolhivel> {
  return recolhidos.size === 0 ? new Set(GRUPOS_RECOLHIVEIS.map((g) => g.id)) : new Set();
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
