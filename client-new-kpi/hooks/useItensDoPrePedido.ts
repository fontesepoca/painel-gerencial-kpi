"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/services/apiClient";
import type { ItemDaLista } from "@/types/pre-pedido";

/**
 * Os itens do pré-pedido selecionado (`GET /api/simulador-preco/pre-pedidos/{n}/itens`, spec 7.2), de
 * todas as filiais dele (D15). Só busca com um número selecionado.
 */
export function useItensDoPrePedido(baseId: string | null, numero: number | null) {
  return useQuery({
    queryKey: ["simulador-preco", "pre-pedidos", baseId, "itens", numero] as const,
    enabled: baseId !== null && numero !== null,
    queryFn: ({ signal }) =>
      apiClient.get<ItemDaLista[]>(`/api/simulador-preco/pre-pedidos/${encodeURIComponent(String(numero))}/itens`, {
        signal,
      }),
    retry: 1,
  });
}
