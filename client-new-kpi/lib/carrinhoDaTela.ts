import { congelarItem, escolhasDoAjuste, motivoParaNaoEntrar, type EntradaDoItem, type EscolhasDoItem, type ItemDoCarrinho } from "@/lib/carrinho";
import { reformaDaLinha, type ContextoReforma, type ReformaDaLinha } from "@/lib/reformaDaLinha";
import {
  calcular,
  percentuaisEfetivos,
  precoEfetivo,
  stEfetivo,
  linhaCalculada,
  type LinhaCalculada,
  type PercentuaisDaLinha,
} from "@/lib/simuladorPreco";
import { compraDaLinha, type CompraDaLinha } from "@/lib/stEntrada";
import type { AjusteDaLinha, AliquotaRtc, CamposDaReforma, ProdutoSimulado } from "@/types/simulador-preco";

/**
 * A ponte entre o quadro do produto e o carrinho (spec 2026-12-03-pre-compra-carrinho-e-termo, 5.1):
 * o quadro congela a filial aberta com o que está digitado nele. Só ela entra: a filial se escolhe
 * na grade, abrindo a linha dela (Gabriel, 03/12/2026).
 */

/** A regra da reforma que o termo mostra: a redução da CBS (a mesma do IBS na calculadora). */
export function regraDaReforma(aliquota: Pick<AliquotaRtc, "cbs" | "ibsUf" | "ibsMun">): string {
  const reducao = aliquota.cbs?.reducao ?? 0;
  return reducao > 0 ? `Redução ${String(reducao).replace(".", ",")}%` : "Tributação integral";
}

export interface EntradaDaFilial extends Omit<EntradaDoItem, "reforma" | "campos" | "situacaoRfb"> {
  /** Nula quando a linha nem calcula (campo inválido no quadro, produto novo). */
  reforma: ReformaDaLinha | null;
  campos: CamposDaReforma | undefined;
  /** A caixa que vale na tela (28/12/2026): a quantidade tem de fechá-la. Ausente: não confere (pré-pedido reaberto). */
  caixa?: number;
}

/**
 * O 🛒 da linha da grade (Gabriel, 03/12/2026): a linha manda a conta que ela já fez para as
 * próprias células — a mesma que se vê na tela —, e a página pergunta antes de congelar.
 */
export interface PedidoDaLinha {
  chave: string;
  produto: ProdutoSimulado;
  linha: LinhaCalculada;
  percentuais: PercentuaisDaLinha;
  /** O NET e o ST de entrada da linha (spec 2026-12-10): vão congelados no item. */
  compra: CompraDaLinha;
  reforma: ReformaDaLinha;
  campos: CamposDaReforma | undefined;
  /** O que foi digitado nos impostos (spec 2026-12-29): vai ao termo gravado. */
  escolhas: EscolhasDoItem;
  /** A caixa que valia na linha (28/12/2026). */
  caixa?: number;
}

/**
 * O pedido de uma linha da grade, ou nulo se ela não pode entrar no carrinho (sem qtd. negociada, sem
 * preço novo…). É a MESMA conta que a linha faz para as próprias células (`Linha` em
 * TabelaSimulador.tsx): o "marcar todos" da página usa esta, sem depender de cada linha avisar.
 */
export function pedidoDaLinha(e: {
  chave: string;
  produto: ProdutoSimulado;
  ajuste: AjusteDaLinha | undefined;
  campos: CamposDaReforma | undefined;
  contexto: ContextoReforma;
  caixa?: number;
}): PedidoDaLinha | null {
  const { produto: p, ajuste } = e;
  const percentuais = percentuaisEfetivos(p, ajuste);
  const linha = linhaCalculada(p, ajuste);
  const reforma = reformaDaLinha({ produto: p, linha, percentuais, st: stEfetivo(p, ajuste), campos: e.campos }, e.contexto);
  if (motivoParaNaoEntrar(e.campos, reforma, e.caixa) !== null) return null;
  return {
    chave: e.chave, produto: p, linha, percentuais, compra: compraDaLinha(p, ajuste), reforma, campos: e.campos,
    escolhas: escolhasDoAjuste(ajuste), caixa: e.caixa,
  };
}

/** O item congelado, ou o motivo de a filial não poder entrar. */
export function itemParaOCarrinho(e: EntradaDaFilial): { item: ItemDoCarrinho | null; motivo: string | null } {
  if (e.reforma === null) return { item: null, motivo: "Sem preço novo calculado nesta filial (veja o quadro do produto)." };
  const motivo = motivoParaNaoEntrar(e.campos, e.reforma, e.caixa);
  if (motivo !== null || e.reforma.caso !== "calculado") return { item: null, motivo };
  return {
    item: congelarItem({ ...e, reforma: e.reforma, situacaoRfb: regraDaReforma(e.reforma.aliquota) }),
    motivo: null,
  };
}
