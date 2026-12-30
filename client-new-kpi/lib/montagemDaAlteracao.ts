import {
  comNegociacao, comPrecoGravado, montarAlteracao, netFoiDigitado, precosDiferentes, type ItemQueNaoVoltou, type PrecoDiferente,
} from "@/lib/alteracaoDoPrePedido";
import { CARRINHO_VAZIO, adicionarItens, chaveDoTermo, escolhasDoAjuste, type Carrinho, type ItemDoCarrinho } from "@/lib/carrinho";
import { itemParaOCarrinho } from "@/lib/carrinhoDaTela";
import { CENARIOS_LOCAIS, cenariosDaAlteracao, cenariosDoTermo, type CenariosLocais } from "@/lib/cenariosDaAlteracao";
import { CENARIOS, type MudancasDosCenarios } from "@/lib/cenariosReforma";
import { gravarCampoDaCompra } from "@/lib/edicaoDaCompra";
import { chaveDaLinha, regiaoNasOpcoes, regioesDoComprador } from "@/lib/filtroSimulador";
import { chaveNaTela, consultaDaLinha, type AjustesPorConsulta } from "@/lib/rascunhoSimulacao";
import { reformaDaLinha, type ContextoReforma } from "@/lib/reformaDaLinha";
import { linhaCalculada, percentuaisEfetivos, stEfetivo } from "@/lib/simuladorPreco";
import { compraDaLinha } from "@/lib/stEntrada";
import type { PrePedidoCompleto } from "@/types/pre-pedido";
import type { ProdutoSimulado, RegiaoDaFilial, VinculoDeRegiao } from "@/types/simulador-preco";
import type { ItemNegociado, TermoDoPedido } from "@/types/termo";

/**
 * A alteração montada da consulta (specs 2026-12-14-simulador-alterar-cancelar-pre-pedido, 6.2, e
 * 2026-12-29-simulador-alterar-com-as-escolhas-e-termo-gravado, seção 8): cada item do pré-pedido volta com o que o
 * comprador ESCOLHEU, e o resto é recalculado com o cadastro de hoje. Em SQL: os itens do pré-pedido, com LEFT JOIN na
 * consulta e LEFT JOIN nos termos gravados, por produto + filial. Puro. Teste: sp113 (ida e volta) e sp61.
 */

/** A região gravada não pôde voltar (T11): qual era, e com qual a alteração abriu. */
export interface RegiaoTrocada {
  codFilial: string;
  gravada: string;
  atual: string;
}

export interface AlteracaoMontada {
  carregado: ItemDoCarrinho[];
  naoVoltaram: ItemQueNaoVoltou[];
  precos: PrecoDiferente[];
  ajustes: AjustesPorConsulta;
  regioes: RegiaoDaFilial[];
  carrinho: Carrinho;
  cenarios: CenariosLocais;
  /** Pré-pedido da 9815, ou de antes do termo gravado: só o preço volta, deduzido (T4). */
  semNegociacao: boolean;
  regioesTrocadas: RegiaoTrocada[];
}

const daLinha = (codProd: number, codFilial: string) => `${codFilial.trim()}|${codProd}`;

/**
 * A região da consulta (T11): com UMA filial, a gravada no termo, se o comprador ainda pode escolhê-la. Nula = a do
 * vínculo. Com duas filiais ou mais a API não aceita escolha.
 */
export function regiaoParaConsultar(
  p: { itens: readonly { codFilial: string }[]; termos: readonly Pick<TermoDoPedido, "codFilial" | "regiao">[] },
  vinculos: readonly VinculoDeRegiao[],
): number | null {
  const filiais = [...new Set(p.itens.map((i) => i.codFilial.trim()))];
  if (filiais.length !== 1) return null;
  return regiaoNasOpcoes(p.termos[0]?.regiao.numero ?? null, regioesDoComprador(vinculos, filiais[0]!));
}

export function montarDaConsulta(e: {
  prePedido: PrePedidoCompleto;
  produtos: readonly ProdutoSimulado[];
  regioes: RegiaoDaFilial[];
  /** As alíquotas da Reforma por filial, já carregadas. */
  aliquotas: Readonly<Record<string, Pick<ContextoReforma, "porChave" | "disponivel"> | undefined>>;
  /** Os Parâmetros salvos do comprador: só lidos (T10). */
  comprador: { mudancas: MudancasDosCenarios };
  vinculos: readonly VinculoDeRegiao[] | undefined;
  agora: Date;
}): AlteracaoMontada {
  const { prePedido: p, regioes, aliquotas } = e;
  const cenarios = p.termos.length > 0 ? cenariosDoTermo(p.termos) : CENARIOS_LOCAIS;
  const nomeDaRegiao = (n: number) => e.vinculos?.find((v) => v.numRegiao === n && v.nomeRegiao)?.nomeRegiao ?? "";

  const negociados = new Map<string, { termo: TermoDoPedido; item: ItemNegociado }>();
  for (const termo of p.termos) for (const item of termo.itens) negociados.set(daLinha(item.codProd, termo.codFilial), { termo, item });
  const gravados = new Map(p.itens.map((i) => [daLinha(i.codProd, i.codFilial), i] as const));

  /** O cenário em que o item foi negociado; item fora dos termos (posto na 9815) usa o da tela. */
  const contextoDe = (linha: string) => {
    const n = negociados.get(linha);
    // Item de carrinho antigo não gravou os parâmetros: os do termo podem ser os de outro item.
    const parametros = n?.item.parametros ?? (n?.item.escolhas ? n.termo.cenario.parametros : null);
    const creditoSimples = n?.item.creditoSimples ?? n?.termo.cenario.creditoSimples ?? null;
    const locais = n ? cenariosDoTermo([{ cenario: { ...n.termo.cenario, parametros, creditoSimples } }]) : cenarios;
    return cenariosDaAlteracao(e.comprador.mudancas, locais);
  };

  const ajustes: AjustesPorConsulta = {};
  const netDeHoje = new Map<string, number>();
  const m = montarAlteracao(p.itens, (codProd, codFilial, qtd) => {
    const produto = e.produtos.find((x) => x.codProd === codProd && (x.codFilial ?? "").trim() === codFilial);
    if (!produto) return undefined;
    const consultaDaFilial = consultaDaLinha(produto.codFilial, regioes);
    const regiao = regioes.find((r) => r.codFilial.trim() === codFilial);
    if (!consultaDaFilial || !regiao) return undefined;
    const linha = chaveDaLinha(produto);
    const chave = daLinha(codProd, codFilial);
    const gravado = gravados.get(chave)!;
    const negociado = negociados.get(chave)?.item;
    const hoje = compraDaLinha(produto, undefined).net;
    const comQtd = gravarCampoDaCompra(undefined, "qtdComprada", qtd, produto.codFornecPrinc ?? produto.codFornec);
    const ajuste = comPrecoGravado(comNegociacao(comQtd, negociado), gravado, hoje, netFoiDigitado(gravado, negociado));

    const c = contextoDe(chave);
    const a = aliquotas[codFilial];
    const percentuais = percentuaisEfetivos(produto, ajuste);
    const calculada = linhaCalculada(produto, ajuste);
    const reforma = reformaDaLinha(
      { produto, linha: calculada, percentuais, st: stEfetivo(produto, ajuste), campos: ajuste.reforma },
      {
        cenario: c.cenario, mudancas: c.mudancas, creditoSimples: c.creditoSimples, icmsSobreCbs: c.icmsSobreCbs,
        porChave: a?.porChave ?? new Map(), carregando: false, disponivel: a?.disponivel ?? false,
      },
    );
    const definicao = CENARIOS.find((x) => x.id === c.cenario) ?? CENARIOS[0]!;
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
      nomeRegiao: nomeDaRegiao(regiao.numRegiao),
      escolhas: escolhasDoAjuste(ajuste),
      agora: e.agora,
    });
    if (r.item) netDeHoje.set(chave, hoje);
    // D15: o que foi gravado entra na grade, mesmo quando o item não pode entrar no carrinho.
    ajustes[consultaDaFilial] = { ...ajustes[consultaDaFilial], [linha]: ajuste };
    return r;
  });

  // As condições acompanham o termo, na chave que ele tem hoje (a região pode ser outra).
  const condicoes: Carrinho["condicoes"] = {};
  for (const i of m.itens) {
    const termo = negociados.get(daLinha(i.codProd, i.codFilial))?.termo;
    if (termo) condicoes[chaveDoTermo(i)] ??= termo.condicoes;
  }

  const regioesTrocadas: RegiaoTrocada[] = [];
  const comNome = (numero: number, nome: string) => [String(numero), nome.trim()].filter(Boolean).join(" - ");
  for (const t of p.termos) {
    const codFilial = t.codFilial.trim();
    const atual = regioes.find((r) => r.codFilial.trim() === codFilial)?.numRegiao;
    if (t.regiao.numero === null || atual === undefined || atual === t.regiao.numero) continue;
    const gravada = comNome(t.regiao.numero, t.regiao.nome ?? "");
    if (regioesTrocadas.some((r) => r.codFilial === codFilial && r.gravada === gravada)) continue;
    regioesTrocadas.push({ codFilial, gravada, atual: comNome(atual, nomeDaRegiao(atual)) });
  }

  return {
    carregado: m.itens,
    naoVoltaram: m.naoVoltaram,
    precos: precosDiferentes(
      p.itens,
      (codProd, codFilial) => netDeHoje.get(daLinha(codProd, codFilial)),
      (i) => netFoiDigitado(i, negociados.get(daLinha(i.codProd, i.codFilial))?.item),
    ),
    ajustes,
    regioes,
    carrinho: { ...adicionarItens(CARRINHO_VAZIO, m.itens).carrinho, condicoes },
    cenarios,
    semNegociacao: p.termos.length === 0,
    regioesTrocadas,
  };
}
