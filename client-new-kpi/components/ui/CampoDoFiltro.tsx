"use client";

import { useId } from "react";

/**
 * As peças do cartão de filtros, como nasceram na DRE (`FiltrosDre`) e como a Rentabilidade as
 * reaproveita desde 22/12/2026 ("seguir o padrão do DRE", pedido do Gabriel): o rótulo, a caixa
 * dos campos e o `Campo` que põe um em cima do outro. Mudar aqui muda as duas telas.
 */

export const ROTULO =
  "text-[length:var(--fs-rotulo)] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]";

export const CAMPO =
  "h-[var(--altura-controle)] w-full min-w-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] " +
  "bg-[var(--surface-2)] px-3 text-[length:var(--fs-base)] text-[var(--text-primary)] " +
  "focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]";

/**
 * O MESMO CAMPO, com 8px de recuo em vez de 12 — só para os inputs de data.
 *
 * <b>Constante separada, e não `cn(CAMPO, "px-2")`.</b> No Tailwind as duas classes têm a
 * mesma especificidade, e quem vence é a ordem no CSS gerado, não a ordem na string: o
 * `px-2` escrito depois continuava perdendo para o `px-3`. Foi medido na tela — o recuo
 * seguia 12px com o `px-2` aplicado.
 *
 * <b>Os 8px importam porque a data não trunca com reticências: ela corta.</b> Em leitura
 * ampliada, `01/10/2026` pede 186px e o campo dava 173 — o que aparecia era `01/10/2` com
 * o calendário comendo o resto. Oito pixels de cada lado são a diferença entre ler a data e
 * adivinhá-la.
 */
export const CAMPO_DATA =
  "h-[var(--altura-controle)] w-full min-w-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] " +
  "bg-[var(--surface-2)] px-2 text-[length:var(--fs-base)] text-[var(--text-primary)] " +
  "focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]";

/**
 * Um campo do filtro: rótulo em cima, controle embaixo.
 *
 * É um grupo, não um `<label>`. Um rótulo só pode nomear **um** controle, e o campo
 * Período tem dois inputs de data mais o botão do menu — envolvê-los num `<label>`
 * deixaria os dois sem nome para o leitor de tela e, pior, devolveria o foco ao
 * primeiro input a cada clique no botão.
 */
export function Campo({
  rotulo,
  children,
}: {
  rotulo?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <div
      role={rotulo ? "group" : undefined}
      aria-labelledby={rotulo ? id : undefined}
      className="flex min-w-0 flex-col gap-2"
    >
      {/* Sem rótulo o espaço é preservado, para o botão alinhar com os campos. */}
      <span id={id} className={ROTULO} aria-hidden={rotulo === undefined}>
        {rotulo ?? " "}
      </span>
      {children}
    </div>
  );
}
