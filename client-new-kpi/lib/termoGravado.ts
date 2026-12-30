import { agruparEmTermos, type Carrinho, type ItemDoCarrinho } from "@/lib/carrinho";
import { textoEstavel } from "@/lib/rascunhoSimulacao";
import type { ItemDoTermo, ItemNegociado, TermoDoPedido, TermoImpresso } from "@/types/termo";

/**
 * O termo de negociação gravado com o pré-pedido (spec docs/superpowers/specs/
 * 2026-12-29-simulador-alterar-com-as-escolhas-e-termo-gravado-design.md): do carrinho para a API, e da API para o papel.
 * Puro: quem confere e grava é a API, que lê as partes do cadastro. A volta para a alteração é
 * `lib/montagemDaAlteracao.ts`. Teste: sp113.
 */

/** O item do carrinho nos campos do papel. Campo que o item antigo não tem vai nulo. */
function itemDoTermo(i: ItemDoCarrinho): ItemDoTermo {
  return {
    codProd: i.codProd,
    descricao: i.descricao,
    regimeSimples: i.regimeSimples,
    qtdComprada: i.qtdComprada,
    qtdBonificada: i.qtdBonificada,
    bonifGeraCredito: i.bonifGeraCredito,
    custoCompra: i.custoCompra,
    custoSemSt: i.custoSemSt ?? 0,
    vlStEntrada: i.vlStEntrada ?? 0,
    percFreteFob: i.percFreteFob,
    verbaPct: i.verbaPct,
    sellInPct: i.sellInPct ?? 0,
    sellOutPct: i.sellOutPct ?? 0,
    baseVerba: i.baseVerba,
    verbaFixa: i.verbaFixa,
    verbaUnit: i.verbaUnit,
    ncm: i.ncm,
    cst: i.cst,
    cClassTrib: i.cClassTrib,
    situacaoRfb: i.situacaoRfb,
    percIpi: i.percIpi,
    vlIpi: i.vlIpi,
    percIcmsEnt: i.percIcmsEnt,
    percBaseRedEnt: i.percBaseRedEnt,
    vlSt: i.vlSt,
    perPis: i.perPis,
    perCofins: i.perCofins,
    percIva: i.percIva ?? 0,
    percAliqInt: i.percAliqInt ?? 0,
    percAliqExt: i.percAliqExt ?? 0,
    efetivaCbs: i.efetivaCbs,
    efetivaIbsUf: i.efetivaIbsUf,
    efetivaIbsMun: i.efetivaIbsMun,
    custoNet: i.custoNet,
    creditoUnit: i.creditoUnit,
    icmsUnit: i.icmsUnit ?? null,
    pisUnit: i.pisUnit ?? null,
    cofinsUnit: i.cofinsUnit ?? null,
    baseCreditoUnit: i.baseCreditoUnit ?? null,
  };
}

/**
 * Os termos dos itens de um fornecedor, para a gravação: os mesmos grupos, na mesma ordem e com as mesmas condições
 * do termo impresso pelo carrinho. Os parâmetros do termo são os do 1º item; item calculado com outros leva os dele.
 */
export function termosDoPedido(itens: ItemDoCarrinho[], condicoes: Carrinho["condicoes"], agora: Date): TermoDoPedido[] {
  return agruparEmTermos({ versao: 1, itens, condicoes }, agora).map((g) => {
    const i0 = g.itens[0]!;
    const parametros = i0.cenario.parametros ?? null;
    const creditoSimples = i0.cenario.creditoSimples ?? null;
    return {
      codFilial: i0.codFilial,
      cenario: { id: i0.cenario.id, rotulo: i0.cenario.rotulo, icmsSobreCbs: i0.cenario.icmsSobreCbs === true, parametros, creditoSimples },
      regiao: { numero: i0.numRegiao, nome: i0.nomeRegiao },
      condicoes: g.condicoes,
      itens: g.itens.map((i): ItemNegociado => {
        const dele = i.cenario.parametros;
        const credito = i.cenario.creditoSimples;
        return {
          ...itemDoTermo(i),
          escolhas: i.escolhas
            ? { netDigitado: i.netDigitado === true, percentuais: i.escolhas.percentuais ?? null, stSaida: i.escolhas.stSaida ?? null }
            : null,
          ...(dele !== undefined && textoEstavel(dele) !== textoEstavel(parametros) ? { parametros: dele } : {}),
          ...(credito !== undefined && credito !== creditoSimples ? { creditoSimples: credito } : {}),
        };
      }),
    };
  });
}

/**
 * O item gravado na forma do carrinho, para o MESMO desenho e as mesmas somas do termo de hoje. O que o papel não usa
 * (a chave da linha, o fornecedor) fica vazio; os impostos nulos voltam a ausentes, como no item antigo.
 */
export function itemParaOPapel(i: ItemDoTermo, t: Pick<TermoImpresso, "codFilial" | "cenario" | "regiao">): ItemDoCarrinho {
  const { icmsUnit, pisUnit, cofinsUnit, baseCreditoUnit, ...resto } = i;
  return {
    ...resto,
    chave: `${t.codFilial}|${i.codProd}`,
    codFilial: t.codFilial,
    numRegiao: t.regiao.numero,
    nomeRegiao: t.regiao.nome ?? "",
    codFornec: null,
    fornecedor: "",
    cenario: t.cenario,
    adicionadoEm: "",
    descricao: i.descricao ?? "",
    ncm: i.ncm ?? "",
    cst: i.cst ?? "",
    cClassTrib: i.cClassTrib ?? "",
    situacaoRfb: i.situacaoRfb ?? "",
    ...(icmsUnit === null ? {} : { icmsUnit }),
    ...(pisUnit === null ? {} : { pisUnit }),
    ...(cofinsUnit === null ? {} : { cofinsUnit }),
    ...(baseCreditoUnit === null ? {} : { baseCreditoUnit }),
  };
}
