import { atalhosDoComparado, periodoRelativo, periodoSugerido, type RegraRelativa } from "@/lib/periodoComparado";
import type { AtalhoPeriodo } from "@/lib/periodos";
import { atalhosDaRentabilidade } from "@/lib/rentabilidade/periodo";
import type { ApuracaoRentabilidade, DimensaoRentabilidade } from "@/types/rentabilidade";

/**
 * O período de comparação dentro do pedido (ESPECIFICACAO_COMPARATIVO §5.1): ligar e desligar o
 * modo, e o segundo período acompanhando o primeiro. Puro, para o `rt26` provar sem navegador.
 *
 * **Quem acompanha e quem não:** o segundo período guarda a `regra` de onde veio. Sugestão e
 * atalhos relativos são refeitos a cada mudança do primeiro; data digitada nele e atalho fixo viram
 * `"fixo"`, e ele fica onde a pessoa pôs.
 */

/** As datas que um campo mudou. */
type Datas = Partial<Pick<ApuracaoRentabilidade, "inicio" | "fim">>;

const SEM_DATAS = { inicio: null, fim: null };

/**
 * As dimensões que não agrupam na comparação, espelho do `CatalogoDeDimensoes.SemComparacao` da
 * API: quase nada delas se repete nos dois períodos, e cada linha teria só um lado.
 */
export const SEM_COMPARACAO: readonly string[] = ["data", "pedido", "nf"];

export function comparando(pedido: ApuracaoRentabilidade): boolean {
  return (pedido.comparacao ?? null) !== null;
}

/** Liga o modo com a sugestão; sem as datas do primeiro, o segundo fica vazio até elas chegarem. */
export function ligarComparacao(pedido: ApuracaoRentabilidade): ApuracaoRentabilidade {
  if (comparando(pedido)) return pedido;
  const datas = periodoSugerido(pedido.inicio, pedido.fim) ?? SEM_DATAS;
  return { ...pedido, comparacao: { ...datas, regra: "mes-anterior" } };
}

/** Volta ao período único: o segundo sai do pedido. */
export function desligarComparacao(pedido: ApuracaoRentabilidade): ApuracaoRentabilidade {
  return comparando(pedido) ? { ...pedido, comparacao: null } : pedido;
}

/**
 * O primeiro período mudou, e o segundo o acompanha se veio de uma regra. Com o primeiro incompleto
 * ou invertido, o segundo fica vazio até ele valer: guardar o último não serve, porque o campo de data
 * passa por outros meses e anos a cada tecla, e o que ficaria na tela seria o de uma dessas passagens.
 */
export function mudarPeriodo(pedido: ApuracaoRentabilidade, datas: Datas): ApuracaoRentabilidade {
  const novo = { ...pedido, ...datas };
  const atual = pedido.comparacao ?? null;
  if (atual === null || atual.regra === undefined || atual.regra === "fixo") return novo;
  // "Mês anterior" é também a sugestão: quando o primeiro passa de um mês, vale o período anterior.
  const refeito =
    atual.regra === "mes-anterior"
      ? periodoSugerido(novo.inicio, novo.fim)
      : periodoRelativo(novo.inicio, novo.fim, atual.regra);
  return { ...novo, comparacao: { ...(refeito ?? SEM_DATAS), regra: atual.regra } };
}

/** Uma data digitada no segundo período: ele deixa de acompanhar o primeiro. */
export function mudarComparado(pedido: ApuracaoRentabilidade, datas: Datas): ApuracaoRentabilidade {
  const { inicio = null, fim = null } = pedido.comparacao ?? {};
  return { ...pedido, comparacao: { inicio, fim, ...datas, regra: "fixo" } };
}

const RELATIVAS: readonly string[] = ["mes-anterior", "anterior", "ano-anterior"] satisfies RegraRelativa[];

/** Um atalho do segundo período: o relativo volta a acompanhar o primeiro; o fixo, não. */
export function escolherComparado(
  pedido: ApuracaoRentabilidade,
  inicio: string,
  fim: string,
  id: string,
): ApuracaoRentabilidade {
  const regra = RELATIVAS.includes(id) ? (id as RegraRelativa) : "fixo";
  return { ...pedido, comparacao: { inicio, fim, regra } };
}

/** Os atalhos do relógio do segundo período: os relativos e, depois, os de sempre. */
export function atalhosDaComparacao(pedido: ApuracaoRentabilidade, hoje: Date = new Date()): AtalhoPeriodo[] {
  return atalhosDoComparado(pedido.inicio, pedido.fim, atalhosDaRentabilidade(hoje));
}

/**
 * O que, no período de comparação, impede apurar; `null` se nada (ou se a comparação está
 * desligada). As mesmas recusas da API, ditas antes de pedir. Supõe o primeiro período já conferido.
 */
export function impedimentoDaComparacao(
  pedido: ApuracaoRentabilidade,
  dimensoes: readonly Pick<DimensaoRentabilidade, "chave" | "rotulo">[],
): string | null {
  const c = pedido.comparacao ?? null;
  if (c === null) return null;
  if (!c.inicio || !c.fim) return "Informe as duas datas do período de comparação.";
  if (c.fim < c.inicio) return "O fim do período de comparação não pode ser anterior ao início.";
  if (c.inicio === pedido.inicio && c.fim === pedido.fim) {
    return "Os dois períodos são iguais: escolha outro período para comparar.";
  }
  const proibida = SEM_COMPARACAO.find((chave) => pedido.agrupamentos.includes(chave));
  if (proibida === undefined) return null;
  const rotulo = dimensoes.find((d) => d.chave === proibida)?.rotulo ?? proibida;
  return `Na comparação de períodos não há agrupamento por ${rotulo}: quase nada se repete nos dois períodos. Desmarque-o, ou apure um período só.`;
}
