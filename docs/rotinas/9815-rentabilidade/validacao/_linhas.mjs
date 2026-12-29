/** As linhas nos testes: escritas em listas, que se leem melhor, e guardadas como a tela as guarda (`lib/rentabilidade/linhas.ts`). */
import { deListas } from "../../../../client-new-kpi/lib/rentabilidade/linhas.ts";

/** O resultado com as linhas guardadas por coluna. As do período comparado só têm as métricas. */
export const guardado = (resultado) => ({
  ...resultado,
  linhas: deListas(resultado.colunas, resultado.linhas),
  ...(resultado.comparacao && {
    comparacao: { ...resultado.comparacao, linhas: deListas(resultado.colunas.filter((c) => c.tipo !== "texto"), resultado.comparacao.linhas) },
  }),
});

/** De volta em listas: todas as linhas, ou só as das `posicoes`, na ordem delas. */
export const emListas = (linhas, posicoes = Array.from({ length: linhas.total }, (_, l) => l)) =>
  Array.from(posicoes, (l) => linhas.colunas.map((c) => c.valor(l)));
