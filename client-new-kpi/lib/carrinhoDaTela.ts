import { congelarItem, motivoParaNaoEntrar, type EntradaDoItem, type ItemDoCarrinho } from "@/lib/carrinho";
import type { ReformaDaLinha } from "@/lib/reformaDaLinha";
import type { LinhaCalculada, PercentuaisDaLinha } from "@/lib/simuladorPreco";
import type { AliquotaRtc, CamposDaReforma, ProdutoSimulado } from "@/types/simulador-preco";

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
  reforma: ReformaDaLinha;
  campos: CamposDaReforma | undefined;
}

/** O item congelado, ou o motivo de a filial não poder entrar. */
export function itemParaOCarrinho(e: EntradaDaFilial): { item: ItemDoCarrinho | null; motivo: string | null } {
  if (e.reforma === null) return { item: null, motivo: "Sem preço novo calculado nesta filial (veja o quadro do produto)." };
  const motivo = motivoParaNaoEntrar(e.campos, e.reforma);
  if (motivo !== null || e.reforma.caso !== "calculado") return { item: null, motivo };
  return {
    item: congelarItem({ ...e, reforma: e.reforma, situacaoRfb: regraDaReforma(e.reforma.aliquota) }),
    motivo: null,
  };
}
