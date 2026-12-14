"use client";

import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/cn";

const BOTAO =
  "inline-flex h-[var(--altura-controle)] items-center rounded-[var(--radius-md)] px-4 font-semibold whitespace-nowrap text-white hover:brightness-110 focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none";

/**
 * A pergunta antes de sair do modo alteração (etapa 4, spec 6.2, D11 e D12): por um link interno
 * ("sair") ou pelo [Desistir]. "Continuar editando" em azul, a saída em vermelho. Esc continua editando.
 */
export function QuadroSairDaAlteracao({
  numero,
  tipo,
  onContinuar,
  onSair,
}: {
  numero: number;
  tipo: "sair" | "desistir";
  onContinuar: () => void;
  onSair: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTexto = useId();

  useEffect(() => {
    dialogo.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialogo}
      role="alertdialog"
      aria-describedby={idTexto}
      onCancel={(e) => {
        e.preventDefault();
        onContinuar();
      }}
      className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface-1)] p-0 text-[var(--text-primary)] shadow-[var(--shadow-modal)] backdrop:bg-black/50"
    >
      <p id={idTexto} className="px-5 py-4">
        {tipo === "sair" ? (
          <>
            Você tem alterações não gravadas no pré-pedido <span className="tabular font-semibold">{numero}</span>. Se sair,
            elas serão perdidas.
          </>
        ) : (
          <>
            Desistir da alteração do <span className="tabular font-semibold">{numero}</span>? O que você mudou será perdido; o{" "}
            <span className="tabular">{numero}</span> continua como está.
          </>
        )}
      </p>
      <footer className="flex justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
        <button type="button" autoFocus onClick={onContinuar} className={cn(BOTAO, "bg-[var(--primary)]")}>
          Continuar editando
        </button>
        <button type="button" onClick={onSair} className={cn(BOTAO, "bg-[var(--negative)]")}>
          {tipo === "sair" ? "Sair mesmo assim" : "Desistir"}
        </button>
      </footer>
    </dialog>
  );
}
