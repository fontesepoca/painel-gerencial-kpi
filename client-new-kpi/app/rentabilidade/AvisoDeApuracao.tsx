"use client";

/**
 * O aviso durante a apuração (ESPECIFICACAO §6.2): o tempo decorrido e o **Cancelar**.
 *
 * O relógio é a única informação verdadeira que há para mostrar — a consulta não reporta
 * avanço —, como no DRE. Os segundos vêm do hook (contam desde o clique). Cancelar aborta o
 * fetch, o que faz o BFF e a API cancelarem o comando no Oracle, e a tela volta à grade
 * anterior, se havia.
 */
export function AvisoDeApuracao({
  segundos,
  onCancelar,
}: {
  segundos: number;
  onCancelar: () => void;
}) {
  const mm = Math.floor(segundos / 60);
  const ss = `${segundos % 60}`.padStart(2, "0");

  return (
    <div className="nao-imprime flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] px-4 py-3">
      <div className="flex gap-1.5" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="pulsa size-2 rounded-full bg-[var(--primary)]"
            style={{ animationDelay: `${i * 0.16}s` }}
          />
        ))}
      </div>

      {/* O status anuncia o início uma vez; o relógio fica fora da região viva (`role="timer"`
          não é anunciado), senão o leitor de tela falaria a cada segundo. */}
      <p className="text-[length:var(--fs-base)] text-[var(--text-primary)]">
        <span role="status">Apurando a rentabilidade…</span>{" "}
        <span role="timer" className="tabular font-semibold">
          {mm}:{ss}
        </span>
      </p>

      <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
        A consulta não reporta progresso; o relógio mostra que ela continua viva.
      </p>

      <button
        type="button"
        onClick={onCancelar}
        className="ml-auto h-[var(--altura-controle)] rounded-[var(--radius-md)] border border-[var(--border-strong)] px-5 text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
      >
        Cancelar
      </button>
    </div>
  );
}
