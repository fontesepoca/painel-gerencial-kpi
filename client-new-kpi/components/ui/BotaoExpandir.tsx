"use client";

/**
 * O botão de tela cheia da tabela, da DRE e da Rentabilidade.
 *
 * Alterna a tabela entre a página e a tela cheia.
 *
 * O mesmo botão faz os dois caminhos, como no player do YouTube: quem já entendeu que
 * aquele canto expande procura o mesmo canto para voltar. Um segundo botão só para sair
 * ocuparia espaço permanente para uma ação que só existe metade do tempo.
 *
 * Ícone **e** texto. Só o ícone caberia melhor, mas esta tela é usada em leitura
 * ampliada por quem enxerga pouco, e um par de colchetes de 16px não é rótulo para
 * essa pessoa.
 */
export function BotaoExpandir({
  expandida,
  onAlternar,
  oQue = "a tabela",
}: {
  expandida: boolean;
  onAlternar: () => void;
  /** O que expande, no `title`: "a tabela" (DRE), "a grade" (Rentabilidade). */
  oQue?: string;
}) {
  return (
    <button
      type="button"
      onClick={onAlternar}
      aria-pressed={expandida}
      title={
        expandida
          ? "Voltar ao normal (Esc)"
          : `Expandir ${oQue} para a tela inteira`
      }
      className="flex shrink-0 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] px-2.5 py-1.5 text-[length:var(--fs-apoio)] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-4 shrink-0"
      >
        {expandida ? (
          // Cantos apontando para dentro — recolher.
          <>
            <path d="M3 8h3a2 2 0 0 0 2-2V3" />
            <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
            <path d="M3 16h3a2 2 0 0 1 2 2v3" />
            <path d="M21 16h-3a2 2 0 0 0-2 2v3" />
          </>
        ) : (
          // Cantos apontando para fora — expandir.
          <>
            <path d="M8 3H5a2 2 0 0 0-2 2v3" />
            <path d="M16 3h3a2 2 0 0 1 2 2v3" />
            <path d="M8 21H5a2 2 0 0 1-2-2v-3" />
            <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
          </>
        )}
      </svg>
      {expandida ? "Voltar ao normal" : "Tela cheia"}
    </button>
  );
}
