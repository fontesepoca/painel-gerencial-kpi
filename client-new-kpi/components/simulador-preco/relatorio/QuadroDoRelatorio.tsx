"use client";

import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/cn";
import { IndicadorCarregando } from "@/components/simulador-preco/CelulasReforma";

/**
 * O quadro do Relatório Pré-Compra (spec 2026-12-15, "O fluxo"): Exportar ▸ Imprimir abre este
 * quadro com o que vai sair — produtos, folhas e o cenário — antes de pedir o relatório à API. Em
 * Imprimir, "Preparando o relatório…" enquanto a API responde e a Reforma de todas as linhas é
 * calculada; a falha volta aqui, com a mensagem. `<dialog>` com `showModal`, como os outros
 * quadros: o navegador prende o foco e cuida do Esc. Pequeno, sem rolagem, nos dois temas.
 */

const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";
const BOTAO_NEUTRO =
  "h-[var(--altura-controle)] rounded-[var(--radius-md)] border border-[var(--border-strong)] px-4 text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]";

export function QuadroDoRelatorio({
  produtos,
  folhas,
  cenario,
  gerando,
  erro,
  onImprimir,
  onCancelar,
}: {
  produtos: number;
  folhas: number;
  cenario: string;
  gerando: boolean;
  erro: string | null;
  onImprimir: () => void;
  onCancelar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    dialogo.current?.showModal();
  }, []);

  const textoProdutos = produtos === 1 ? "1 produto" : `${produtos.toLocaleString("pt-BR")} produtos`;
  const textoFolhas = folhas === 1 ? "1 folha" : `${folhas.toLocaleString("pt-BR")} folhas`;

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        onCancelar();
      }}
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface-1)] p-0 text-[var(--text-primary)] shadow-[var(--shadow-modal)] backdrop:bg-black/50"
    >
      <header className="border-b border-[var(--border)] px-5 py-4">
        <h2 id={idTitulo} className="text-[length:var(--fs-base)] font-semibold">
          Relatório Pré-Compra
        </h2>
      </header>

      <div className="flex flex-col gap-2 px-5 py-4 text-[length:var(--fs-base)]">
        <p>
          {/* A estimativa, antes da resposta da API (`estimarFolhas`). */}
          <span className="font-medium">{textoProdutos}</span>
          <span className="text-[var(--text-muted)]"> · </span>
          <span className="font-medium">{textoFolhas}</span>
        </p>
        <p className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
          Cenário da reforma: <span className="font-medium text-[var(--text-primary)]">{cenario}</span>. Saem todos os
          produtos da consulta, de todas as páginas, com os filtros e o que foi digitado na tela. A4 deitada, até 3
          produtos por folha.
        </p>
        {gerando && (
          <p role="status" className="flex items-center gap-2 text-[var(--text-secondary)]">
            <IndicadorCarregando titulo="Preparando o relatório…" />
            Preparando o relatório…
          </p>
        )}
        {erro && !gerando && (
          <p role="alert" className="rounded-[var(--radius-md)] border border-[var(--negative)] bg-[var(--negative-glow)] px-3 py-2">
            {erro}
          </p>
        )}
      </div>

      <footer className="flex justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
        {/* Livre também no "Preparando": cancela a geração, e a impressão não abre depois (revisão final). */}
        <button type="button" onClick={onCancelar} className={cn(FOCO, BOTAO_NEUTRO)}>
          Cancelar
        </button>
        <button
          type="button"
          onClick={onImprimir}
          disabled={gerando || produtos === 0}
          className={cn(
            FOCO,
            "h-[var(--altura-controle)] rounded-[var(--radius-md)] bg-[var(--primary)] px-5 font-medium text-white hover:brightness-110 disabled:cursor-wait disabled:opacity-60",
          )}
        >
          Imprimir
        </button>
      </footer>
    </dialog>
  );
}
