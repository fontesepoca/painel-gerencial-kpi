"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/services/apiClient";
import type { RespostaDoCancelamento } from "@/types/pre-pedido";

/**
 * Cancela UM pré-pedido Liberado ou Exportado (`POST …/pre-pedidos/{n}/cancelar`, etapa 4, spec 7.2).
 * Sem `retry`: uma resposta perdida não pode virar dois envios escondidos. Depois de qualquer resposta,
 * a lista é recarregada: a posição mostrada é sempre a do banco.
 */
export function useCancelarPrePedido() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ numero, motivo }: { numero: number; motivo: string }) =>
      apiClient.post<RespostaDoCancelamento>(
        `/api/simulador-preco/pre-pedidos/${encodeURIComponent(String(numero))}/cancelar`,
        { motivo },
      ),
    retry: false,
    onSettled: () => cliente.invalidateQueries({ queryKey: ["simulador-preco", "pre-pedidos"] }),
  });
}
