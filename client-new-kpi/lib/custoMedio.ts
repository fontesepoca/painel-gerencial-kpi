import type { FonteDoCustoMedio, ProdutoSimulado } from "@/types/simulador-preco";

/**
 * O CUSTO MÉDIO DA GRADE (spec 2026-12-18-simulador-custo-medio-design; Gabriel, 18/12/2026).
 *
 * Uma coluna, duas fontes, e a flag do formulário escolhe — vale no próximo Consultar:
 * - WINTHOR: o `PCEST.CUSTOFIN` da filial, o mesmo da 9815 (o C.Méd.F do papel);
 * - TRES_ENTRADAS: a média ponderada pela quantidade das 3 últimas entradas de compra da filial
 *   (`PCMOV.CODOPER = 'E'`, não canceladas), do `CUSTOULTENTFIN` — o custo financeiro de cada nota
 *   (sp81, bloco 6). Não existe na 9815: DIVERGENCIAS.md.
 *
 * Só se MOSTRA: nenhuma conta (preço, margem, Reforma, totais) usa o custo médio. Teste: sp82.
 */

export type { FonteDoCustoMedio };

export const FONTES_DO_CUSTO_MEDIO: ReadonlyArray<{ id: FonteDoCustoMedio; rotulo: string; rotuloCurto?: string; titulo: string }> = [
  // "Custo médio do estoque" (Gabriel, 18/12/2026; antes "Custo Fin"): o PCEST.CUSTOFIN. O id continua WINTHOR: é o valor do appsettings.
  { id: "WINTHOR", rotulo: "Custo médio do estoque", rotuloCurto: "Custo m. est.", titulo: "C. médio est." },
  { id: "TRES_ENTRADAS", rotulo: "Média das 3 últimas entradas", rotuloCurto: "Média ult. 3 ent.", titulo: "C. médio 3 ent." },
];

/** O nome da fonte no filtro. Na leitura ampliada, o curto: o longo não cabe no campo (Gabriel, 22/12/2026). */
export function rotuloDaFonte(id: FonteDoCustoMedio, ampliada: boolean): string {
  const fonte = FONTES_DO_CUSTO_MEDIO.find((f) => f.id === id);
  return (ampliada ? fonte?.rotuloCurto : undefined) ?? fonte?.rotulo ?? id;
}

type LinhaDoCustoMedio = Pick<ProdutoSimulado, "custoMedioWinthor" | "custoMedioTresEntradas" | "entradasCustoMedio">;

/** O custo médio da linha na fonte escolhida. Nulo = célula vazia ("—"). */
export function custoMedioDaLinha(l: LinhaDoCustoMedio, fonte: FonteDoCustoMedio): number | null {
  if (fonte === "WINTHOR") return l.custoMedioWinthor ?? null;
  return l.entradasCustoMedio > 0 ? (l.custoMedioTresEntradas ?? null) : null;
}

/** O título da coluna: diz de onde vem o número. */
export function tituloDoCustoMedio(fonte: FonteDoCustoMedio): string {
  return FONTES_DO_CUSTO_MEDIO.find((f) => f.id === fonte)?.titulo ?? "C. médio";
}

/** O hover da célula: a conta e, nas 3 entradas, quantas notas entraram. */
export function dicaDoCustoMedio(l: LinhaDoCustoMedio, fonte: FonteDoCustoMedio): string {
  if (fonte === "WINTHOR") {
    return l.custoMedioWinthor === null
      ? "Sem estoque da filial no Winthor (PCEST): sem custo médio."
      : "Custo médio do estoque: o CUSTOFIN do estoque da filial (PCEST), o custo médio que a 9815 usa.";
  }
  const n = l.entradasCustoMedio;
  if (n <= 0) return "Sem entrada de compra nesta filial: sem média.";
  const conta = "ponderada pela quantidade, do custo financeiro de cada nota (PCMOV.CUSTOULTENTFIN)";
  if (n === 1) return "Só 1 entrada de compra na filial: o custo financeiro dessa nota (PCMOV.CUSTOULTENTFIN).";
  if (n === 2) return `Só 2 entradas de compra na filial: a média delas, ${conta}.`;
  return `Média das 3 últimas entradas de compra da filial, ${conta}.`;
}
