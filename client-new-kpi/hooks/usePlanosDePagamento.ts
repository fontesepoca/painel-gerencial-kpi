"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/services/apiClient";
import type { PlanosDePagamento } from "@/types/pre-pedido";

/**
 * Os planos de pagamento do quadro de gravação do pré-pedido, com o plano padrão do fornecedor
 * (`GET /api/simulador-preco/planos-de-pagamento`, spec 2026-12-11, D5). Só busca com o quadro
 * aberto (`fornecedor` não nulo).
 */
export function usePlanosDePagamento(baseId: string | null, fornecedor: number | null) {
  return useQuery({
    queryKey: ["simulador-preco", "planos-de-pagamento", baseId, fornecedor] as const,
    enabled: fornecedor !== null,
    queryFn: ({ signal }) =>
      apiClient.get<PlanosDePagamento>(
        `/api/simulador-preco/planos-de-pagamento?fornecedor=${encodeURIComponent(String(fornecedor))}`,
        { signal },
      ),
    retry: 1,
    staleTime: 5 * 60 * 1000,
  });
}
