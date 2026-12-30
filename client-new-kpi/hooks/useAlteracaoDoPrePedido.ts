"use client";

import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useCenariosReforma, type CenariosReforma } from "@/hooks/useCenariosReforma";
import { usePrePedido } from "@/hooks/usePrePedido";
import { useSessao } from "@/hooks/useSessao";
import { useAliquotasRtc, useFiliaisDoSimulador } from "@/hooks/useSimuladorPreco";
import { alteracaoMudou, type ItemQueNaoVoltou, type PrecoDiferente } from "@/lib/alteracaoDoPrePedido";
import { CARRINHO_VAZIO, type Carrinho, type ItemDoCarrinho } from "@/lib/carrinho";
import { CENARIOS_LOCAIS, cenariosDaAlteracao, mudarNaAlteracao, type CenariosLocais } from "@/lib/cenariosDaAlteracao";
import { LIMITE_DE_CODIGOS } from "@/lib/filtroSimulador";
import { montarDaConsulta, regiaoParaConsultar, type RegiaoTrocada } from "@/lib/montagemDaAlteracao";
import { motivoSemAlterar } from "@/lib/prePedido";
import { apiClient } from "@/services/apiClient";
import type { PrePedidoCompleto } from "@/types/pre-pedido";
import type { ConsultaSimulador, PedidoDePagina, ProdutoSimulado, RegiaoDaFilial } from "@/types/simulador-preco";

/** A API aceita até 10 filiais por consulta (spec das várias filiais). */
const FILIAIS_POR_CONSULTA = 10;

function emPartes<T>(lista: readonly T[], tamanho: number): T[][] {
  const partes: T[][] = [];
  for (let i = 0; i < lista.length; i += tamanho) partes.push(lista.slice(i, i + tamanho));
  return partes;
}

/**
 * Os produtos do pré-pedido na consulta do simulador (D16): pela lista de códigos, com o fornecedor e
 * as filiais do pré-pedido, fora de linha incluído e sem filtro de classe, TODAS as páginas — "não
 * voltou" nunca é "ficou em outra página". `numRegiao`: a do termo gravado (T11), ou nula, a do vínculo.
 */
async function consultarProdutos(p: PrePedidoCompleto, numRegiao: number | null, signal: AbortSignal) {
  const filiais = [...new Set(p.itens.map((i) => i.codFilial.trim()))].sort((a, b) => Number(a) - Number(b));
  const codigos = [...new Set(p.itens.map((i) => String(i.codProd)))];
  const produtos: ProdutoSimulado[] = [];
  const regioes: RegiaoDaFilial[] = [];
  for (const grupo of emPartes(filiais, FILIAIS_POR_CONSULTA)) {
    for (const parte of emPartes(codigos, LIMITE_DE_CODIGOS)) {
      for (let pagina = 1; ; pagina++) {
        const pedido: PedidoDePagina = {
          filiais: grupo,
          fornecedores: [p.codFornec],
          numRegiao,
          pagina,
          busca: null,
          classes: null,
          codigos: parte,
          incluirForaDeLinha: true,
        };
        const r = await apiClient.post<ConsultaSimulador>("/api/simulador-preco/consulta", pedido, { signal });
        produtos.push(...r.pagina.itens);
        for (const reg of r.regioes) {
          if (!regioes.some((x) => x.codFilial.trim() === reg.codFilial.trim())) regioes.push(reg);
        }
        if (pagina >= r.pagina.totalPaginas) break;
      }
    }
  }
  return { produtos, regioes };
}

export type EstadoDaAlteracao = "fora" | "carregando" | "pronto" | "impedido";

/**
 * O MODO ALTERAÇÃO do simulador (etapa 4, spec 2026-12-14, D10 e 6.2): lê o pré-pedido, consulta os
 * produtos dele e monta um carrinho SÓ EM MEMÓRIA (`useState`), refeito do banco a cada abertura da
 * URL. Nada daqui vai ao navegador: o carrinho normal e a simulação salva não são tocados
 * (Review Focus 4, sp61). `numero` nulo = fora do modo alteração.
 *
 * Com o termo gravado (spec 2026-12-29, etapa B) voltam as escolhas do comprador, e os cenários são os DA alteração
 * (`cenarios`): os Parâmetros salvos do comprador são só lidos (T10). A montagem é `lib/montagemDaAlteracao.ts`.
 */
export function useAlteracaoDoPrePedido(numero: number | null) {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id ?? null;
  const prePedido = usePrePedido(baseId, numero, { fixo: true });
  const p = prePedido.data ?? null;
  const motivoDeImpedir =
    numero === null
      ? null
      : prePedido.isError
        ? prePedido.error.message
        : p && usuario
          ? motivoSemAlterar(p, p.impedimentosDeAlterar)
          : null;

  // A região do termo só vale se ainda estiver entre as do comprador: a consulta espera os vínculos.
  const { vinculos, isLoading: carregandoVinculos } = useFiliaisDoSimulador();
  const numRegiao = p ? regiaoParaConsultar(p, vinculos ?? []) : null;

  const consulta = useQuery({
    queryKey: ["simulador-preco", baseId, "alteracao", numero, numRegiao] as const,
    enabled: p !== null && motivoDeImpedir === null && !carregandoVinculos,
    queryFn: ({ signal }) => consultarProdutos(p!, numRegiao, signal),
    // Uma leitura por abertura: refazer no meio da edição trocaria o "carregado" debaixo da pessoa.
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });

  // As alíquotas da Reforma das filiais do pré-pedido, como a grade as pede.
  const filiaisDaResposta = useMemo(() => (consulta.data?.regioes ?? []).map((r) => r.codFilial), [consulta.data]);
  const produtos = useMemo(() => consulta.data?.produtos ?? [], [consulta.data]);
  const aliquotas = useAliquotasRtc(filiaisDaResposta, produtos);
  const { mudancas: doComprador } = useCenariosReforma();
  const aliquotasProntas = filiaisDaResposta.every((f) => !aliquotas[f.trim()]?.carregando);

  const montagem = useMemo(
    () =>
      p && consulta.data && aliquotasProntas
        ? montarDaConsulta({ prePedido: p, ...consulta.data, aliquotas, comprador: { mudancas: doComprador }, vinculos, agora: new Date() })
        : null,
    [p, consulta.data, aliquotasProntas, aliquotas, doComprador, vinculos],
  );

  // A MONTAGEM PRESA ao número (revisão final, Important 1): carregada uma vez, a alteração não volta a
  // "carregando" nem a "impedido" por uma releitura das alíquotas ou do pré-pedido. Guardada DURANTE o
  // render, o padrão do React para "derivar de uma mudança".
  const [fixa, setFixa] = useState<{
    numero: number;
    prePedido: PrePedidoCompleto;
    numRegiao: number | null;
    montagem: NonNullable<typeof montagem>;
  } | null>(null);
  if (numero !== null && montagem && p && motivoDeImpedir === null && fixa?.numero !== numero) {
    setFixa({ numero, prePedido: p, numRegiao, montagem });
  }
  const presa = fixa !== null && fixa.numero === numero ? fixa : null;

  // As mudanças da pessoa, presas ao número: outro `?alterar=` começa do banco de novo.
  const [edicao, setEdicao] = useState<{ numero: number; carrinho: Carrinho; quadroMexido: boolean; cenarios?: CenariosLocais } | null>(null);
  const minha = edicao !== null && edicao.numero === numero ? edicao : null;
  const carrinho: Carrinho = minha?.carrinho ?? presa?.montagem.carrinho ?? CARRINHO_VAZIO;
  const quadroMexido = minha?.quadroMexido ?? false;

  const estado: EstadoDaAlteracao =
    numero === null
      ? "fora"
      : fixa !== null && fixa.numero === numero
        ? "pronto"
        : motivoDeImpedir !== null || consulta.isError
          ? "impedido"
          : "carregando";

  const mudarCarrinho = useCallback(
    (mudanca: (atual: Carrinho) => Carrinho) => {
      if (numero === null) return;
      setEdicao((e) => {
        const atual = e && e.numero === numero ? e : { numero, carrinho, quadroMexido: false };
        const novo = mudanca(atual.carrinho);
        // Nada mudou (o mesmo objeto): sem render nem "mudou".
        return novo === atual.carrinho ? e : { ...atual, carrinho: novo };
      });
    },
    [numero, carrinho],
  );
  const marcarQuadroMexido = useCallback(() => {
    if (numero === null) return;
    setEdicao((e) => {
      const atual = e && e.numero === numero ? e : { numero, carrinho, quadroMexido: false };
      return atual.quadroMexido ? atual : { ...atual, quadroMexido: true };
    });
  }, [numero, carrinho]);

  // Os cenários da alteração, só na memória: nenhuma destas mudanças chega à loja que grava no banco (T10).
  const cenariosDoPrePedido = presa?.montagem.cenarios ?? CENARIOS_LOCAIS;
  const cenariosLocais = minha?.cenarios ?? cenariosDoPrePedido;
  const pronta = presa !== null;
  const cenarios = useMemo<CenariosReforma>(() => {
    const mudar = (operacao: (l: CenariosLocais) => CenariosLocais) => {
      // Antes de a montagem chegar, uma edição aqui prenderia o carrinho vazio.
      if (numero === null || !pronta) return;
      setEdicao((e) => {
        const atual = e && e.numero === numero ? e : { numero, carrinho, quadroMexido: false };
        return { ...atual, cenarios: operacao(atual.cenarios ?? cenariosDoPrePedido) };
      });
    };
    return {
      ...cenariosDaAlteracao(doComprador, cenariosLocais),
      escolher: (id) => mudar((l) => mudarNaAlteracao.escolher(l, id)),
      alterar: (id, parcial) => mudar((l) => mudarNaAlteracao.alterar(doComprador, l, id, parcial)),
      alterarCreditoSimples: (valor) => mudar((l) => mudarNaAlteracao.creditoSimples(l, valor)),
      voltarAoPadrao: (alvo) => mudar((l) => mudarNaAlteracao.voltarAoPadrao(l, alvo)),
      escolherIcmsSobreCbs: (id, ligada) => mudar((l) => mudarNaAlteracao.icmsSobreCbs(l, id, ligada)),
      lembra: true,
    };
  }, [numero, pronta, carrinho, doComprador, cenariosLocais, cenariosDoPrePedido]);

  /** Descarta o que foi mudado e a montagem presa: gravou, desistiu ou saiu. */
  const sair = useCallback(() => {
    setEdicao(null);
    setFixa(null);
  }, []);

  const carregado: ItemDoCarrinho[] = presa?.montagem.carregado ?? [];
  const naoVoltaram: ItemQueNaoVoltou[] = presa?.montagem.naoVoltaram ?? [];
  const precos: PrecoDiferente[] = presa?.montagem.precos ?? [];
  const regioesTrocadas: RegiaoTrocada[] = presa?.montagem.regioesTrocadas ?? [];
  return {
    estado,
    prePedido: presa?.prePedido ?? p,
    motivo: estado === "impedido" ? (motivoDeImpedir ?? (consulta.error instanceof Error ? consulta.error.message : null)) : null,
    carrinho,
    mudarCarrinho,
    naoVoltaram,
    /** Os preços do pré-pedido que não são os de hoje, e qual ficou. */
    precos,
    /** O cenário e os parâmetros da alteração, no formato que a tela já usa. */
    cenarios,
    /** O pré-pedido não tem termo gravado: só o preço volta (T4). */
    semNegociacao: presa?.montagem.semNegociacao ?? false,
    regioesTrocadas,
    /** A região da consulta: a do termo, ou nula, a do vínculo (T11). */
    numRegiao: presa?.numRegiao ?? null,
    /** O que o comprador digitou em cada linha da grade, por consulta (D15). */
    ajustesIniciais: presa?.montagem.ajustes ?? null,
    regioes: presa?.montagem.regioes ?? [],
    mudou:
      estado === "pronto" &&
      alteracaoMudou(carregado, carrinho.itens, quadroMexido, presa?.montagem.carrinho.condicoes, carrinho.condicoes),
    marcarQuadroMexido,
    sair,
  };
}
