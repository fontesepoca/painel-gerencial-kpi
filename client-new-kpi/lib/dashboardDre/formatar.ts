const MOEDA = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const UMA_CASA = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const DUAS_CASAS = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });

export const formatarMoeda = (v: number) => MOEDA.format(v);

/** 1.250.000 → "1,25 mi"; 43.200 → "43,2 mil"; abaixo de mil, o número inteiro. */
export function formatarCompacto(v: number): string {
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${DUAS_CASAS.format(v / 1_000_000)} mi`;
  if (a >= 1_000) return `${UMA_CASA.format(v / 1_000)} mil`;
  return DUAS_CASAS.format(v);
}

/** Percentual com uma casa; nulo (base zero, receita zero) vira travessão, nunca "0%". */
export function formatarPercentual(v: number | null): string {
  return v === null ? "—" : `${UMA_CASA.format(v)}%`;
}

export function formatarVariacao(absoluta: number | null, percentual: number | null): string {
  if (absoluta === null) return "—";
  const sinal = absoluta > 0 ? "+" : "";
  const pct = percentual === null ? "—" : `${percentual > 0 ? "+" : ""}${UMA_CASA.format(percentual)}%`;
  return `${sinal}${formatarCompacto(absoluta)} (${pct})`;
}
