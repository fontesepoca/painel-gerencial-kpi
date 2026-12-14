import type { ItemDoCarrinho } from "@/lib/carrinho";
import { contarPendencias, type AjustesPorConsulta, type TotaisPorConsulta } from "@/lib/rascunhoSimulacao";
import type { ItemDaLista } from "@/types/pre-pedido";

/**
 * O carrinho da alteração do pré-pedido (spec docs/superpowers/specs/2026-12-14-simulador-alterar-cancelar-pre-pedido-design.md, 6.2).
 * Funções puras: a página consulta o simulador e passa, em `entrada`, como cada produto + filial
 * entraria no carrinho com a quantidade gravada (`itemParaOCarrinho`). Teste: sp61.
 */

/** Produto do pré-pedido que não entrou no carrinho da alteração, com o porquê (D8: nunca calado). */
export interface ItemQueNaoVoltou {
  codProd: number;
  codFilial: string;
  descricao: string | null;
  qtd: number;
  motivo: string;
}

export interface MontagemDaAlteracao {
  itens: ItemDoCarrinho[];
  /** A qtd. negociada de cada linha achada: vai para a grade (D15). */
  quantidades: { codProd: number; codFilial: string; qtd: number }[];
  naoVoltaram: ItemQueNaoVoltou[];
}

/**
 * Monta o carrinho da alteração. `entrada` devolve `undefined` quando a consulta não trouxe o produto
 * na filial; `{ item: null, motivo }` quando ele voltou mas não pode entrar (sem preço novo, por exemplo).
 * Em SQL: um LEFT JOIN dos itens do pré-pedido com as linhas da consulta, por produto + filial.
 */
export function montarAlteracao(
  itens: ItemDaLista[],
  entrada: (codProd: number, codFilial: string, qtd: number) => { item: ItemDoCarrinho | null; motivo: string | null } | undefined,
): MontagemDaAlteracao {
  const r: MontagemDaAlteracao = { itens: [], quantidades: [], naoVoltaram: [] };
  for (const i of itens) {
    const codFilial = i.codFilial.trim();
    const e = entrada(i.codProd, codFilial, i.qtPedida);
    if (e?.item) {
      r.itens.push(e.item);
      r.quantidades.push({ codProd: i.codProd, codFilial, qtd: i.qtPedida });
    } else {
      r.naoVoltaram.push({
        codProd: i.codProd,
        codFilial,
        descricao: i.descricao,
        qtd: i.qtPedida,
        motivo: e?.motivo ?? "Não voltou na consulta.",
      });
    }
  }
  return r;
}

/**
 * Se a alteração tem algo não gravado (D12): o carrinho difere do carregado (quantidade, item a mais
 * ou a menos, pela chave da linha) ou o quadro de gravar foi mexido.
 */
/**
 * Se a GRADE da alteração mudou em relação à carregada (D12, ampliada pelo Gabriel em 14/12/2026): uma
 * qtd. digitada na grade e não levada ao carrinho também é alteração não gravada, e sair sem aviso a
 * perdia. Compara nos dois sentidos (linha nova, linha mudada e linha apagada), e os totais da
 * negociação, que na alteração começam vazios.
 */
export function gradeDaAlteracaoMudou(
  iniciais: AjustesPorConsulta,
  rascunhos: AjustesPorConsulta,
  totais: TotaisPorConsulta,
): boolean {
  if (rascunhos === iniciais && Object.keys(totais).length === 0) return false;
  return contarPendencias(iniciais, rascunhos) > 0 || contarPendencias(rascunhos, iniciais) > 0 || contarPendencias({}, totais) > 0;
}

export function alteracaoMudou(carregado: ItemDoCarrinho[], atual: ItemDoCarrinho[], quadroMexido: boolean): boolean {
  if (quadroMexido || carregado.length !== atual.length) return true;
  const antes = new Map(carregado.map((i) => [i.chave, i.qtdComprada] as const));
  return atual.some((i) => antes.get(i.chave) !== i.qtdComprada);
}
