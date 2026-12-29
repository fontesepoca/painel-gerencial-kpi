import type { Carga } from "@/lib/rentabilidade/carga";
import type { ResultadoRentabilidade } from "@/types/rentabilidade";

/**
 * O estado da apuração na tela, como função pura (`useApuracaoRentabilidade` só a liga ao
 * React). Separado para o `rt19` provar as transições sem navegador.
 *
 * - **`resultado`** é o que a tela pode mostrar *agora*: `null` enquanto apura.
 * - **`anterior`** é o resultado que estava na tela quando a apuração em curso começou; só
 *   existe em `"apurando"` (a tela o esmaece). Ao falhar ou cancelar, ele volta a ser o
 *   `resultado` — a grade anterior continua utilizável (ESPECIFICACAO §6.2).
 * - **`duracao`** é quanto levou, do clique ao resultado, a apuração que produziu o `resultado`
 *   (a legenda mostra "apurado em 1 min 39 s"; tarefa 21). O relógio `segundos` zera ao concluir;
 *   a duração fica. Segue o resultado como a `anterior` o segue: guardada em `duracaoAnterior`
 *   enquanto apura, devolvida ao cancelar ou falhar.
 * - **`carga`** são as linhas que já chegaram, com a apuração ainda em curso. Não é resultado: se ela
 *   acabar mal, some, e volta a grade anterior.
 */
export type EstadoDaApuracao = "parado" | "apurando" | "pronto" | "falhou";

export interface EstadoRentabilidade {
  estado: EstadoDaApuracao;
  segundos: number;
  resultado: ResultadoRentabilidade | null;
  anterior: ResultadoRentabilidade | null;
  /** A razão, em `"falhou"`; `null` nos outros estados. */
  erro: string | null;
  /** Milissegundos da apuração que produziu o `resultado`; `null` sem resultado. */
  duracao: number | null;
  /** A `duracao` da `anterior`, enquanto apura. */
  duracaoAnterior: number | null;
  /** `null` até as linhas começarem a chegar, e fora da apuração. */
  carga: Carga | null;
}

export type AcaoDaApuracao =
  | { tipo: "iniciar" }
  | { tipo: "segundos"; segundos: number }
  | { tipo: "carregar"; carga: Carga }
  | { tipo: "concluir"; resultado: ResultadoRentabilidade; duracao: number }
  | { tipo: "falhar"; erro: string }
  | { tipo: "cancelar" };

export const estadoInicial: EstadoRentabilidade = {
  estado: "parado",
  segundos: 0,
  resultado: null,
  anterior: null,
  erro: null,
  duracao: null,
  duracaoAnterior: null,
  carga: null,
};

/** Quando a apuração acaba sem resultado novo, volta o que havia. */
function restaurar(s: EstadoRentabilidade, estado: "pronto" | "parado" | "falhou", erro: string | null): EstadoRentabilidade {
  return { ...estadoInicial, estado, resultado: s.anterior, erro, duracao: s.duracaoAnterior };
}

export function reduzir(s: EstadoRentabilidade, acao: AcaoDaApuracao): EstadoRentabilidade {
  switch (acao.tipo) {
    case "iniciar":
      return {
        ...estadoInicial,
        estado: "apurando",
        // Apurar de novo no meio de uma apuração não perde a grade que já estava guardada.
        anterior: s.estado === "apurando" ? s.anterior : s.resultado,
        duracaoAnterior: s.estado === "apurando" ? s.duracaoAnterior : s.duracao,
      };
    case "segundos":
      return s.estado === "apurando" ? { ...s, segundos: acao.segundos } : s;
    case "carregar":
      return s.estado === "apurando" && s.carga?.linhas !== acao.carga.linhas ? { ...s, carga: acao.carga } : s;
    case "concluir":
      return s.estado === "apurando"
        ? { ...estadoInicial, estado: "pronto", resultado: acao.resultado, duracao: acao.duracao }
        : s;
    case "falhar":
      return s.estado === "apurando" ? restaurar(s, "falhou", acao.erro) : s;
    case "cancelar":
      // Foco da revisão nº 3: nunca fica preso em "apurando".
      return s.estado === "apurando" ? restaurar(s, s.anterior ? "pronto" : "parado", null) : s;
  }
}
