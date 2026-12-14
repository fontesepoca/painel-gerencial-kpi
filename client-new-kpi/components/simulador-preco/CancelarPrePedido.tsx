"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { TAMANHO_DO_MOTIVO, motivoDoCancelamento } from "@/lib/prePedido";

const BOTAO =
  "inline-flex h-[var(--altura-controle)] items-center rounded-[var(--radius-md)] px-4 font-semibold whitespace-nowrap focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40";
const QUADRO =
  "m-auto w-[min(40rem,calc(100vw-2rem))] rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface-1)] p-0 text-[var(--text-primary)] shadow-[var(--shadow-modal)] backdrop:bg-black/50";

/**
 * O quadro do cancelamento (etapa 4, spec 6.1): o motivo, obrigatório, até 200 caracteres (D5).
 * `<dialog>` com `showModal`, como a exportação; durante o envio não fecha.
 */
export function CancelarPrePedido({
  numero,
  fornecedor,
  filiais,
  exportado,
  enviando,
  onCancelar,
  onVoltar,
}: {
  numero: number;
  fornecedor: string;
  filiais: number;
  /** Exportado: avisa que o pedido no WinThor se cancela na 275. */
  exportado: boolean;
  enviando: boolean;
  onCancelar: (motivo: string) => void;
  onVoltar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  const idMotivo = useId();
  const [texto, setTexto] = useState("");
  const motivo = motivoDoCancelamento(texto);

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
      className={QUADRO}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (motivo.erro === null && !enviando) onCancelar(motivo.valor);
        }}
      >
        <div className="px-5 py-4">
          <h2 id={idTitulo} className="text-[length:var(--fs-base)] font-semibold">
            Cancelar o pré-pedido <span className="tabular">{numero}</span> ({fornecedor}, {filiais === 1 ? "1 filial" : `${filiais} filiais`})?
          </h2>
          <label htmlFor={idMotivo} className="mt-3 block text-[var(--text-secondary)]">
            Motivo <span aria-hidden>*</span>
          </label>
          <input
            id={idMotivo}
            autoFocus
            required
            value={texto}
            maxLength={TAMANHO_DO_MOTIVO + 20}
            disabled={enviando}
            onChange={(e) => setTexto(e.target.value)}
            aria-describedby={`${idMotivo}-conta`}
            className="mt-1 h-[var(--altura-controle)] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-2 text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none"
          />
          <p id={`${idMotivo}-conta`} className={cn("mt-1 text-right text-[length:var(--fs-apoio)] tabular", motivo.valor.length > TAMANHO_DO_MOTIVO ? "text-[var(--negative)]" : "text-[var(--text-secondary)]")}>
            {motivo.valor.length}/{TAMANHO_DO_MOTIVO}
          </p>
          {exportado && (
            <p className="mt-2 text-[var(--text-secondary)]">O pedido no WinThor não é cancelado aqui: cancele na 275.</p>
          )}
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
            type="submit"
            disabled={enviando || motivo.erro !== null}
            title={motivo.erro ?? undefined}
            className={cn(BOTAO, "bg-[var(--negative)] text-white hover:brightness-110")}
          >
            {enviando ? "Cancelando…" : "Cancelar pré-pedido"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}

/** O aviso da 9815 depois de cancelar (D4), com [OK]. */
export function AvisoDeCancelado({ texto, onOk }: { texto: string; onOk: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTexto = useId();

  useEffect(() => {
    dialogo.current?.showModal();
  }, []);

  return (
    <dialog ref={dialogo} aria-describedby={idTexto} role="alertdialog" onCancel={onOk} className={QUADRO}>
      <p id={idTexto} className="px-5 py-4 font-semibold">
        {texto}
      </p>
      <footer className="flex justify-end border-t border-[var(--border)] px-5 py-3">
        <button type="button" autoFocus onClick={onOk} className={cn(BOTAO, "bg-[var(--primary)] text-white hover:brightness-110")}>
          OK
        </button>
      </footer>
    </dialog>
  );
}
