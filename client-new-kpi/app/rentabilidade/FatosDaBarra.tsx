"use client";

import { cn } from "@/lib/cn";

/**
 * Pares rótulo/valor da barra do resultado: o rótulo pequeno, em caixa alta e espaçado como o
 * cabeçalho da grade logo abaixo; o valor no corpo do texto. Cada par quebra inteiro — nunca um
 * "·" sozinho no fim da linha, como na frase única de antes. `discreto`: valores em cor de apoio,
 * para o que a apuração devolveu não competir com o que foi pedido.
 */
export function FatosDaBarra({
  titulo,
  fatos,
  discreto = false,
}: {
  titulo: string;
  fatos: readonly { rotulo: string; valor: string }[];
  discreto?: boolean;
}) {
  return (
    <dl aria-label={titulo} className="flex flex-wrap gap-x-6 gap-y-2">
      {fatos.map((f) => (
        <div key={f.rotulo} className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.14em] whitespace-nowrap text-[var(--text-muted)] uppercase">
            {f.rotulo}
          </dt>
          <dd
            className={cn(
              "text-[length:var(--fs-base)] leading-snug [overflow-wrap:anywhere] [font-variant-numeric:tabular-nums]",
              discreto ? "text-[var(--text-secondary)]" : "font-medium text-[var(--text-primary)]",
            )}
          >
            {f.valor}
          </dd>
        </div>
      ))}
    </dl>
  );
}
