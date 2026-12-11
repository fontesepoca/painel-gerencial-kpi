"use client";

import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/cn";

const BOTAO =
  "inline-flex h-[var(--altura-controle)] items-center rounded-[var(--radius-md)] px-4 font-semibold whitespace-nowrap focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40";

/**
 * A confirmação curta antes de exportar (etapa 3, spec 6). `<dialog>` com `showModal`, como o quadro de
 * gravação: o navegador prende o foco e cuida do Esc. Durante o envio não fecha: fechar no meio deixaria
 * a pessoa sem saber se exportou.
 */
export function ConfirmarExportacao({
  numero,
  fornecedor,
  filiais,
  base,
  enviando,
  onExportar,
  onVoltar,
}: {
  numero: number;
  fornecedor: string;
  filiais: number;
  base: string;
  enviando: boolean;
  onExportar: () => void;
  onVoltar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    dialogo.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        if (!enviando) onVoltar();
      }}
      className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface-1)] p-0 text-[var(--text-primary)] shadow-[var(--shadow-modal)] backdrop:bg-black/50"
    >
      <div className="px-5 py-4">
        <h2 id={idTitulo} className="text-[length:var(--fs-base)] font-semibold">
          Exportar para o WinThor · {base}
        </h2>
        <p className="mt-3">
          Exportar o pré-pedido <span className="tabular font-semibold">{numero}</span> ({fornecedor},{" "}
          {filiais === 1 ? "1 filial" : `${filiais} filiais`}) para o WinThor?
        </p>
        <p className="mt-2 text-[var(--text-secondary)]">Depois de exportado, só a 220 cancela o pedido.</p>
      </div>
      <footer className="flex justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
        <button
          type="button"
          onClick={onVoltar}
          disabled={enviando}
          className={cn(BOTAO, "border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--surface-2)]")}
        >
          Voltar
        </button>
        <button
          type="button"
          onClick={onExportar}
          disabled={enviando}
          className={cn(BOTAO, "bg-[var(--primary)] text-white hover:brightness-110")}
        >
          {enviando ? "Exportando…" : "Exportar"}
        </button>
      </footer>
    </dialog>
  );
}
