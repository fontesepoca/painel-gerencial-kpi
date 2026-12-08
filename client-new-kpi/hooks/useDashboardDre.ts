"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/services/apiClient";
import { exigirMesmaBase } from "@/lib/baseDaResposta";
import { useSessao } from "@/hooks/useSessao";
import { paraApi, type FiltrosDoDashboard } from "@/lib/dashboardDre/filtros";
import type {
  RespostaCentros,
  RespostaExecutiva,
  RespostaInvestigacao,
} from "@/types/dashboard-dre";

/**
 * Uma apuração leva dezenas de segundos e custa conexões do pool. Por isso cada tela faz UMA,
 * contra a base escolhida na barra (até 07/12/2026 a Executiva fazia uma segunda, contra o ano
 * anterior; com a base livre, quem quer o ano anterior o escolhe como base), e com `staleTime`
 * longo — voltar de uma tela para outra usa o cache em vez de apurar de novo. A base da sessão entra na chave:
 * trocar de base não pode servir o resultado da anterior.
 */
const FRESCO_POR = 10 * 60 * 1000;

function chave(parte: string, baseId: string | undefined, f: FiltrosDoDashboard, extra?: unknown) {
  return ["dashboard-dre", parte, baseId ?? null, f, extra ?? null] as const;
}

async function postar<T extends { base?: { id: string } | null }>(
  caminho: string,
  corpo: unknown,
  baseId: string | undefined,
): Promise<T> {
  return exigirMesmaBase(await apiClient.post<T>(caminho, corpo), baseId);
}

export function useExecutiva(filtros: FiltrosDoDashboard, ligado: boolean) {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id;

  return useQuery({
    queryKey: chave("executiva", baseId, filtros),
    queryFn: () => postar<RespostaExecutiva>("/api/dashboard-dre/executiva", paraApi(filtros), baseId),
    enabled: ligado && baseId !== undefined,
    staleTime: FRESCO_POR,
  });
}

export function useCentros(filtros: FiltrosDoDashboard, ligado: boolean) {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id;

  return useQuery({
    queryKey: chave("centros", baseId, filtros),
    queryFn: () =>
      postar<RespostaCentros>("/api/dashboard-dre/centros", paraApi(filtros), baseId),
    enabled: ligado && baseId !== undefined,
    staleTime: FRESCO_POR,
  });
}

/** As duas pontes vêm na mesma resposta: trocar de totalizador na tela não apura de novo. */
export function useInvestigacao(filtros: FiltrosDoDashboard, ligado: boolean) {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id;

  return useQuery({
    queryKey: chave("investigacao", baseId, filtros),
    queryFn: () =>
      postar<RespostaInvestigacao>(
        "/api/dashboard-dre/investigacao",
        paraApi(filtros),
        baseId,
      ),
    enabled: ligado && baseId !== undefined,
    staleTime: FRESCO_POR,
  });
}
