"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/services/apiClient";
import type { RespostaDaExportacao } from "@/types/pre-pedido";

/**
 * Exporta UM pré-pedido Liberado para o WinThor (`POST …/pre-pedidos/{n}/exportar`, etapa 3, spec 7.3).
 * Só `tipo: "exportado"` gravou. Sem `retry`: a API trava o cabeçalho e recusa a segunda, mas tentar
 * sozinho esconderia do comprador uma resposta perdida. Depois de qualquer resposta, a lista e os itens
 * são recarregados: a posição mostrada é sempre a do banco.
 */
export function useExportarPrePedido() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (numero: number) =>
      apiClient.post<RespostaDaExportacao>(
        `/api/simulador-preco/pre-pedidos/${encodeURIComponent(String(numero))}/exportar`,
        undefined,
      ),
    retry: false,
    onSettled: () => cliente.invalidateQueries({ queryKey: ["simulador-preco", "pre-pedidos"] }),
  });
}
