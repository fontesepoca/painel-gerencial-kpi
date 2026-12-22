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
}

export type AcaoDaApuracao =
  | { tipo: "iniciar" }
  | { tipo: "segundos"; segundos: number }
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
};

/** Quando a apuração acaba sem resultado novo, volta o que havia. */
function restaurar(s: EstadoRentabilidade, estado: "pronto" | "parado" | "falhou", erro: string | null): EstadoRentabilidade {
  return { estado, segundos: 0, resultado: s.anterior, anterior: null, erro, duracao: s.duracaoAnterior, duracaoAnterior: null };
}

export function reduzir(s: EstadoRentabilidade, acao: AcaoDaApuracao): EstadoRentabilidade {
  switch (acao.tipo) {
    case "iniciar":
      return {
        estado: "apurando",
        segundos: 0,
        resultado: null,
        // Apurar de novo no meio de uma apuração não perde a grade que já estava guardada.
        anterior: s.estado === "apurando" ? s.anterior : s.resultado,
        erro: null,
        duracao: null,
        duracaoAnterior: s.estado === "apurando" ? s.duracaoAnterior : s.duracao,
      };
    case "segundos":
      return s.estado === "apurando" ? { ...s, segundos: acao.segundos } : s;
    case "concluir":
      return s.estado === "apurando"
        ? {
            estado: "pronto",
            segundos: 0,
            resultado: acao.resultado,
            anterior: null,
            erro: null,
            duracao: acao.duracao,
            duracaoAnterior: null,
          }
        : s;
    case "falhar":
      return s.estado === "apurando" ? restaurar(s, "falhou", acao.erro) : s;
    case "cancelar":
      // Foco da revisão nº 3: nunca fica preso em "apurando".
      return s.estado === "apurando" ? restaurar(s, s.anterior ? "pronto" : "parado", null) : s;
  }
}
