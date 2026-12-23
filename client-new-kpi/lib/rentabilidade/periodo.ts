import type { ModoDoMenu } from "@/lib/menuDePeriodo";
import { atalhosPeriodo, paraIso, type AtalhoPeriodo } from "@/lib/periodos";

/**
 * O campo Período da Rentabilidade, no padrão do da DRE (ESPECIFICACAO §6.1; tarefa 20c): o
 * botão de modo à esquerda das datas e o relógio dos atalhos à direita. As datas são de DIA —
 * a Rentabilidade apura de data a data, como a 9815.
 */

export type ModoDoPeriodo = "periodo" | "comparar";

/**
 * Os modos do menu. **"Comparar períodos" fica "em breve"** até a fatia da Comparativa
 * (ESPECIFICACAO §2, "Fica para as próximas fatias"), por decisão do Gabriel em 22/12/2026: o
 * recurso aparece onde vai morar, desabilitado e explicado, como as análises da DRE que ainda
 * não estão prontas.
 */
export const MODOS_DE_PERIODO = [
  { valor: "periodo", rotulo: "Período", explicacao: "Um intervalo de datas, como na 9815." },
  {
    valor: "comparar",
    rotulo: "Comparar períodos",
    explicacao: "Dois períodos lado a lado, a comparativa da 9815.",
    pronto: false,
  },
] as const satisfies readonly ModoDoMenu<ModoDoPeriodo>[];

/**
 * Os atalhos do relógio: **a lista e os nomes da DRE** (`atalhosPeriodo`), com uma diferença,
 * o **"Mês atual" vai do dia 1 até HOJE**.
 *
 * Na DRE ele para em ontem porque lá o dia corrente está pela metade (faturamento e baixa ainda
 * não lançados). A Rentabilidade apura sempre em **Tempo Real** (DIVERGENCIAS nº 1): o pedido
 * de hoje já está nas tabelas que ela lê, e é o número que quem abre a tela no meio do mês quer
 * ver. Consequência: no dia 1 o "Mês atual" é o próprio dia, e não o mês passado inteiro, como
 * na DRE — o intervalo nunca inverte, porque começa e termina hoje.
 *
 * `hoje` é parâmetro para o cálculo poder ser exercitado em qualquer data; as datas saem pela
 * hora LOCAL (`paraIso`, ver o porquê lá).
 */
export function atalhosDaRentabilidade(hoje: Date = new Date()): AtalhoPeriodo[] {
  const primeiroDoMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  return atalhosPeriodo(hoje).map((a) =>
    a.id === "mes-atual" ? { ...a, dataInicio: paraIso(primeiroDoMes), dataFim: paraIso(hoje) } : a,
  );
}
