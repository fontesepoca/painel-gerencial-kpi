"use client";

import { useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/services/apiClient";
import { exigirMesmaBase } from "@/lib/baseDaResposta";
import { useSessao } from "@/hooks/useSessao";
import { paraApi, paraQuery, type FiltrosDoDashboard } from "@/lib/dashboardDre/filtros";
import {
  assinarCronometro,
  iniciarCronometro,
  lerCronometro,
  terminarCronometro,
} from "@/lib/dashboardDre/cronometro";
import type { RespostaPainel } from "@/types/dashboard-dre";

/**
 * **Uma apuração para as três telas** (08/12/2026). Executiva, Centros e Investigação pediam a
 * MESMA apuração (mesmos filtros, mesma análise) e só montavam diferente; agora o Apurar pede o
 * painel, a API apura uma vez e devolve as três. Antes, cada aba pedia a sua ao ser aberta — ir
 * para Centros durante a apuração da Executiva começava outra do zero.
 *
 * A consulta é mantida viva pela moldura do dashboard (`CascaDoDashboard`), que não desmonta ao
 * trocar de aba; as telas só leem a parte delas. `staleTime` longo: voltar a uma tela usa o que
 * já veio. A base da sessão entra na chave: trocar de base não pode servir o resultado da outra.
 */
const FRESCO_POR = 10 * 60 * 1000;

export function usePainel(filtros: FiltrosDoDashboard, ligado: boolean) {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id;

  return useQuery({
    queryKey: ["dashboard-dre", "painel", baseId ?? null, filtros] as const,
    queryFn: async () => {
      const chave = paraQuery(filtros);
      iniciarCronometro(chave);
      try {
        const p = await apiClient.post<RespostaPainel>(
          "/api/dashboard-dre/painel",
          paraApi(filtros),
        );
        // As três partes conferidas: cada uma carrega a base que a apurou.
        exigirMesmaBase(p.executiva, baseId);
        exigirMesmaBase(p.centros, baseId);
        exigirMesmaBase(p.investigacao, baseId);
        return p;
      } finally {
        terminarCronometro(chave);
      }
    },
    enabled: ligado && baseId !== undefined,
    staleTime: FRESCO_POR,
    // Trocar de aba monta um observador novo, e com o padrão uma consulta em ERRO seria pedida
    // de novo a cada aba aberta — uma apuração de minutos por clique numa aba. Quem pede de novo
    // é só o Apurar (`useFiltrosDoDashboard.aplicar` refaz as consultas com erro).
    retryOnMount: false,
  });
}

/** Cada tela lê a sua parte do painel, com o estado da consulta única. */
function usePartePainel<K extends keyof RespostaPainel>(
  filtros: FiltrosDoDashboard,
  ligado: boolean,
  k: K,
) {
  const q = usePainel(filtros, ligado);
  return { data: q.data?.[k], isFetching: q.isFetching, error: q.error };
}

export const useExecutiva = (f: FiltrosDoDashboard, ligado: boolean) =>
  usePartePainel(f, ligado, "executiva");
export const useCentros = (f: FiltrosDoDashboard, ligado: boolean) =>
  usePartePainel(f, ligado, "centros");
export const useInvestigacao = (f: FiltrosDoDashboard, ligado: boolean) =>
  usePartePainel(f, ligado, "investigacao");

/** O cronômetro da apuração DESTES filtros — nulo se o último pedido foi de outros. */
export function useCronometro(filtros: FiltrosDoDashboard) {
  const c = useSyncExternalStore(assinarCronometro, lerCronometro, () => null);
  return c !== null && c.chave === paraQuery(filtros) ? c : null;
}
