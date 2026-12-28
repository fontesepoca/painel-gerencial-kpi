import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { comColuna, comMudanca, semColuna, type MudancaDaColuna } from "@/lib/rentabilidade/editorDaConta";
import { apiClient } from "@/services/apiClient";
import type { ColunaCalculada, ColunasCalculadas, ItemDaConta } from "@/types/rentabilidade";

export const CAMINHO_DAS_CALCULADAS = "/api/rentabilidade/colunas-calculadas";

export interface NovaColuna {
  nome: string;
  itens: readonly ItemDaConta[];
}

/**
 * As gravações da janela, para o `useMutation`. **Mudar vale na tela na hora**, e volta ao que era se a API recusar; criar e excluir
 * esperam a resposta (o código é do banco, e excluir não tem volta). Fora do hook para o `rt29` provar a ordem e as falhas.
 */
export function gravacoesDasCalculadas(cliente: QueryClient, queryKey: QueryKey) {
  const naLista = (f: (dados: ColunasCalculadas) => ColunasCalculadas) =>
    cliente.setQueryData<ColunasCalculadas>(queryKey, (dados) => dados && f(dados));
  const comum = {
    // Uma gravação de cada vez, na ordem dos cliques: ligar e desligar depressa não pode chegar trocado ao banco.
    scope: { id: "colunas-calculadas" },
    mutationKey: queryKey,
    // Só a última da fila relê a lista: uma leitura no meio traria o estado de antes das que ainda esperam, e a tela ficaria com ele.
    onSettled: () => {
      if (cliente.isMutating({ mutationKey: queryKey }) === 1) void cliente.invalidateQueries({ queryKey });
    },
  };

  return {
    criar: {
      ...comum,
      mutationFn: (nova: NovaColuna) => apiClient.post<ColunaCalculada>(CAMINHO_DAS_CALCULADAS, nova),
      // Uma leitura em curso traria a lista de antes da gravação.
      onMutate: () => cliente.cancelQueries({ queryKey }),
      onSuccess: (coluna: ColunaCalculada) => void naLista((dados) => comColuna(dados, coluna)),
    },
    mudar: {
      ...comum,
      mutationFn: ({ codigo, mudanca }: { codigo: number; mudanca: MudancaDaColuna }) =>
        apiClient.put<ColunaCalculada>(`${CAMINHO_DAS_CALCULADAS}/${codigo}`, mudanca),
      onMutate: async ({ codigo, mudanca }: { codigo: number; mudanca: MudancaDaColuna }) => {
        await cliente.cancelQueries({ queryKey });
        const antes = cliente.getQueryData<ColunasCalculadas>(queryKey)?.calculadas.find((c) => c.codigo === codigo);
        naLista((dados) => comMudanca(dados, codigo, mudanca));
        return { antes };
      },
      onSuccess: ({ soNaWeb }: ColunaCalculada, { codigo, mudanca }: { codigo: number; mudanca: MudancaDaColuna }) => {
        // Só o que a tela não sabia: um clique dado enquanto esta gravava já vale na lista.
        if (mudanca.itens) naLista((dados) => comMudanca(dados, codigo, { soNaWeb }));
      },
      onError: (_erro: Error, { codigo, mudanca }: { codigo: number; mudanca: MudancaDaColuna }, contexto?: { antes?: ColunaCalculada }) => {
        const antes = contexto?.antes;
        if (antes) {
          const desfeito = Object.fromEntries(Object.keys(mudanca).map((campo) => [campo, antes[campo as keyof MudancaDaColuna]]));
          naLista((dados) => comMudanca(dados, codigo, desfeito));
        }
      },
    },
    excluir: {
      ...comum,
      mutationFn: (codigo: number) => apiClient.delete<number>(`${CAMINHO_DAS_CALCULADAS}/${codigo}`),
      onMutate: () => cliente.cancelQueries({ queryKey }),
      onSuccess: (_resposta: number, codigo: number) => void naLista((dados) => semColuna(dados, codigo)),
    },
  };
}
