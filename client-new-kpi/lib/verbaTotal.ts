import { de, paraNumero, somar } from "@/lib/decimalExato";
import { formatarPercentualLivre, formatarValor4 } from "@/lib/formato";

/**
 * A VERBA EM TRÊS PARTES (spec docs/superpowers/specs/2026-12-30-simulador-sell-in-e-sell-out-design.md; Gabriel,
 * 30/12/2026): a Verba %, o Sell in % e o Sell out %, cada um no seu campo, e a Verba total %, que é a soma dos três e
 * só serve para ver. O preço não sai da soma, porque as bases são diferentes:
 * - a verba incide sobre a Base da verba escolhida, NET ou GROSS;
 * - o sell in e o sell out incidem SEMPRE sobre o NET, o custo depois dos créditos.
 *
 * Aqui moram a soma, a regra da base e os textos. O R$ é de `calcularReforma` (`lib/precoReforma.ts`). Teste: sp116.
 */
export interface PartesDaVerba {
  verbaPct?: number;
  sellInPct?: number;
  sellOutPct?: number;
  verbaFixa?: number;
  baseVerba?: "NET" | "GROSS" | null;
}

/** A soma dos três percentuais, em decimal exato. A Verba (R$/un) fica fora: é só porcentagem. */
export function verbaTotalPct(v: PartesDaVerba | undefined): number {
  return paraNumero(somar(somar(de(v?.verbaPct ?? 0), de(v?.sellInPct ?? 0)), de(v?.sellOutPct ?? 0)));
}

/**
 * Quanto cada parte vale, em R$ por unidade, para as telas que mostram a conta. Só reparte: a soma é a `verba` do
 * resultado, e sem sell in e sem sell out ela é toda da verba. Nulo = não há verba calculada (falta a base).
 */
export function verbaPorParte(
  v: PartesDaVerba,
  r: { verba: number | null; custoNet: number | null; precoMedio: number },
): Record<"verba" | "sellIn" | "sellOut", number | null> {
  if (r.verba === null || r.custoNet === null) return { verba: r.verba, sellIn: null, sellOut: null };
  const base = v.baseVerba === "GROSS" ? r.precoMedio : r.custoNet;
  const sellIn = (r.custoNet * (v.sellInPct ?? 0)) / 100;
  const sellOut = (r.custoNet * (v.sellOutPct ?? 0)) / 100;
  const verba = sellIn === 0 && sellOut === 0 ? r.verba : (base * (v.verbaPct ?? 0)) / 100 + (v.verbaFixa ?? 0);
  return { verba, sellIn, sellOut };
}

/** Falta escolher NET ou GROSS: há verba % e nenhuma base. O sell in e o sell out são sempre no NET, e não a pedem. */
export function faltaBaseDaVerba(v: PartesDaVerba | undefined): boolean {
  return (v?.verbaPct ?? 0) > 0 && !v?.baseVerba;
}

/** A coluna "Base" do carrinho e do termo: a da verba, e a do sell in e do sell out quando é outra. */
export function baseDaVerbaEmTexto(v: PartesDaVerba): string {
  const [comSellIn, comSellOut] = [(v.sellInPct ?? 0) > 0, (v.sellOutPct ?? 0) > 0];
  if ((v.verbaPct ?? 0) <= 0) return comSellIn || comSellOut ? "NET" : "—";
  if (!v.baseVerba) return "—";
  if (v.baseVerba === "NET" || (!comSellIn && !comSellOut)) return v.baseVerba;
  return `GROSS (${comSellIn && comSellOut ? "sell in/out" : comSellIn ? "sell in" : "sell out"}: NET)`;
}

/**
 * Os percentuais de um item: "5,00% (verba 3,00% + sell in 2,00%)". Com uma parte só, o nome dela basta: "2,00% (sell
 * in)"; e só com a verba fica "3,00%", como sempre foi. Nulo = nenhum percentual. Quebra de linha só antes do parêntese
 * e do "+".
 */
export function percentuaisDaVerbaEmTexto(v: PartesDaVerba, pct: (n: number) => string): string | null {
  const partes = (
    [["verba", v.verbaPct], ["sell\u00a0in", v.sellInPct], ["sell\u00a0out", v.sellOutPct]] as const
  ).flatMap(([nome, valor]) => ((valor ?? 0) > 0 ? [{ nome, valor: valor ?? 0 }] : []));
  const [unica] = partes;
  if (!unica) return null;
  const total = pct(verbaTotalPct(v));
  if (partes.length === 1) return unica.nome === "verba" ? total : `${total} (${unica.nome})`;
  return `${total} (${partes.map((p) => `${p.nome}\u00a0${pct(p.valor)}`).join(" +\u00a0")})`;
}

/** A dica da verba na grade: cada parte com a base dela. Ausente = nada digitado. */
export function explicacaoDaVerba(v: PartesDaVerba | undefined): string | undefined {
  const partes = [
    v?.verbaPct ? `${formatarPercentualLivre(v.verbaPct)}% sobre o ${v.baseVerba ?? "—"}` : null,
    v?.sellInPct ? `sell in ${formatarPercentualLivre(v.sellInPct)}% sobre o NET` : null,
    v?.sellOutPct ? `sell out ${formatarPercentualLivre(v.sellOutPct)}% sobre o NET` : null,
    v?.verbaFixa ? `R$ ${formatarValor4(v.verbaFixa)} por unidade` : null,
  ].filter((t) => t !== null);
  return partes.length === 0 ? undefined : `Verba: ${partes.join(" + ")}`;
}
