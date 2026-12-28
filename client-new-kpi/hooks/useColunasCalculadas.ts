"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSessao } from "@/hooks/useSessao";
import { chaveDeColunasCalculadas } from "@/lib/chavesPorBase";
import type { MudancaDaColuna } from "@/lib/rentabilidade/editorDaConta";
import { CAMINHO_DAS_CALCULADAS, gravacoesDasCalculadas, type NovaColuna } from "@/lib/rentabilidade/gravacoesDasCalculadas";
import { apiClient } from "@/services/apiClient";
import type { ColunaCalculada, ColunasCalculadas } from "@/types/rentabilidade";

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
    queryFn: () => apiClient.get<ColunasCalculadas>(CAMINHO_DAS_CALCULADAS),
    enabled: baseId !== null,
    staleTime: 60 * 1000,
  });
}

export interface EdicaoDasCalculadas {
  criar: (nova: NovaColuna) => Promise<ColunaCalculada>;
  mudar: (codigo: number, mudanca: MudancaDaColuna) => Promise<ColunaCalculada>;
  excluir: (codigo: number) => Promise<number>;
}

/** As gravações da janela. As regras estão em `gravacoesDasCalculadas`; quem chama mostra o erro ao lado da linha. */
export function useEdicaoDasCalculadas(): EdicaoDasCalculadas {
  const { baseId, matricula } = useChave();
  const gravacoes = gravacoesDasCalculadas(useQueryClient(), chaveDeColunasCalculadas(baseId, matricula));
  const criar = useMutation(gravacoes.criar);
  const mudar = useMutation(gravacoes.mudar);
  const excluir = useMutation(gravacoes.excluir);

  return {
    criar: criar.mutateAsync,
    mudar: (codigo, mudanca) => mudar.mutateAsync({ codigo, mudanca }),
    excluir: excluir.mutateAsync,
  };
}
