"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/services/apiClient";
import type { TermosDoPrePedido } from "@/types/termo";

/**
 * Os termos gravados com um pré-pedido (`GET /api/simulador-preco/pre-pedidos/{n}/termo`, spec
 * 2026-12-29-simulador-alterar-com-as-escolhas-e-termo-gravado, seção 9). Só busca com um número. Quando não há o que
 * imprimir, a resposta vem com o `motivo`, e não com erro.
 */
export function useTermoDoPrePedido(baseId: string | null, numero: number | null) {
  return useQuery({
    queryKey: ["simulador-preco", "pre-pedidos", baseId, "termo", numero] as const,
    enabled: baseId !== null && numero !== null,
    queryFn: ({ signal }) =>
      apiClient.get<TermosDoPrePedido>(`/api/simulador-preco/pre-pedidos/${encodeURIComponent(String(numero))}/termo`, { signal }),
    retry: false,
    refetchOnWindowFocus: false,
  });
}
