"use client";

import { useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { apiClient } from "@/services/apiClient";
import { exigirMesmaBase } from "@/lib/baseDaResposta";
import { useSessao } from "@/hooks/useSessao";
import { normalizarCodigo, useFiliais } from "@/hooks/useDreGerencial";
import type { Filial } from "@/types/dre-gerencial";
import {
  chaveRtc,
  combinacoesRtc,
  deveTentarDeNovoAliquotas,
  estadoDasAliquotas,
  lotesDeCombinacoesRtc,
  staleTimeDasAliquotas,
} from "@/lib/simuladorPreco";
import { linhasPorFilial, mesmaConsulta } from "@/lib/filtroSimulador";
import type {
  AliquotaRtc,
  ConsultaSimulador,
  PedidoDePagina,
  ProdutoSimulado,
  RespostaAliquotasRtc,
  VinculoDeRegiao,
} from "@/types/simulador-preco";

/**
 * UMA PÁGINA do simulador (spec docs/superpowers/specs/2026-11-24-simulador-paginacao-no-
 * backend-design.md). Pela orientação do Dev, o dado fica no back-end: cada página é uma
 * consulta ao Oracle com só as suas 100 linhas, e o cache do React Query guarda só páginas.
 *
 * - `pedido` nulo (ainda não houve Consultar) = desligado.
 * - O `signal` do React Query vai ao `fetch`: quando a busca muda, o pedido anterior é
 *   cancelado — e o BFF (`repassarParaApi`) repassa o cancelamento até a API e o Oracle.
 * - Página fora de uso sai do cache em 60 s (`gcTime`): menos dado guardado no navegador.
 * - Enquanto a próxima página carrega, a anterior continua na tela — mas SÓ dentro da mesma
 *   consulta (filial, fornecedores e região escolhida — {@link mesmaConsulta}). Trocar de filial
 *   ou de região não pode mostrar a tabela antiga como se fosse a nova.
 *
 * <b>A resposta só passa se for da base da sessão</b> — a mesma segunda barreira do DRE.
 */
export function usePaginaSimulador(pedido: PedidoDePagina | null) {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id;

  return useQuery({
    queryKey: ["simulador-preco", baseId, pedido] as const,
    enabled: pedido !== null && baseId !== undefined,
    queryFn: async ({ signal }) =>
      exigirMesmaBase(
        await apiClient.post<ConsultaSimulador>("/api/simulador-preco/consulta", pedido, { signal }),
        baseId,
      ),
    gcTime: 60_000,
    placeholderData: (anterior, consultaAnterior) => {
      const pedidoAnterior = consultaAnterior?.queryKey[2] as PedidoDePagina | null | undefined;
      return pedidoAnterior && pedido && mesmaConsulta(pedidoAnterior, pedido) ? anterior : undefined;
    },
  });
}

/**
 * As filiais do filtro do simulador: as da lista do DRE (já recortada pelo PCLIB da sessão) em
 * que o comprador TAMBÉM tem região vinculada na TAB_REG_PR_FILIAL (Gabriel, 25/11/2026; spec
 * 2026-11-25-simulador-regiao-pelo-vinculo-do-comprador). Cada uma leva a região do vínculo.
 *
 * <b>Filtro de tela.</b> A API confere o vínculo de novo a cada consulta e recusa filial sem
 * região: quem montar a chamada à mão não passa.
 *
 * Devolve também os `vinculos` crus (com nome e situação da região, 30/11/2026): deles a tela
 * tira as regiões que o comprador pode escolher (`regioesDoComprador`).
 */
export function useFiliaisDoSimulador() {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id ?? null;
  const matricula = usuario?.matricula ?? null;
  const filiais = useFiliais();

  const vinculos = useQuery({
    // A matrícula na chave: trocar de usuário no mesmo navegador não serve os vínculos do outro.
    queryKey: ["simulador-preco", "vinculos", baseId, matricula] as const,
    queryFn: () => apiClient.get<VinculoDeRegiao[]>("/api/simulador-preco/vinculos"),
    enabled: baseId !== null && matricula !== null,
    staleTime: 30 * 60 * 1000,
  });

  const regiaoPorFilial = new Map((vinculos.data ?? []).map((v) => [normalizarCodigo(v.codFilial), v.numRegiao]));
  const data: FilialDoSimulador[] | undefined =
    filiais.data && vinculos.data
      ? filiais.data.flatMap((f) => {
          const numRegiao = regiaoPorFilial.get(normalizarCodigo(f.codFilial));
          return numRegiao === undefined ? [] : [{ ...f, numRegiao }];
        })
      : undefined;

  return {
    data,
    vinculos: vinculos.data,
    isLoading: filiais.isLoading || vinculos.isLoading,
    isError: filiais.isError || vinculos.isError,
  };
}

/** Uma filial do filtro do simulador, com a região do vínculo do comprador. */
export type FilialDoSimulador = Filial & { numRegiao: number };

const SEM_ALIQUOTAS = new Map<string, AliquotaRtc>();

/**
 * As alíquotas de CBS e IBS (calculadora RTC, via nossa API) das combinações NCM + CST + classe
 * das linhas da página — uma chamada por página, não por linha.
 *
 * - Uma chamada POR FILIAL (várias filiais, 01/12/2026), com as combinações das linhas dela.
 * - Sem filial, sem base na sessão ou sem combinação completa: não chama.
 * - A chave leva a base, a filial e as combinações ORDENADAS: a mesma página não pede de novo.
 * - A resposta não traz `base` (as alíquotas são da lei, não do banco), então não há
 *   `exigirMesmaBase`: a barreira é a `baseId` na chave.
 * - `staleTime` de 1 h só para resposta boa ({@link staleTimeDasAliquotas}): `disponivel: false`
 *   fica velha na hora, e a próxima página (ou Consultar de novo) tenta outra vez. `gcTime` de
 *   1 h: voltar a uma página já vista não pede de novo; é dado público.
 * - Falha de rede/HTTP: o `queryFn` LANÇA, então o React Query não guarda como sucesso e
 *   refaz as tentativas. O hook converte o erro em `disponivel: false` + `mensagem`
 *   ({@link estadoDasAliquotas}) — nunca lança para a tela. O erro vai ao `console.error`
 *   (cancelamento não).
 * - Mais de 100 combinações (não acontece com uma página): vão as 100 primeiras ordenadas.
 *
 * <b>Quem consome DEVE ler `carregando`</b>: enquanto busca, `disponivel` é falso e
 * `mensagem` é nula — indisponível de verdade é `!carregando && !disponivel`.
 */
export function useAliquotasRtc(filiais: readonly string[], linhas: ProdutoSimulado[]) {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id;
  // Várias filiais (01/12/2026): o IBS municipal depende do município da filial, então cada filial
  // pede as alíquotas das combinações DAS SUAS linhas.
  const grupos = linhasPorFilial(linhas);
  const pedidos = filiais.map((codFilial) => ({
    codFilial,
    combinacoes: combinacoesRtc(grupos[codFilial.trim()] ?? []).combinacoes,
  }));

  const consultas = useQueries({
    queries: pedidos.map(({ codFilial, combinacoes }) => ({
      queryKey: ["simulador-preco", "aliquotas-rtc", baseId, codFilial, combinacoes] as const,
      enabled: !!codFilial && baseId !== undefined && combinacoes.length > 0,
      staleTime: (q: { state: { data: RespostaAliquotasRtc | undefined } }) => staleTimeDasAliquotas(q.state.data),
      gcTime: 60 * 60 * 1000,
      // O 400 da nossa validação (ex.: filial sem código IBGE) não muda tentando de novo.
      retry: deveTentarDeNovoAliquotas,
      queryFn: async ({ signal }: { signal: AbortSignal }): Promise<RespostaAliquotasRtc> => {
        try {
          return await pedirAliquotasRtc(codFilial, combinacoes, signal);
        } catch (erro) {
          if (!signal.aborted) console.error("Falha ao consultar as alíquotas da calculadora RTC.", erro);
          throw erro;
        }
      },
    })),
  });

  // Estável entre renders enquanto as respostas não mudam: as linhas são `memo`.
  const assinatura =
    filiais.join(",") + "~" + consultas.map((c) => `${c.dataUpdatedAt}:${c.errorUpdatedAt}:${c.isFetching}`).join("|");
  return useMemo(() => {
    const porFilial: Record<string, EstadoDasAliquotasDaFilial> = {};
    pedidos.forEach(({ codFilial, combinacoes }, i) => {
      const c = consultas[i]!;
      const { disponivel, mensagem, validacao } = estadoDasAliquotas(c.data, c.error);
      porFilial[codFilial.trim()] = {
        porChave:
          disponivel && c.data
            ? new Map(c.data.itens.map((it) => [chaveRtc(it.ncm, it.cst, it.cClassTrib), it] as const))
            : SEM_ALIQUOTAS,
        disponivel,
        mensagem,
        validacao,
        carregando: c.isFetching,
        temCombinacao: combinacoes.length > 0,
      };
    });
    return porFilial;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a assinatura resume as consultas
  }, [assinatura]);
}

/**
 * A chamada à calculadora da Receita: a MESMA para a página da grade (`useAliquotasRtc`) e para o
 * Relatório Pré-Compra ({@link buscarAliquotasRtc}). Até 100 combinações (`MAX_COMBINACOES_RTC`).
 */
export async function pedirAliquotasRtc(
  codFilial: string,
  combinacoes: Array<{ ncm: string; cst: string; cClassTrib: string }>,
  signal?: AbortSignal,
): Promise<RespostaAliquotasRtc> {
  return apiClient.post<RespostaAliquotasRtc>("/api/simulador-preco/aliquotas-rtc", { codFilial, combinacoes }, { signal });
}

/** As alíquotas de uma filial, para o Relatório Pré-Compra: o mapa por chave e se a calculadora respondeu. */
export interface AliquotasDoRelatorio {
  porChave: ReadonlyMap<string, AliquotaRtc>;
  disponivel: boolean;
}

/**
 * As alíquotas de TODAS as linhas do relatório (plano 2026-12-15, Task 4): por filial (o IBS
 * municipal depende do município) e em lotes de 100 ({@link lotesDeCombinacoesRtc}). Uma filial com
 * algum lote que falhou fica `disponivel: false` — as linhas dela saem com o motivo, e o relatório
 * não trava. Fora do React Query: o relatório é chamado só ao imprimir, e nada fica guardado.
 */
export async function buscarAliquotasRtc(
  filiais: readonly string[],
  linhas: ProdutoSimulado[],
  signal?: AbortSignal,
): Promise<Record<string, AliquotasDoRelatorio>> {
  const grupos = linhasPorFilial(linhas);
  const porFilial: Record<string, AliquotasDoRelatorio> = {};
  await Promise.all(
    filiais.map(async (bruto) => {
      const codFilial = bruto.trim();
      const porChave = new Map<string, AliquotaRtc>();
      let disponivel = true;
      for (const lote of lotesDeCombinacoesRtc(grupos[codFilial] ?? [])) {
        try {
          const resposta = await pedirAliquotasRtc(codFilial, lote, signal);
          if (!estadoDasAliquotas(resposta, null).disponivel) {
            disponivel = false;
            break;
          }
          for (const it of resposta.itens) porChave.set(chaveRtc(it.ncm, it.cst, it.cClassTrib), it);
        } catch (erro) {
          if (signal?.aborted) throw erro;
          console.error("Falha ao consultar as alíquotas da calculadora RTC para o relatório.", erro);
          disponivel = false;
          break;
        }
      }
      porFilial[codFilial] = { porChave: disponivel ? porChave : SEM_ALIQUOTAS, disponivel };
    }),
  );
  return porFilial;
}

/** As alíquotas de UMA filial da consulta, no formato que a Reforma de cada linha lê. */
export interface EstadoDasAliquotasDaFilial {
  porChave: ReadonlyMap<string, AliquotaRtc>;
  disponivel: boolean;
  mensagem: string | null;
  validacao: boolean;
  carregando: boolean;
  /** Há combinação completa nas linhas desta filial (sem ela, o hook nem chama). */
  temCombinacao: boolean;
}
