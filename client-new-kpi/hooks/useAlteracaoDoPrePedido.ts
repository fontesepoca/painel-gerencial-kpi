"use client";

import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useCenariosReforma } from "@/hooks/useCenariosReforma";
import { usePrePedido } from "@/hooks/usePrePedido";
import { useSessao } from "@/hooks/useSessao";
import { useAliquotasRtc, useFiliaisDoSimulador } from "@/hooks/useSimuladorPreco";
import {
  alteracaoMudou, comPrecoGravado, montarAlteracao, precosDiferentes, type ItemQueNaoVoltou, type PrecoDiferente,
} from "@/lib/alteracaoDoPrePedido";
import { CARRINHO_VAZIO, adicionarItens, type Carrinho, type ItemDoCarrinho } from "@/lib/carrinho";
import { itemParaOCarrinho } from "@/lib/carrinhoDaTela";
import { CENARIOS } from "@/lib/cenariosReforma";
import { gravarCampoDaCompra } from "@/lib/edicaoDaCompra";
import { LIMITE_DE_CODIGOS, chaveDaLinha } from "@/lib/filtroSimulador";
import { motivoSemAlterar } from "@/lib/prePedido";
import { chaveNaTela, consultaDaLinha, type AjustesPorConsulta } from "@/lib/rascunhoSimulacao";
import { reformaDaLinha, type ContextoReforma } from "@/lib/reformaDaLinha";
import { linhaCalculada, percentuaisEfetivos, stEfetivo } from "@/lib/simuladorPreco";
import { compraDaLinha } from "@/lib/stEntrada";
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
 * voltou" nunca é "ficou em outra página".
 */
async function consultarProdutos(p: PrePedidoCompleto, signal: AbortSignal) {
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
          numRegiao: null,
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

  const consulta = useQuery({
    queryKey: ["simulador-preco", baseId, "alteracao", numero] as const,
    enabled: p !== null && motivoDeImpedir === null,
    queryFn: ({ signal }) => consultarProdutos(p!, signal),
    // Uma leitura por abertura: refazer no meio da edição trocaria o "carregado" debaixo da pessoa.
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });

  // As alíquotas da Reforma das filiais do pré-pedido, como a grade as pede, e o cenário de agora.
  const filiaisDaResposta = useMemo(() => (consulta.data?.regioes ?? []).map((r) => r.codFilial), [consulta.data]);
  const produtos = useMemo(() => consulta.data?.produtos ?? [], [consulta.data]);
  const aliquotas = useAliquotasRtc(filiaisDaResposta, produtos);
  const cenarios = useCenariosReforma();
  const { vinculos } = useFiliaisDoSimulador();
  const aliquotasProntas = filiaisDaResposta.every((f) => !aliquotas[f.trim()]?.carregando);

  const montagem = useMemo(() => {
    if (!p || !consulta.data || !aliquotasProntas) return null;
    const definicao = CENARIOS.find((c) => c.id === cenarios.cenario) ?? CENARIOS[0]!;
    const regioes = consulta.data.regioes;
    const agora = new Date();
    const ajustes: AjustesPorConsulta = {};
    const daLinha = (codProd: number, codFilial: string) => `${codFilial}|${codProd}`;
    const gravados = new Map(p.itens.map((i) => [daLinha(i.codProd, i.codFilial.trim()), i] as const));
    const netDeHoje = new Map<string, number>();
    const m = montarAlteracao(p.itens, (codProd, codFilial, qtd) => {
      const produto = consulta.data.produtos.find((x) => x.codProd === codProd && (x.codFilial ?? "").trim() === codFilial);
      if (!produto) return undefined;
      const consultaDaFilial = consultaDaLinha(produto.codFilial, regioes);
      const regiao = regioes.find((r) => r.codFilial.trim() === codFilial);
      if (!consultaDaFilial || !regiao) return undefined;
      const linha = chaveDaLinha(produto);
      const comQtd = gravarCampoDaCompra(undefined, "qtdComprada", qtd, produto.codFornecPrinc ?? produto.codFornec);
      // O NET que o comprador negociou volta (spec 2026-12-29, etapa A); o do sistema é o de hoje.
      const gravado = gravados.get(daLinha(codProd, codFilial));
      const hoje = compraDaLinha(produto, undefined).net;
      const ajuste = gravado ? comPrecoGravado(comQtd, gravado, hoje) : comQtd;
      const a = aliquotas[codFilial];
      const contexto: ContextoReforma = {
        cenario: cenarios.cenario,
        mudancas: cenarios.mudancas,
        creditoSimples: cenarios.creditoSimples,
        icmsSobreCbs: cenarios.icmsSobreCbs,
        porChave: a?.porChave ?? new Map(),
        carregando: false,
        disponivel: a?.disponivel ?? false,
      };
      const percentuais = percentuaisEfetivos(produto, ajuste);
      const calculada = linhaCalculada(produto, ajuste);
      const reforma = reformaDaLinha(
        { produto, linha: calculada, percentuais, st: stEfetivo(produto, ajuste), campos: ajuste.reforma },
        contexto,
      );
      const r = itemParaOCarrinho({
        chave: chaveNaTela(consultaDaFilial, linha),
        produto,
        linha: calculada,
        percentuais,
        compra: compraDaLinha(produto, ajuste),
        reforma,
        campos: ajuste.reforma,
        cenario: { id: definicao.id, rotulo: definicao.rotulo },
        numRegiao: regiao.numRegiao,
        nomeRegiao: vinculos?.find((v) => v.numRegiao === regiao.numRegiao && v.nomeRegiao)?.nomeRegiao ?? "",
        agora,
      });
      if (r.item) netDeHoje.set(daLinha(codProd, codFilial), hoje);
      // D15: a qtd. gravada entra na grade como qtd. negociada, mesmo quando o item não pode entrar.
      ajustes[consultaDaFilial] = { ...ajustes[consultaDaFilial], [linha]: ajuste };
      return r;
    });
    return {
      carregado: m.itens,
      naoVoltaram: m.naoVoltaram,
      precos: precosDiferentes(p.itens, (codProd, codFilial) => netDeHoje.get(daLinha(codProd, codFilial))),
      ajustes,
      regioes,
      carrinho: adicionarItens(CARRINHO_VAZIO, m.itens).carrinho,
    };
  }, [p, consulta.data, aliquotasProntas, aliquotas, cenarios.cenario, cenarios.mudancas, cenarios.creditoSimples, cenarios.icmsSobreCbs, vinculos]);

  // A MONTAGEM PRESA ao número (revisão final, Important 1): carregada uma vez, a alteração não volta a
  // "carregando" nem a "impedido" por uma releitura das alíquotas ou do pré-pedido. Guardada DURANTE o
  // render, o padrão do React para "derivar de uma mudança".
  const [fixa, setFixa] = useState<{ numero: number; prePedido: PrePedidoCompleto; montagem: NonNullable<typeof montagem> } | null>(null);
  if (numero !== null && montagem && p && motivoDeImpedir === null && fixa?.numero !== numero) {
    setFixa({ numero, prePedido: p, montagem });
  }
  const presa = fixa !== null && fixa.numero === numero ? fixa : null;

  // As mudanças da pessoa, presas ao número: outro `?alterar=` começa do banco de novo.
  const [edicao, setEdicao] = useState<{ numero: number; carrinho: Carrinho; quadroMexido: boolean } | null>(null);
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
  /** Descarta o que foi mudado e a montagem presa: gravou, desistiu ou saiu. */
  const sair = useCallback(() => {
    setEdicao(null);
    setFixa(null);
  }, []);

  const carregado: ItemDoCarrinho[] = presa?.montagem.carregado ?? [];
  const naoVoltaram: ItemQueNaoVoltou[] = presa?.montagem.naoVoltaram ?? [];
  const precos: PrecoDiferente[] = presa?.montagem.precos ?? [];
  return {
    estado,
    prePedido: presa?.prePedido ?? p,
    motivo: estado === "impedido" ? (motivoDeImpedir ?? (consulta.error instanceof Error ? consulta.error.message : null)) : null,
    carrinho,
    mudarCarrinho,
    naoVoltaram,
    /** Os preços do pré-pedido que não são os de hoje, e qual ficou. */
    precos,
    /** As qtd. negociadas e os NET que voltaram, por consulta e linha da grade (D15). */
    ajustesIniciais: presa?.montagem.ajustes ?? null,
    regioes: presa?.montagem.regioes ?? [],
    mudou: estado === "pronto" && alteracaoMudou(carregado, carrinho.itens, quadroMexido),
    marcarQuadroMexido,
    sair,
  };
}
