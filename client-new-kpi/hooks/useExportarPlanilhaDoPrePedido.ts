"use client";

import { useMutation } from "@tanstack/react-query";
import { baixar, gerarPlanilha } from "@/lib/excel";
import { nomeDaPlanilha, planilhasDoPrePedido } from "@/lib/exportarPrePedido";
import { apiClient } from "@/services/apiClient";
import type { ImpressaoDoPrePedido } from "@/types/pre-pedido";
import type { TermosDoPrePedido } from "@/types/termo";

/**
 * Baixa o pré-pedido em Excel (spec 2026-12-30-simulador-exportar-excel). Lê as duas rotas da folha no clique, gera e
 * baixa. É uma mutação que não devolve nada: os dados saem da memória junto com a função, e não ficam em cache.
 *
 * Sem termo gravado, a API responde com o motivo, e o arquivo sai com ele escrito. Se a LEITURA falha, o arquivo não sai:
 * numa planilha, a falta da bonificação passaria despercebida.
 */
export function useExportarPlanilhaDoPrePedido(baseId: string | null) {
  return useMutation({
    gcTime: 0,
    retry: false,
    mutationFn: async (numero: number): Promise<void> => {
      if (baseId === null) throw new Error("Não foi possível confirmar a base da sessão. Recarregue a página.");
      const rota = `/api/simulador-preco/pre-pedidos/${encodeURIComponent(String(numero))}`;
      const [dados, leitura] = await Promise.all([
        apiClient.get<ImpressaoDoPrePedido>(`${rota}/impressao`),
        apiClient.get<TermosDoPrePedido>(`${rota}/termo`).catch((e: unknown) => {
          throw new Error(`Não foi possível ler a bonificação e a verba${e instanceof Error ? `: ${e.message}` : "."}`);
        }),
      ]);
      baixar(await gerarPlanilha(planilhasDoPrePedido(dados, leitura)), nomeDaPlanilha(dados, baseId));
    },
  });
}
