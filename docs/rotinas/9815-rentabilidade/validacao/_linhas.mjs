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

/** O resultado com as linhas de volta em listas, para comparar com o que se escreveu. */
export const comListas = (resultado) => ({
  ...resultado,
  linhas: emListas(resultado.linhas),
  ...(resultado.comparacao && { comparacao: { ...resultado.comparacao, linhas: emListas(resultado.comparacao.linhas) } }),
});

/** Os pacotes que a API manda por um resultado escrito em listas, de `porBloco` em `porBloco` linhas. */
export function pacotesDe({ linhas, rodape, comparacao = null, ...cabecalho }, porBloco = 2000) {
  const pacotes = [{
    tipo: "cabecalho",
    dados: {
      ...cabecalho, total: null,
      comparacao: comparacao && { percentualDespesas: comparacao.percentualDespesas, estoqueApuradoEm: comparacao.estoqueApuradoEm },
    },
  }];
  for (let i = 0; i < linhas.length; i += porBloco)
    pacotes.push({ tipo: "linhas", dados: { linhas: linhas.slice(i, i + porBloco), comparado: comparacao?.linhas.slice(i, i + porBloco) ?? null } });
  pacotes.push({ tipo: "fim", dados: { quantidade: linhas.length, rodape, rodapeDoComparado: comparacao?.rodape ?? null } });
  return pacotes;
}
