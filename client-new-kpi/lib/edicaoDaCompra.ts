import { lerPreco } from "@/lib/simuladorPreco";
import { camposComTotais, resumoDaFamilia } from "@/lib/totaisDaNegociacao";
import type { AjusteDaLinha, TotaisPorFamilia } from "@/types/simulador-preco";

/**
 * A edição de qtd. negociada, qtd. bonificada e verba (R$/un) DIRETO NA GRADE (spec 2026-12-02-
 * simulador-compra-editavel-na-grade; Gabriel, 02/12/2026). A grade grava nos MESMOS campos da
 * Reforma que o quadro do produto (`ajuste.reforma`): editar num aparece no outro. Teste: sp30.
 */

export type CampoDaCompra = "qtdComprada" | "qtdBonificada" | "verbaFixa";

/** O que se digita: vírgula decimal, fracionado vale; vazio = nulo (padrão); inválido ou negativo = NaN. */
export function lerCampoDaCompra(texto: string): number | null {
  return lerPreco(texto);
}

/**
 * O ajuste da linha com um campo da Compra trocado. Nulo apaga o campo (volta ao padrão, zero). A
 * qtd. negociada leva a FAMÍLIA do fornecedor junto, como o quadro faz: sem ela o produto não entra
 * nos totais da negociação.
 */
export function gravarCampoDaCompra(
  atual: AjusteDaLinha | undefined,
  campo: CampoDaCompra,
  valor: number | null,
  familia: number | null,
): AjusteDaLinha {
  const reforma = { ...atual?.reforma };
  if (valor === null) {
    delete reforma[campo];
  } else {
    reforma[campo] = valor;
    if (campo === "qtdComprada" && familia !== null) reforma.familia = familia;
  }
  return { ...atual, reforma };
}

const QUANTIDADE = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const REAIS = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 });

/**
 * A célula bloqueada pelos totais da negociação: com bonificação total (ou verba total) na família, a
 * qtd. bonificada (ou a verba) de quem participa vem da divisão e não se edita — igual ao quadro.
 * Nulo = a célula está livre (sem total, sem participar, ou a qtd. negociada, que nunca bloqueia).
 */
export function travaDaCompra(
  campo: CampoDaCompra,
  chave: string,
  ajustes: Readonly<Record<string, AjusteDaLinha>>,
  totais: Readonly<TotaisPorFamilia>,
): { valor: number; dica: string } | null {
  if (campo === "qtdComprada") return null;
  const campos = ajustes[chave]?.reforma;
  const familia = campos?.familia;
  if (familia === undefined || (campos?.qtdComprada ?? 0) <= 0) return null;

  const resumo = resumoDaFamilia(ajustes, familia, totais[String(familia)]);
  const efetivos = camposComTotais(chave, ajustes, totais);
  if (campo === "qtdBonificada" && resumo.bonificacaoInformada) {
    return {
      valor: efetivos?.qtdBonificada ?? 0,
      dica: `Vem da bonificação total da negociação (${QUANTIDADE.format(resumo.bonificacaoTotal)} un ÷ ${QUANTIDADE.format(resumo.somaNegociadas)} negociadas). Apague o total no quadro do produto para voltar ao valor deste produto.`,
    };
  }
  if (campo === "verbaFixa" && resumo.verbaInformada) {
    return {
      valor: efetivos?.verbaFixa ?? 0,
      dica: `Vem da verba total da negociação (R$ ${REAIS.format(resumo.verbaTotal)} ÷ ${QUANTIDADE.format(resumo.somaNegociadas)} negociadas). Apague o total no quadro do produto para voltar ao valor deste produto.`,
    };
  }
  return null;
}
