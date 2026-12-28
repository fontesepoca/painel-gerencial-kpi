"use client";

import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/cn";

const BOTAO =
  "inline-flex h-[var(--altura-controle)] items-center rounded-[var(--radius-md)] px-4 font-semibold whitespace-nowrap focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none";

/**
 * A pergunta antes de fechar o quadro do produto com edição não confirmada (Gabriel, 28/12/2026): Cancelar, ✕ e Esc.
 * No desenho do `ConfirmarRemocao`: o foco começa no Voltar, porque o que foi digitado não volta, e o Esc vale Voltar.
 */
export function ConfirmarDescarte({ onVoltar, onDescartar }: { onVoltar: () => void; onDescartar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const voltar = useRef<HTMLButtonElement>(null);
  const idTitulo = useId();
  const idTexto = useId();

  useEffect(() => {
    dialogo.current?.showModal();
    voltar.current?.focus();
  }, []);

  // O `close` devolve o foco ao campo em que a pessoa estava; só desmontar a pergunta o perderia.
  const sair = () => {
    dialogo.current?.close();
    onVoltar();
  };

  return (
    <dialog
      ref={dialogo}
      role="alertdialog"
      aria-labelledby={idTitulo}
      aria-describedby={idTexto}
      onCancel={(e) => {
        e.preventDefault();
        sair();
      }}
      className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface-1)] p-0 text-[var(--text-primary)] shadow-[var(--shadow-modal)] backdrop:bg-black/50"
    >
      <div className="px-5 py-4">
        <h2 id={idTitulo} className="text-[length:var(--fs-base)] font-semibold">
          Descartar as edições deste quadro?
        </h2>
        <p id={idTexto} className="mt-3 leading-relaxed text-[var(--text-secondary)]">
          O que você mudou aqui ainda não foi para a grade. Para levar, volte e clique em <strong>Confirmar</strong>.
        </p>
      </div>
      <footer className="flex justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
        <button
          ref={voltar}
          type="button"
          onClick={sair}
          className={cn(BOTAO, "border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--surface-2)]")}
        >
          Voltar
        </button>
        <button type="button" onClick={onDescartar} className={cn(BOTAO, "bg-[var(--negative)] text-white hover:brightness-110")}>
          Descartar
        </button>
      </footer>
    </dialog>
  );
}
