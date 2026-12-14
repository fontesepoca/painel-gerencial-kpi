"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/services/apiClient";
import type { PedidoDeGravacao, RespostaDaGravacao } from "@/types/pre-pedido";

/**
 * Grava o pré-pedido de UM fornecedor (`POST /api/simulador-preco/pre-pedidos`, spec 2026-12-11).
 * A resposta tem `tipo`: só `gravado` gravou; `mudou` e `repetido` voltam sem gravar nada. Erro
 * (base desligada, filial, formato, falha do banco) vira `ApiError` com a mensagem da API.
 * Sem `retry`: gravar duas vezes seria dois pré-pedidos. Depois de qualquer resposta, a lista e o
 * pré-pedido são recarregados: a alteração gravada já mostra o antigo 'D' (revisão final da etapa 4).
 */
export function useGravarPrePedido() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (pedido: PedidoDeGravacao) =>
      apiClient.post<RespostaDaGravacao>("/api/simulador-preco/pre-pedidos", pedido),
    retry: false,
    onSettled: () => cliente.invalidateQueries({ queryKey: ["simulador-preco", "pre-pedidos"] }),
  });
}
