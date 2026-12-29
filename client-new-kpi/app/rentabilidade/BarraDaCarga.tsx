"use client";

import { useEffect, useRef } from "react";
import { textoDaCarga, type Carga } from "@/lib/rentabilidade/carga";

/**
 * A barra em cima da grade enquanto as linhas chegam: quantas já vieram e o Cancelar. Entra no lugar do `AvisoDeApuracao`, quando as
 * primeiras linhas já dão para ler.
 *
 * `progressbar`, e não uma região viva: o leitor de tela diz a contagem a quem a procura, e não quatro vezes por segundo.
 */
export function BarraDaCarga({ carga, onCancelar }: { carga: Carga; onCancelar: () => void }) {
  const cancelar = useRef<HTMLButtonElement>(null);
  const texto = textoDaCarga(carga);

  // O Cancelar do aviso acabou de sair da tela: quem estava nele continua no Cancelar. Quem está em outro lugar fica onde está.
  useEffect(() => {
    const ativo = document.activeElement;
    if (ativo === null || ativo === document.body) cancelar.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="nao-imprime flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--border)] bg-[var(--surface-2)] px-4 py-2">
      <div
        role="progressbar"
        aria-label="Carregando as linhas"
        aria-valuetext={texto}
        className="flex items-center gap-2.5 text-[length:var(--fs-base)] text-[var(--text-primary)]"
      >
        <span aria-hidden className="pulsa size-2.5 shrink-0 rounded-full bg-[var(--primary)]" />
        <span className="tabular">{texto}</span>
      </div>
      <button
        ref={cancelar}
        type="button"
        onClick={onCancelar}
        className="cursor-pointer rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-3 py-1 text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
      >
        Cancelar
      </button>
    </div>
  );
}
