"use client";

import { cn } from "@/lib/cn";
import { formatarValor4 } from "@/lib/formato";
import { netAntesDaReforma } from "@/lib/precoReforma";
import { DICA_DO_PRECO_SUGERIDO, type ReformaDaLinha } from "@/lib/reformaDaLinha";

/**
 * NET e GROSS, antes e depois da reforma (Gabriel, 01/12/2026): NET = sem tributos de saída (custo +
 * margem); GROSS = com todos, inclusive o ST. O GROSS depois se chama "Preço sugerido sistema" desde 29/12/2026,
 * como na grade. Saiu do `MemoriaReforma` em 02/12/2026 para os dois
 * modos do quadro do produto usarem a mesma faixa (spec 2026-12-02-simulador-quadro-simplificado, Q6).
 * `vertical`: um valor por linha, para ficar ao lado da cascata.
 */
export function FaixaNetGross({
  reforma,
  vertical = false,
}: {
  reforma: Extract<ReformaDaLinha, { caso: "calculado" }>;
  vertical?: boolean;
}) {
  const r = reforma.resultado;
  const itens = [
    ["NET antes reforma", netAntesDaReforma(reforma.linha, reforma.percentuais), "Sem ICMS, PIS, COFINS e CBS de saída: custo + margem, no preço de hoje."],
    ["GROSS antes reforma", reforma.prFinal, "O preço de hoje com todos os tributos, inclusive o ST (o PRECOFINAL)."],
    ["NET depois reforma", r.baseSaida, "Sem tributos: custo líquido + margem (a base de saída, AK)."],
    ["Preço sugerido sistema", r.precoNovo, DICA_DO_PRECO_SUGERIDO],
  ] as const;
  return (
    <dl
      className={
        vertical
          ? "grid content-start gap-y-1 text-[length:var(--fs-apoio)]"
          : "flex flex-wrap items-baseline gap-x-6 gap-y-0.5 px-3 text-[length:var(--fs-apoio)]"
      }
    >
      {itens.map(([rotulo, valor, dica]) => {
        // O Preço sugerido sistema em verde, como a coluna da grade (Gabriel, 07/12/2026): é o
        // "Preço de venda" que o quadro calcula.
        const calculado = rotulo === "Preço sugerido sistema";
        return (
          <div
            key={rotulo}
            className={cn(
              vertical ? "flex items-baseline justify-between gap-3" : "flex items-baseline gap-1.5",
              calculado && "rounded-[var(--radius-sm)] bg-[var(--faixa-verde)] px-1 text-[var(--positive)]",
            )}
            title={dica}
          >
            <dt className={calculado ? "font-medium" : "text-[var(--text-muted)]"}>{rotulo}</dt>
            <dd className={cn("tabular font-semibold", !calculado && "text-[var(--text-primary)]")}>{valor === null ? "" : formatarValor4(valor)}</dd>
          </div>
        );
      })}
    </dl>
  );
}
