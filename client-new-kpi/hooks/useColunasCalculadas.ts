"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSessao } from "@/hooks/useSessao";
import { chaveDeColunasCalculadas } from "@/lib/chavesPorBase";
import { comColuna, comMudanca, semColuna, type MudancaDaColuna } from "@/lib/rentabilidade/editorDaConta";
import { apiClient } from "@/services/apiClient";
import type { ColunaCalculada, ColunasCalculadas, ItemDaConta } from "@/types/rentabilidade";

const CAMINHO = "/api/rentabilidade/colunas-calculadas";

function useChave() {
  const { data: usuario } = useSessao();
  return { baseId: usuario?.base.id ?? null, matricula: usuario?.matricula ?? null };
}

/**
 * As colunas calculadas da pessoa, lidas ao abrir a tela e de novo ao abrir a janela (`refetch`). A tabela é a da 9815, onde ela também
 * pode ter mexido: por isso a leitura vence em um minuto, como a do `/opcoes`. Base sem colunas calculadas responde
 * `disponivel: false`, com as listas vazias.
 */
export function useColunasCalculadas() {
  const { baseId, matricula } = useChave();
  return useQuery({
    queryKey: chaveDeColunasCalculadas(baseId, matricula),
    queryFn: () => apiClient.get<ColunasCalculadas>(CAMINHO),
    enabled: baseId !== null,
    staleTime: 60 * 1000,
  });
}

export interface EdicaoDasCalculadas {
  criar: (nova: { nome: string; itens: readonly ItemDaConta[] }) => Promise<ColunaCalculada>;
  mudar: (codigo: number, mudanca: MudancaDaColuna) => Promise<ColunaCalculada>;
  excluir: (codigo: number) => Promise<number>;
}

/** Uma gravação de cada vez, na ordem dos cliques: ligar e desligar depressa não pode chegar trocado ao banco. */
const EM_FILA = { id: "colunas-calculadas" };

/**
 * As gravações da janela. **Mudar vale na tela na hora**, e volta ao que era se a API recusar; criar e excluir esperam a resposta (o
 * código é do banco, e excluir não tem volta). Quem chama mostra o erro ao lado da linha.
 */
export function useEdicaoDasCalculadas(): EdicaoDasCalculadas {
  const cliente = useQueryClient();
  const { baseId, matricula } = useChave();
  const queryKey = chaveDeColunasCalculadas(baseId, matricula);
  const naLista = (f: (dados: ColunasCalculadas) => ColunasCalculadas) =>
    cliente.setQueryData<ColunasCalculadas>(queryKey, (dados) => dados && f(dados));

  const criar = useMutation({
    scope: EM_FILA,
    mutationFn: (nova: { nome: string; itens: readonly ItemDaConta[] }) => apiClient.post<ColunaCalculada>(CAMINHO, nova),
    // Uma leitura em curso traria a lista de antes da gravação.
    onMutate: () => cliente.cancelQueries({ queryKey }),
    onSuccess: (coluna) => naLista((dados) => comColuna(dados, coluna)),
  });

  const mudar = useMutation({
    scope: EM_FILA,
    mutationFn: ({ codigo, mudanca }: { codigo: number; mudanca: MudancaDaColuna }) =>
      apiClient.put<ColunaCalculada>(`${CAMINHO}/${codigo}`, mudanca),
    onMutate: async ({ codigo, mudanca }) => {
      await cliente.cancelQueries({ queryKey });
      const antes = cliente.getQueryData<ColunasCalculadas>(queryKey)?.calculadas.find((c) => c.codigo === codigo);
      naLista((dados) => comMudanca(dados, codigo, mudanca));
      return antes;
    },
    onSuccess: ({ soNaWeb }, { codigo, mudanca }) => {
      // Só o que a tela não sabia: um clique dado enquanto esta gravava já vale na lista.
      if (mudanca.itens) naLista((dados) => comMudanca(dados, codigo, { soNaWeb }));
    },
    onError: (_erro, { codigo, mudanca }, antes) => {
      if (antes) {
        const desfeito = Object.fromEntries(Object.keys(mudanca).map((campo) => [campo, antes[campo as keyof MudancaDaColuna]]));
        naLista((dados) => comMudanca(dados, codigo, desfeito));
      }
      void cliente.invalidateQueries({ queryKey });
    },
  });

  const excluir = useMutation({
    scope: EM_FILA,
    mutationFn: (codigo: number) => apiClient.delete<number>(`${CAMINHO}/${codigo}`),
    onMutate: () => cliente.cancelQueries({ queryKey }),
    onSuccess: (_resposta, codigo) => naLista((dados) => semColuna(dados, codigo)),
    onError: () => void cliente.invalidateQueries({ queryKey }),
  });

  return {
    criar: criar.mutateAsync,
    mudar: (codigo, mudanca) => mudar.mutateAsync({ codigo, mudanca }),
    excluir: excluir.mutateAsync,
  };
}
