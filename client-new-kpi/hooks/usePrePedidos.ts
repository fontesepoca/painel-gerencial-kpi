"use client";

import { useQuery } from "@tanstack/react-query";
import { urlDosFiltros } from "@/lib/prePedido";
import { apiClient } from "@/services/apiClient";
import type { FiltrosDaLista, PaginaDaLista } from "@/types/pre-pedido";

/**
 * Uma página da lista de pré-pedidos (`GET /api/simulador-preco/pre-pedidos`, etapa 3, spec 7.1). Os
 * filtros vêm da URL (D14); as filiais, do token, na API. Nada fica guardado no navegador além do cache
 * do React Query.
 */
export function usePrePedidos(baseId: string | null, filtros: FiltrosDaLista) {
  return useQuery({
    queryKey: ["simulador-preco", "pre-pedidos", baseId, filtros] as const,
    enabled: baseId !== null,
    queryFn: ({ signal }) =>
      apiClient.get<PaginaDaLista>(`/api/simulador-preco/pre-pedidos?${urlDosFiltros(filtros)}`, { signal }),
    retry: 1,
  });
}
