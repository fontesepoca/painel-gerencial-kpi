"use client";

import { useQuery } from "@tanstack/react-query";
import { useSessao } from "@/hooks/useSessao";
import { chaveDeColunasCalculadas } from "@/lib/chavesPorBase";
import { apiClient } from "@/services/apiClient";
import type { ColunasCalculadas } from "@/types/rentabilidade";

const CAMINHO = "/api/rentabilidade/colunas-calculadas";

/**
 * As colunas calculadas da pessoa, lidas ao abrir a tela. A tabela é a da 9815, onde ela também pode ter mexido: por isso a leitura
 * vence em um minuto, como a do `/opcoes`. Base sem colunas calculadas responde `disponivel: false`, com as listas vazias.
 */
export function useColunasCalculadas() {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id ?? null;
  const matricula = usuario?.matricula ?? null;

  return useQuery({
    queryKey: chaveDeColunasCalculadas(baseId, matricula),
    queryFn: () => apiClient.get<ColunasCalculadas>(CAMINHO),
    enabled: baseId !== null,
    staleTime: 60 * 1000,
  });
}
