"use client";

import { useMutation } from "@tanstack/react-query";
import { apiClient } from "@/services/apiClient";
import { exigirMesmaBase } from "@/lib/baseDaResposta";
import { useSessao } from "@/hooks/useSessao";
import { buscarAliquotasRtc, type AliquotasDoRelatorio } from "@/hooks/useSimuladorPreco";
import type { PedidoDePagina, RelatorioPreCompra } from "@/types/simulador-preco";

export interface RelatorioComAliquotas {
  relatorio: RelatorioPreCompra;
  /** Por filial (código sem espaços): as alíquotas de todas as combinações das linhas. */
  aliquotas: Record<string, AliquotasDoRelatorio>;
}

/**
 * O Relatório Pré-Compra (plano 2026-12-15, Task 4): chamado só ao imprimir. Uma mutação, não uma
 * consulta em cache — o relatório leva TODAS as páginas, e guardá-lo seria guardar a consulta inteira
 * no navegador. Junta a resposta da API (já conferida contra a base da sessão) com as alíquotas da
 * calculadora de todas as linhas. A calculadora fora não derruba o relatório: as linhas da filial
 * saem com o motivo.
 *
 * <b>A resposta não fica na memória depois do uso</b> (Gabriel, 23/12/2026, spec relatorio-mais-rapido):
 * ela leva custo, margem, faturamento e contatos. A página chama `limpar` ao cancelar e depois de
 * imprimir, e o `gcTime: 0` descarta na hora — o padrão do React Query a seguraria por mais 5 minutos.
 */
export function useRelatorioPreCompra() {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id;

  const mutacao = useMutation({
    gcTime: 0,
    // O sinal: Cancelar no "Preparando" aborta o POST e as chamadas à calculadora (revisão final).
    mutationFn: async ({ pedido, signal }: { pedido: PedidoDePagina; signal: AbortSignal }): Promise<RelatorioComAliquotas> => {
      // O filtro é o da consulta da tela; a página não importa (a API percorre todas).
      const { pagina: _pagina, ...filtro } = pedido;
      const relatorio = exigirMesmaBase(
        await apiClient.post<RelatorioPreCompra>("/api/simulador-preco/relatorio", filtro, { signal }),
        baseId,
      );
      const filiais = relatorio.regioes.map((r) => r.codFilial);
      const aliquotas = await buscarAliquotasRtc(filiais, relatorio.linhas, signal);
      return { relatorio, aliquotas };
    },
  });

  return {
    gerar: mutacao.mutateAsync,
    gerando: mutacao.isPending,
    erro: mutacao.error instanceof Error ? mutacao.error.message : mutacao.error ? "Não foi possível gerar o relatório." : null,
    limpar: mutacao.reset,
  };
}
