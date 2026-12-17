"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/services/apiClient";
import type { ImpressaoDoPrePedido } from "@/types/pre-pedido";

/**
 * A folha de um pré-pedido (`GET /api/simulador-preco/pre-pedidos/{n}/impressao`, spec
 * 2026-12-17-simulador-imprimir-pre-pedido): cabeçalho, itens, contatos e prazos. Só busca com um número.
 * Lida uma vez por abertura da aba: a folha não muda enquanto a pessoa imprime.
 */
export function useImpressaoDoPrePedido(baseId: string | null, numero: number | null) {
  return useQuery({
    queryKey: ["simulador-preco", "pre-pedidos", baseId, "impressao", numero] as const,
    enabled: baseId !== null && numero !== null,
    queryFn: ({ signal }) =>
      apiClient.get<ImpressaoDoPrePedido>(`/api/simulador-preco/pre-pedidos/${encodeURIComponent(String(numero))}/impressao`, {
        signal,
      }),
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}
