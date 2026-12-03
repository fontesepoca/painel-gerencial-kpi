"use client";

import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/cn";
import type { ItemDoCarrinho } from "@/lib/carrinho";

/** Foco de teclado visível, o mesmo anel do quadro do produto. */
const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";
const QTD = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });

/**
 * A pergunta do 🛒 da linha da grade (Gabriel, 03/12/2026): "Deseja adicionar X unidades do produto
 * X ao carrinho para filial X?" [Adicionar] [Voltar à simulação]. É um `<dialog>` com `showModal`,
 * como o quadro do produto: o navegador prende o foco e o Esc vale "Voltar à simulação". O foco
 * começa no Adicionar, então o Enter confirma.
 */
export function ConfirmacaoDoCarrinho({
  item,
  jaEsta,
  onAdicionar,
  onVoltar,
}: {
  item: ItemDoCarrinho;
  /** O mesmo produto, filial e região já está no carrinho: o novo substitui. */
  jaEsta: boolean;
  onAdicionar: () => void;
  onVoltar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const adicionar = useRef<HTMLButtonElement>(null);
  const idTexto = useId();

  useEffect(() => {
    dialogo.current?.showModal();
    adicionar.current?.focus();
  }, []);

  const unidades = `${QTD.format(item.qtdComprada)} ${item.qtdComprada === 1 ? "unidade" : "unidades"}`;
  const bonificadas =
    item.qtdBonificada > 0
      ? ` (+${QTD.format(item.qtdBonificada)} ${item.qtdBonificada === 1 ? "bonificada" : "bonificadas"})`
      : "";

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={idTexto}
      onCancel={(e) => {
        e.preventDefault();
        onVoltar();
      }}
      className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface-1)] p-0 text-[var(--text-primary)] shadow-[var(--shadow-modal)] backdrop:bg-black/50"
    >
      <div className="flex flex-col gap-4 px-5 py-4">
        <p id={idTexto} className="leading-relaxed">
          Deseja adicionar <strong className="tabular">{unidades}</strong>
          {bonificadas} do produto{" "}
          <strong>
            <span className="tabular">{item.codProd}</span> · {item.descricao}
          </strong>{" "}
          ao carrinho para a{" "}
          {/* A filial no selo amarelo, o mesmo do quadro do produto. */}
          <span className="tabular inline-block rounded-[var(--radius-md)] border border-[var(--warning)] bg-[var(--warning-glow)] px-1.5 font-bold whitespace-nowrap text-[var(--warning)]">
            Filial {item.codFilial.trim()}
          </span>
          ?
        </p>
        {jaEsta && (
          <p className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
            Já está no carrinho: substitui o anterior.
          </p>
        )}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onVoltar}
            className={cn(FOCO, "h-10 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-4 font-medium whitespace-nowrap text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]")}
          >
            Voltar à simulação
          </button>
          <button
            ref={adicionar}
            type="button"
            onClick={onAdicionar}
            className={cn(FOCO, "h-10 rounded-[var(--radius-md)] bg-[var(--primary)] px-5 font-semibold whitespace-nowrap text-white shadow-[var(--shadow-card)] hover:brightness-110")}
          >
            <span aria-hidden>🛒</span> Adicionar
          </button>
        </div>
      </div>
    </dialog>
  );
}
