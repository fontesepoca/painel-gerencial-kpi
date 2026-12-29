"use client";

import { cn } from "@/lib/cn";

/**
 * O aviso durante a apuração (ESPECIFICACAO §6.2), **no desenho do "Apurando o DRE…"**: cartão
 * centralizado com os três pontos, o relógio grande, a barra indeterminada e a explicação — mais
 * o **Cancelar**, que a DRE não tem.
 *
 * O relógio é a única informação verdadeira que há para mostrar — a consulta não reporta
 * avanço —, como no DRE. Os segundos vêm do hook (contam desde o clique). Cancelar aborta o
 * fetch, o que faz o BFF e a API cancelarem o comando no Oracle, e a tela volta à grade
 * anterior, se havia.
 *
 * `sobreAnterior`: o cartão flutua, centralizado, sobre a grade anterior esmaecida (que continua
 * montada, com a ordem e a rolagem de quem a usava). Sem grade anterior, ocupa o lugar do
 * resultado, como na DRE.
 *
 * `carga`: quantas linhas já chegaram, quando elas não dão uma prévia da grade (`temPrevia`). Entra no
 * lugar da explicação, que é sobre a espera pelo banco.
 */
export function AvisoDeApuracao({
  segundos,
  onCancelar,
  sobreAnterior,
  carga,
}: {
  segundos: number;
  onCancelar: () => void;
  sobreAnterior: boolean;
  carga: string | null;
}) {
  const mm = Math.floor(segundos / 60);
  const ss = `${segundos % 60}`.padStart(2, "0");

  return (
    <div
      className={cn(
        "nao-imprime rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] px-6 text-center",
        sobreAnterior ? "pointer-events-auto w-full max-w-lg py-10 shadow-[var(--shadow-card)]" : "py-14",
      )}
    >
      {/* Três pontos em cascata, como na DRE: legíveis de longe, ao contrário de uma barra fina. */}
      <div className="mb-6 flex justify-center gap-2.5" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="pulsa size-3 rounded-full bg-[var(--primary)]"
            style={{ animationDelay: `${i * 0.16}s` }}
          />
        ))}
      </div>

      {/* O status anuncia o início uma vez; o relógio fica fora da região viva (`role="timer"`
          não é anunciado), senão o leitor de tela falaria a cada segundo. */}
      <p role="status" className="text-[length:var(--fs-base)] text-[var(--text-primary)]">
        Apurando a rentabilidade…
      </p>

      <p role="timer" className="tabular mt-3 text-[length:var(--fs-titulo)] font-semibold text-[var(--text-primary)]">
        {mm}:{ss}
      </p>

      <div className="mx-auto mt-5 h-[3px] w-56 overflow-hidden rounded-full bg-[var(--surface-3)]" aria-hidden>
        <div className="cometa h-full w-1/3 rounded-full bg-[var(--primary)]" />
      </div>

      <p className="mx-auto mt-5 max-w-md text-[length:var(--fs-apoio)] leading-relaxed text-[var(--text-muted)]">
        {carga === null ? (
          "A consulta percorre o período inteiro no banco e não reporta progresso — por isso o relógio, e não uma porcentagem."
        ) : (
          <span className="tabular text-[length:var(--fs-base)] text-[var(--text-primary)]">{carga}.</span>
        )}
        {sobreAnterior ? " Cancelar interrompe a consulta e devolve a grade anterior." : " Cancelar interrompe a consulta."}
      </p>

      <button
        type="button"
        onClick={onCancelar}
        className="mt-6 h-[var(--altura-controle)] rounded-[var(--radius-md)] border border-[var(--border-strong)] px-5 text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
      >
        Cancelar
      </button>
    </div>
  );
}
