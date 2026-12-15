"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/services/apiClient";
import type { PrePedidoCompleto } from "@/types/pre-pedido";

/**
 * Um pré-pedido pelo número (`GET /api/simulador-preco/pre-pedidos/{n}`, etapa 4, spec 7.1): cabeçalho,
 * itens e os impedimentos de alterar, sem o filtro de período da lista. Só busca com um número.
 * Fica sob a chave da lista: cancelar ou exportar recarregam também este.
 */
export function usePrePedido(baseId: string | null, numero: number | null, { fixo = false }: { fixo?: boolean } = {}) {
  return useQuery({
    queryKey: ["simulador-preco", "pre-pedidos", baseId, "um", numero] as const,
    enabled: baseId !== null && numero !== null,
    queryFn: ({ signal }) =>
      apiClient.get<PrePedidoCompleto>(`/api/simulador-preco/pre-pedidos/${encodeURIComponent(String(numero))}`, { signal }),
    retry: false,
    // `fixo` (o modo alteração): lido uma vez por abertura. Reler no meio da edição poderia tirar a
    // tela da alteração com a pessoa editando (revisão final da etapa 4, Important 1).
    ...(fixo ? { staleTime: Infinity } : {}),
    refetchOnReconnect: !fixo,
    refetchOnWindowFocus: !fixo,
  });
}
