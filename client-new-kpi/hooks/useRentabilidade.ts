"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/services/apiClient";
import { chaveDeBuscaRentabilidade, chaveDeOpcoesRentabilidade } from "@/lib/chavesPorBase";
import { acompanhar } from "@/lib/rentabilidade/carga";
import { apurar as abrirApuracao, daMesmaBase, ErroDaApuracao, resultadoDoFluxo } from "@/lib/rentabilidade/fluxo";
import { estadoInicial, reduzir } from "@/lib/rentabilidade/estado";
import { useSessao } from "@/hooks/useSessao";
import type {
  ApuracaoRentabilidade,
  ItemDeBusca,
  OpcoesRentabilidade,
} from "@/types/rentabilidade";

/**
 * As opções da tela: filiais, tipos de venda, catálogo, acessos, travas e padrões.
 *
 * **Curto de propósito.** A API não guarda cache (os acessos têm de valer sem novo login,
 * ESPECIFICACAO §3.4), então o `staleTime` é de um minuto. Vencido, nada recarrega sozinho: a
 * consulta se repete ao montar a tela de novo e quando a rede volta — não ao voltar para a aba
 * (`refetchOnWindowFocus: false`, no `QueryProvider`). É assim que a pessoa que ganha um acesso o vê
 * sem novo login. A matrícula e a base entram na chave.
 */
export function useOpcoesRentabilidade() {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id ?? null;
  const matricula = usuario?.matricula ?? null;

  return useQuery({
    queryKey: chaveDeOpcoesRentabilidade(baseId, matricula),
    queryFn: () => apiClient.get<OpcoesRentabilidade>("/api/rentabilidade/opcoes"),
    enabled: baseId !== null,
    staleTime: 60 * 1000,
  });
}

/**
 * A lupa: código e nome da dimensão, já restritos pelos acessos 10, 21 e 22 na API.
 *
 * Só consulta com dimensão e a partir do segundo caractere — exceto dígitos, que procuram o
 * código e voltam curtos (mesma regra da busca de fornecedores da DRE). Quem faz o debounce é
 * a tela.
 */
export function useBuscaRentabilidade(dimensao: string | null, termo: string) {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id ?? null;
  const matricula = usuario?.matricula ?? null;
  const q = termo.trim();

  return useQuery({
    queryKey: chaveDeBuscaRentabilidade(baseId, matricula, dimensao ?? "", q),
    queryFn: () =>
      apiClient.get<ItemDeBusca[]>(
        `/api/rentabilidade/busca/${encodeURIComponent(dimensao ?? "")}?q=${encodeURIComponent(q)}`,
      ),
    enabled: baseId !== null && dimensao !== null && (q.length >= 2 || /^\d+$/.test(q)),
    staleTime: 30 * 60 * 1000,
  });
}

/**
 * A apuração. `apurar(pedido)` abre o fluxo; `cancelar()` aborta o fetch (o servidor recebe o
 * cancelamento) e volta o estado a `"pronto"` com o resultado anterior, ou a `"parado"`.
 *
 * Estado: `"parado" | "apurando" | "pronto" | "falhou"`. **Em `"falhou"`, `erro` é a razão**
 * (400/403 em JSON antes do fluxo e pacote `falha` chegam aqui do mesmo jeito) e `resultado`
 * volta a ser a grade anterior, se havia. Em `"apurando"`, `resultado` é `null` e `anterior`
 * guarda a grade que estava na tela, para a tela esmaecê-la. `segundos` conta a partir do
 * início da apuração (o clique), a cada segundo, e zera ao concluir; `duracao` (ms, do clique ao
 * resultado) é a do `resultado` — volta com ele ao cancelar ou falhar. `carga` são as linhas que já
 * chegaram, com a apuração ainda em curso.
 *
 * Resposta de outra base que a da sessão é falha (`daMesmaBase`), como na DRE.
 *
 * Sai da tela: aborta o que estiver em curso.
 */
export function useApuracaoRentabilidade() {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id;
  const [estado, despachar] = useReducer(reduzir, estadoInicial);
  /** A apuração em curso. Quem termina depois de trocada (ou cancelada) não mexe no estado. */
  const atual = useRef<AbortController | null>(null);
  const relogio = useRef<ReturnType<typeof setInterval> | null>(null);
  /** Para de acompanhar as linhas chegando; `null` antes do primeiro bloco. */
  const pararCarga = useRef<(() => void) | null>(null);

  const pararRelogio = useCallback(() => {
    if (relogio.current !== null) clearInterval(relogio.current);
    relogio.current = null;
    pararCarga.current?.();
    pararCarga.current = null;
  }, []);

  const apurar = useCallback(
    async (pedido: ApuracaoRentabilidade) => {
      atual.current?.abort();
      pararRelogio();
      const controle = new AbortController();
      atual.current = controle;
      const vigente = () => atual.current === controle;

      despachar({ tipo: "iniciar" });
      // O relógio parte do clique, não do pacote `inicio`: a espera por ele também é espera.
      const inicio = Date.now();
      relogio.current = setInterval(() => {
        if (vigente()) despachar({ tipo: "segundos", segundos: Math.floor((Date.now() - inicio) / 1000) });
      }, 1000);

      try {
        const pacotes = daMesmaBase(abrirApuracao(pedido, controle.signal), baseId);
        const resultado = await resultadoDoFluxo(pacotes, controle.signal, (chegando) => {
          pararCarga.current ??= acompanhar(chegando, (carga) => {
            if (vigente()) despachar({ tipo: "carregar", carga });
          });
        });
        if (!vigente() || resultado === null) return;
        // Do mesmo clique que o relógio: a legenda diz quanto a pessoa esperou.
        despachar({ tipo: "concluir", resultado, duracao: Date.now() - inicio });
      } catch (e) {
        if (!vigente()) return;
        despachar({
          tipo: "falhar",
          erro: e instanceof ErroDaApuracao ? e.message : "Não foi possível apurar.",
        });
      } finally {
        if (vigente()) {
          pararRelogio();
          atual.current = null;
        }
      }
    },
    [pararRelogio, baseId],
  );

  const cancelar = useCallback(() => {
    if (!atual.current) return;
    atual.current.abort();
    atual.current = null;
    pararRelogio();
    despachar({ tipo: "cancelar" });
  }, [pararRelogio]);

  useEffect(
    () => () => {
      atual.current?.abort();
      atual.current = null;
      pararRelogio();
    },
    [pararRelogio],
  );

  return {
    apurar,
    cancelar,
    estado: estado.estado,
    segundos: estado.segundos,
    resultado: estado.resultado,
    anterior: estado.anterior,
    erro: estado.erro,
    duracao: estado.duracao,
    carga: estado.carga,
  };
}
